-- An in-app notice starts a 48-hour response window. The case finding is separate
-- from inventory: an unverified outcome must not make a previously closed item claimable again.
alter table public.abuse_reports
  add column response_due_at timestamptz,
  add column handover_finding text check (handover_finding in ('confirmed','unverified'));
alter table public.reports
  add column return_unverified boolean not null default false;
alter table public.claims
  add column handover_review_state text check (handover_review_state in ('pending','confirmed','unverified'));

-- Existing open disputes get a full window and both parties are notified.
with pending as (
  update public.abuse_reports
  set response_due_at=now()+interval '48 hours'
  where claim_id is not null and not resolved
  returning claim_id
)
update public.claims set handover_review_state='pending'
where id in (select claim_id from pending);

update public.reports r set return_unverified=true
where r.status='returned' and exists(
  select 1 from public.claims c where c.handover_review_state='pending'
  and c.status='completed' and r.id in(c.report_id,c.lost_report_id)
);

do $$
declare pending record;
begin
  for pending in
    select c.id,c.claimant_id,c.report_id,r.owner_id
    from public.claims c join public.reports r on r.id=c.report_id
    where c.handover_review_state='pending'
  loop
    perform public.notify(pending.claimant_id,'Hồ sơ bàn giao đang mở. Hai bên có 48 giờ để giải trình. Xem hạn trong hồ sơ.',pending.id,pending.report_id);
    perform public.notify(pending.owner_id,'Hồ sơ bàn giao đang mở. Hai bên có 48 giờ để giải trình. Xem hạn trong hồ sơ.',pending.id,pending.report_id);
  end loop;
end $$;

create or replace function public.submit_case_statement(p_case_id uuid,p_body text) returns void
language plpgsql security definer set search_path=public as $$
declare a abuse_reports; u uuid:=public.require_identity();
begin
 a:=public.require_case_access(p_case_id);
 -- Serialize statements with case decisions. Never let an admin author a party's statement.
 select * into a from abuse_reports where id=a.id for update;
 if a.resolved or not exists(select 1 from claims c join reports r on r.id=c.report_id where c.id=a.claim_id and u in(c.claimant_id,r.owner_id)) then raise exception 'Chỉ hai bên được giải trình khi hồ sơ đang mở' using errcode='42501'; end if;
 if a.response_due_at is null or clock_timestamp()>=a.response_due_at then
   raise exception 'Đã hết hạn giải trình. Vui lòng chờ kết quả hồ sơ.';
 end if;
 insert into case_statements(case_id,user_id,body) values(a.id,u,trim(p_body))
 on conflict(case_id,user_id) do update set body=excluded.body,updated_at=now();
end $$;

create or replace function public.dispute_claim(p_claim_id uuid,p_reason text) returns void
language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active(); a abuse_reports; owner uuid; deadline timestamptz;
begin
 if not public.is_party(p_claim_id) then
   raise exception 'Không thể mở tranh chấp' using errcode='42501';
 end if;
 select * into c from claims where id=p_claim_id;
 perform 1 from reports where id in(c.report_id,c.lost_report_id) order by id for update;
 c:=public.lock_claim(p_claim_id);
 if not public.is_party(c.id) or c.status not in ('approved','disputed','completed') then raise exception 'Không thể mở tranh chấp' using errcode='42501'; end if;
 if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 then raise exception 'Nội dung báo cáo cần từ 10 đến 2000 ký tự'; end if;
 select owner_id into owner from reports where id=c.report_id;
 -- Both parties share the open case and its original deadline.
 select * into a from abuse_reports where claim_id=c.id and not resolved
 order by created_at,id limit 1 for update;
 if found then
   if clock_timestamp()>=a.response_due_at then
     raise exception 'Đã hết hạn giải trình. Vui lòng chờ kết quả hồ sơ.';
   end if;
   if a.creator_id=u then
     update abuse_reports set reason=trim(p_reason) where id=a.id;
   else
     perform public.submit_case_statement(a.id,p_reason);
   end if;
   return;
 end if;
 deadline:=clock_timestamp()+interval '48 hours';
 -- Keep closed inventory reserved while the report is being reviewed.
 update claims set status=case when c.status='completed' then c.status else 'disputed' end,
   handover_review_state='pending' where id=c.id;
 if c.status='completed' then
   update reports set return_unverified=true
   where id in(c.report_id,c.lost_report_id) and status='returned';
 end if;
 insert into abuse_reports(creator_id,report_id,claim_id,reason,response_due_at)
 values(u,c.report_id,c.id,trim(p_reason),deadline);
 delete from return_confirmations where claim_id=c.id;
 update handovers set code_hash=null,salt=null,expires_at=null where claim_id=c.id;
 perform public.notify(c.claimant_id,'Hồ sơ bàn giao đã mở. Hai bên có 48 giờ để giải trình. Xem hạn trong hồ sơ.',c.id,c.report_id);
 perform public.notify(owner,'Hồ sơ bàn giao đã mở. Hai bên có 48 giờ để giải trình. Xem hạn trong hồ sơ.',c.id,c.report_id);
end $$;

