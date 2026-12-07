-- Review is an explicit human decision, never an automatic consequence of reports.
alter table public.abuse_reports
 add column subject_id uuid references public.profiles,
 add column resolution text check(resolution in ('reopen','close')),
 add column findings text,
 add column decision_reason text,
 add column reviewed_by uuid references public.profiles,
 add column resolved_at timestamptz;
update public.abuse_reports a set subject_id=case when a.creator_id=c.claimant_id then r.owner_id else c.claimant_id end
from public.claims c join public.reports r on r.id=c.report_id where a.claim_id=c.id;
create table public.case_statements (
 case_id uuid not null references public.abuse_reports,
 user_id uuid not null references public.profiles,
 body text not null check(char_length(trim(body)) between 10 and 2000),
 updated_at timestamptz not null default now(), primary key(case_id,user_id)
);
create table public.account_sanctions (
 id uuid primary key default gen_random_uuid(),
 case_id uuid not null unique references public.abuse_reports,
 user_id uuid not null references public.profiles,
 action text not null check(action in ('warning','claim_restriction','suspension')),
 reason text not null check(char_length(trim(reason)) between 10 and 2000),
 created_at timestamptz not null default now(), expires_at timestamptz,
 revoked_at timestamptz, revocation_reason text,
 appeal text check(char_length(trim(appeal)) between 10 and 2000),
 appeal_status text not null default 'none' check(appeal_status in ('none','pending','upheld','revoked')),
 appeal_response text,
 check((action='warning' and expires_at is null) or (action<>'warning' and expires_at is not null))
);
create index effective_account_sanctions on public.account_sanctions(user_id,action) where revoked_at is null;
alter table public.case_statements enable row level security;
alter table public.account_sanctions enable row level security;
revoke all on public.case_statements,public.account_sanctions from anon,authenticated;
grant select on public.account_sanctions to authenticated;
create policy sanction_self_admin on public.account_sanctions for select to authenticated
using(user_id=auth.uid() or public.is_admin());
grant all on public.case_statements,public.account_sanctions to service_role;

create function public.require_identity() returns uuid language plpgsql stable security definer set search_path=public as $$
begin
 if not exists(select 1 from profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and u.email_confirmed_at is not null) then raise exception 'Vui lòng đăng nhập bằng email đã xác thực' using errcode='42501'; end if;
 return auth.uid();
end $$;
create or replace function public.is_active() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and not p.suspended and u.email_confirmed_at is not null)
 and not exists(select 1 from account_sanctions s where s.user_id=auth.uid() and s.action='suspension' and s.revoked_at is null and s.expires_at>now())
$$;

create function public.require_case_access(p_case_id uuid) returns public.abuse_reports
language plpgsql stable security definer set search_path=public as $$
declare u uuid:=public.require_identity(); a abuse_reports;
begin
 select * into a from abuse_reports where id=p_case_id;
 if a.id is null or not (a.creator_id=u or public.is_admin() or exists(select 1 from claims c join reports r on r.id=c.report_id where c.id=a.claim_id and u in(c.claimant_id,r.owner_id))) then raise exception 'Không có quyền xem hồ sơ' using errcode='42501'; end if;
 return a;
end $$;
create function public.block_restricted_claim() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from account_sanctions s where s.user_id=new.claimant_id and s.revoked_at is null and s.action in ('claim_restriction','suspension') and s.expires_at>now()) then raise exception 'Tài khoản đang bị hạn chế tạo yêu cầu nhận đồ. Xem lý do và khiếu nại tại Tài khoản.' using errcode='42501'; end if;
 return new;
end $$;
create trigger restricted_claim before insert on public.claims for each row execute function public.block_restricted_claim();

create function public.assign_case_subject() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.claim_id is not null then select case when new.creator_id=c.claimant_id then r.owner_id else c.claimant_id end into new.subject_id from claims c join reports r on r.id=c.report_id where c.id=new.claim_id; end if;
 return new;
end $$;
create trigger assign_subject before insert on public.abuse_reports for each row execute function public.assign_case_subject();