create or replace function public.case_record(p_case_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare a abuse_reports; c claims; owner uuid; party boolean;
begin
 a:=public.require_case_access(p_case_id);
 select * into c from claims where id=a.claim_id;
 select owner_id into owner from reports where id=c.report_id;
 party:=coalesce(auth.uid() in(c.claimant_id,owner),false);
 return jsonb_build_object(
 'case',to_jsonb(a),
 'claim_status',c.status,
 'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name)) from profiles p where p.id in(c.claimant_id,owner)),'[]'::jsonb),
 'statements',coalesce((select jsonb_agg(to_jsonb(s) order by s.updated_at) from case_statements s where s.case_id=a.id),'[]'::jsonb),
 'meetings',coalesce((select jsonb_agg(jsonb_build_object('scheduled_at',m.scheduled_at,'status',m.status)
   || case when party then jsonb_build_object('place',m.place) else '{}'::jsonb end
   order by m.created_at) from meetings m where m.claim_id=c.id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(jsonb_build_object('event',e.event,'actor_id',e.actor_id,'created_at',e.created_at) order by e.created_at) from handover_events e where e.claim_id=c.id),'[]'::jsonb),
 'sanction',(select to_jsonb(s) from account_sanctions s where s.case_id=a.id));
end $$;

create or replace function public.review_case(p_case_id uuid,p_resolution text,p_target uuid,p_action text,p_reason text,p_findings text,p_heard_both boolean) returns void
language plpgsql security definer set search_path=public as $$
declare a abuse_reports; c claims; owner uuid; u uuid:=public.require_active(); finding text;
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 select * into a from abuse_reports where id=p_case_id;
 if a.claim_id is null then raise exception 'Hồ sơ không có yêu cầu bàn giao'; end if;
 select * into c from claims where id=a.claim_id;
 perform 1 from reports where id in(c.report_id,c.lost_report_id) order by id for update;
 c:=public.lock_claim(a.claim_id);
 select owner_id into owner from reports where id=c.report_id;
 if u in(c.claimant_id,owner) then raise exception 'Quản trị viên liên quan không được tự xét hồ sơ' using errcode='42501'; end if;
 select * into a from abuse_reports where id=p_case_id for update;
 if a.resolved then return; end if;
 if p_resolution is null or p_resolution not in('reopen','close_confirmed','close_unverified') or p_action is null or p_action not in('none','warning','claim_restriction','suspension') then raise exception 'Quyết định không hợp lệ'; end if;
 if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 or p_findings is null or char_length(trim(p_findings)) not between 10 and 2000 then raise exception 'Cần lý do và căn cứ từ 10 đến 2000 ký tự'; end if;
 -- Recheck under the same case lock used when saving statements.
 if a.response_due_at is null or (clock_timestamp()<a.response_due_at and
   (select count(*) from case_statements where case_id=a.id and user_id in(c.claimant_id,owner))<2) then
   raise exception 'Cần chờ cả hai bên giải trình hoặc hết hạn 48 giờ.';
 end if;
 if p_resolution='close_confirmed' and c.status<>'completed' then
   raise exception 'Chưa có xác nhận giao đồ để giữ kết quả giao trả.';
 end if;
 finding:=case p_resolution when 'close_confirmed' then 'confirmed' when 'close_unverified' then 'unverified' end;
 if p_action<>'none' then
 if p_heard_both is distinct from true then raise exception 'Cần xác nhận đã cho cả hai bên cơ hội giải trình'; end if;
 if p_target is null or p_target not in(c.claimant_id,owner) or exists(select 1 from admins where user_id=p_target) then raise exception 'Chỉ xử lý tài khoản người dùng thuộc hồ sơ' using errcode='42501'; end if;
 insert into account_sanctions(case_id,user_id,action,reason,expires_at)
 values(a.id,p_target,p_action,trim(p_reason),case when p_action='warning' then null else now()+interval '7 days' end);
 perform public.notify(p_target,'Có quyết định xử lý tài khoản. Xem căn cứ và quyền khiếu nại tại Tài khoản.',c.id,c.report_id);
 end if;
 if p_resolution='reopen' then
 -- Do not reopen an old completed return if inventory has since been allocated elsewhere.
 if exists(select 1 from claims x where x.id<>c.id and (x.report_id in(c.report_id,c.lost_report_id) or x.lost_report_id in(c.report_id,c.lost_report_id)) and x.status in('approved','disputed','completed')) then raise exception 'Tin đã có giao trả khác; không thể mở lại'; end if;
 update reports set status='open',return_unverified=false,revision=revision+1,ai_status='pending' where id in(c.report_id,c.lost_report_id) and status='returned';
 update claims set status='approved',handover_review_state=null where id=c.id;
 update meetings set status='cancelled' where claim_id=c.id and status<>'cancelled';
 delete from return_confirmations where claim_id=c.id;
 delete from handovers where claim_id=c.id;
 else
 update claims set handover_review_state=finding,
   status=case when c.status='completed' then c.status else 'rejected' end where id=c.id;
 if c.status='completed' then
 update reports set return_unverified=(finding='unverified')
 where id in(c.report_id,c.lost_report_id) and status='returned';
 else
 update meetings set status='cancelled' where claim_id=c.id and status<>'cancelled';
 update handovers set code_hash=null,salt=null,expires_at=null where claim_id=c.id;
 end if;
 end if;
 update abuse_reports set resolved=true,resolution=case when p_resolution='reopen' then 'reopen' else 'close' end,
   handover_finding=finding,findings=trim(p_findings),decision_reason=trim(p_reason),reviewed_by=u,resolved_at=now()
 where claim_id=c.id and not resolved;
 insert into audit_log(actor_id,action,target,note) values(u,'review_case',a.id,p_resolution||' / '||p_action||': '||trim(p_findings)||' / '||trim(p_reason));
 perform public.notify(c.claimant_id,'Hồ sơ bàn giao đã có kết quả. Xem lý do tại yêu cầu hoặc Tài khoản.',c.id,c.report_id);
 perform public.notify(owner,'Hồ sơ bàn giao đã có kết quả. Xem lý do tại yêu cầu hoặc Tài khoản.',c.id,c.report_id);
end $$;