create function public.case_record(p_case_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare a abuse_reports; c claims; owner uuid;
begin
 a:=public.require_case_access(p_case_id);
 select * into c from claims where id=a.claim_id;
 select owner_id into owner from reports where id=c.report_id;
 return jsonb_build_object(
 'case',to_jsonb(a),
 'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name)) from profiles p where p.id in(c.claimant_id,owner)),'[]'::jsonb),
 'statements',coalesce((select jsonb_agg(to_jsonb(s) order by s.updated_at) from case_statements s where s.case_id=a.id),'[]'::jsonb),
 'meetings',coalesce((select jsonb_agg(jsonb_build_object('place',m.place,'scheduled_at',m.scheduled_at,'status',m.status)) from meetings m where m.claim_id=c.id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(jsonb_build_object('event',e.event,'actor_id',e.actor_id,'created_at',e.created_at) order by e.created_at) from handover_events e where e.claim_id=c.id),'[]'::jsonb),
 'sanction',(select to_jsonb(s) from account_sanctions s where s.case_id=a.id));
end $$;

create function public.submit_case_statement(p_case_id uuid,p_body text) returns void
language plpgsql security definer set search_path=public as $$
declare a abuse_reports; u uuid:=public.require_identity();
begin
 a:=public.require_case_access(p_case_id);
 -- Serialize statements with case decisions. Never let an admin author a party's statement.
 select * into a from abuse_reports where id=a.id for update;
 if a.resolved or not exists(select 1 from claims c join reports r on r.id=c.report_id where c.id=a.claim_id and u in(c.claimant_id,r.owner_id)) then raise exception 'Chỉ hai bên được giải trình khi hồ sơ đang mở' using errcode='42501'; end if;
 insert into case_statements(case_id,user_id,body) values(a.id,u,trim(p_body))
 on conflict(case_id,user_id) do update set body=excluded.body,updated_at=now();
end $$;

create function public.review_case(p_case_id uuid,p_resolution text,p_target uuid,p_action text,p_reason text,p_findings text,p_heard_both boolean) returns void
language plpgsql security definer set search_path=public as $$
declare a abuse_reports; c claims; owner uuid; u uuid:=public.require_active(); v_sanction uuid;
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 select * into a from abuse_reports where id=p_case_id;
 if a.claim_id is null then raise exception 'Hồ sơ không có yêu cầu bàn giao'; end if;
 c:=public.lock_claim(a.claim_id);
 select owner_id into owner from reports where id=c.report_id;
 if u in(c.claimant_id,owner) then raise exception 'Quản trị viên liên quan không được tự xét hồ sơ' using errcode='42501'; end if;
 select * into a from abuse_reports where id=p_case_id for update;
 if a.resolved then return; end if;
 if p_resolution is null or p_resolution not in('reopen','close') or p_action is null or p_action not in('none','warning','claim_restriction','suspension') then raise exception 'Quyết định không hợp lệ'; end if;
 if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 or p_findings is null or char_length(trim(p_findings)) not between 10 and 2000 then raise exception 'Cần lý do và căn cứ từ 10 đến 2000 ký tự'; end if;
 if p_action<>'none' then
 if p_heard_both is distinct from true then raise exception 'Cần xác nhận đã cho cả hai bên cơ hội giải trình'; end if;
 if p_target is null or p_target not in(c.claimant_id,owner) or exists(select 1 from admins where user_id=p_target) then raise exception 'Chỉ xử lý tài khoản người dùng thuộc hồ sơ' using errcode='42501'; end if;
 insert into account_sanctions(case_id,user_id,action,reason,expires_at)
 values(a.id,p_target,p_action,trim(p_reason),case when p_action='warning' then null else now()+interval '7 days' end) returning id into v_sanction;
 perform public.notify(p_target,'Có quyết định xử lý tài khoản. Xem căn cứ và quyền khiếu nại tại Tài khoản.',c.id,c.report_id);
 end if;
 if p_resolution='reopen' then
 -- Do not reopen an old completed return if inventory has since been allocated elsewhere.
 if exists(select 1 from claims x where x.id<>c.id and (x.report_id=c.report_id or (c.lost_report_id is not null and x.lost_report_id=c.lost_report_id)) and x.status in('approved','disputed','completed')) then raise exception 'Tin đã có giao trả khác; không thể mở lại'; end if;
 update reports set status='open',revision=revision+1,ai_status='pending' where id in(c.report_id,c.lost_report_id) and status='returned';
 update claims set status='approved' where id=c.id;
 update meetings set status='cancelled' where claim_id=c.id and status<>'cancelled';
 delete from return_confirmations where claim_id=c.id;
 delete from handovers where claim_id=c.id;
 else
 if c.status<>'completed' then
 update claims set status='rejected' where id=c.id;
 update meetings set status='cancelled' where claim_id=c.id and status<>'cancelled';
 update handovers set code_hash=null,salt=null,expires_at=null where claim_id=c.id;
 end if;
 end if;
 update abuse_reports set resolved=true,resolution=p_resolution,findings=trim(p_findings),decision_reason=trim(p_reason),reviewed_by=u,resolved_at=now() where claim_id=c.id and not resolved;
 insert into audit_log(actor_id,action,target,note) values(u,'review_case',a.id,p_resolution||' / '||p_action||': '||trim(p_findings)||' / '||trim(p_reason));
 perform public.notify(c.claimant_id,'Hồ sơ bàn giao đã có kết quả. Xem lý do tại yêu cầu hoặc Tài khoản.',c.id,c.report_id);
 perform public.notify(owner,'Hồ sơ bàn giao đã có kết quả. Xem lý do tại yêu cầu hoặc Tài khoản.',c.id,c.report_id);
end $$;

create function public.my_accountability() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare u uuid:=public.require_identity();
begin
 return jsonb_build_object(
 'display_name',(select display_name from profiles where id=u),
 'is_admin',exists(select 1 from admins where user_id=u),
 'suspended',not public.is_active(),
 'sanctions',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('effective',s.revoked_at is null and (s.expires_at is null or s.expires_at>now())) order by s.created_at desc) from account_sanctions s where s.user_id=u),'[]'::jsonb),
 'cases',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'claim_id',a.claim_id,'reason',a.reason,'resolved',a.resolved,'resolution',a.resolution,'decision_reason',a.decision_reason,'findings',a.findings) order by a.created_at desc) from abuse_reports a where a.claim_id is not null and exists(select 1 from claims c join reports r on r.id=c.report_id where c.id=a.claim_id and u in(c.claimant_id,r.owner_id))),'[]'::jsonb));
end $$;

create function public.appeal_sanction(p_sanction_id uuid,p_body text) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_identity(); s account_sanctions;
begin
 select * into s from account_sanctions where id=p_sanction_id for update;
 if s.user_id is distinct from u then raise exception 'Chỉ tài khoản bị xử lý được khiếu nại' using errcode='42501'; end if;
 if p_body is null or char_length(trim(p_body)) not between 10 and 2000 then raise exception 'Khiếu nại cần từ 10 đến 2000 ký tự'; end if;
 if s.appeal_status='pending' then return; end if;
 if s.appeal_status<>'none' or s.revoked_at is not null or s.expires_at<=now() then raise exception 'Quyết định đã hết hiệu lực hoặc đã được xét khiếu nại'; end if;
 update account_sanctions set appeal=trim(p_body),appeal_status='pending' where id=s.id;
 insert into audit_log(actor_id,action,target,note) values(u,'appeal_sanction',s.id,'Người dùng yêu cầu xem xét lại quyết định');
end $$;

create function public.resolve_sanction_appeal(p_sanction_id uuid,p_revoke boolean,p_reason text) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); s account_sanctions; a abuse_reports;
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 select * into s from account_sanctions where id=p_sanction_id for update;
 if s.id is null then raise exception 'Không tìm thấy quyết định'; end if;
 a:=public.require_case_access(s.case_id);
 if exists(select 1 from claims c join reports r on r.id=c.report_id where c.id=a.claim_id and u in(c.claimant_id,r.owner_id)) then raise exception 'Quản trị viên liên quan không được xét khiếu nại' using errcode='42501'; end if;
 if p_revoke is null or p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 then raise exception 'Cần quyết định và lý do từ 10 đến 2000 ký tự'; end if;
 if s.revoked_at is not null then return; end if;
 if not p_revoke and s.appeal_status<>'pending' then raise exception 'Không có khiếu nại chờ xét'; end if;
 update account_sanctions set revoked_at=case when p_revoke then now() else null end,revocation_reason=case when p_revoke then trim(p_reason) else null end,appeal_status=case when p_revoke then 'revoked' else 'upheld' end,appeal_response=trim(p_reason) where id=s.id;
 insert into audit_log(actor_id,action,target,note) values(u,case when p_revoke then 'revoke_sanction' else 'uphold_sanction' end,s.id,trim(p_reason));
 perform public.notify(s.user_id,'Kết quả xem xét quyết định tài khoản đã được cập nhật. Xem tại Tài khoản.',a.claim_id,a.report_id);
end $$;

-- Keep ordinary moderation, but remove the old bypasses for unreviewed suspension/case decisions.
create or replace function public.admin_action(p_action text,p_target uuid,p_note text) returns void
language plpgsql security definer set search_path=public as $$
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 if p_note is null or char_length(trim(p_note))<5 then raise exception 'Cần lý do quản trị'; end if;
 case p_action
 when 'hide','unhide' then update reports set hidden=(p_action='hide'),revision=revision+1,ai_status=case when p_action='hide' then 'disabled' else 'pending' end where id=p_target;
 when 'restore' then update profiles set suspended=false where id=p_target;
 when 'suspend','resolve_reopen','resolve_reject' then raise exception 'Hãy mở hồ sơ, ghi căn cứ và quyết định qua quy trình xét duyệt';
 when 'resolve_abuse' then update abuse_reports set resolved=true,decision_reason=trim(p_note),reviewed_by=auth.uid(),resolved_at=now() where id=p_target and claim_id is null;
 else raise exception 'Thao tác không hợp lệ'; end case;
 if not found then raise exception 'Không tìm thấy đối tượng hoặc cần xét hồ sơ bàn giao'; end if;
 insert into audit_log(actor_id,action,target,note) values(auth.uid(),p_action,p_target,trim(p_note));
end $$;

revoke all on function public.require_identity(),public.require_case_access(uuid),public.block_restricted_claim(),public.assign_case_subject(),public.case_record(uuid),public.submit_case_statement(uuid,text),public.review_case(uuid,text,uuid,text,text,text,boolean),public.my_accountability(),public.appeal_sanction(uuid,text),public.resolve_sanction_appeal(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.case_record(uuid),public.submit_case_statement(uuid,text),public.review_case(uuid,text,uuid,text,text,text,boolean),public.my_accountability(),public.appeal_sanction(uuid,text),public.resolve_sanction_appeal(uuid,boolean,text) to authenticated,service_role;
