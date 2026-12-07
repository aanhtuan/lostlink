-- Future returns use recipient-held codes. Historical confirmations are retained.
create table public.handovers (
 claim_id uuid primary key references public.claims,
 meeting_id uuid not null references public.meetings,
 code_hash bytea, salt uuid, expires_at timestamptz,
 attempts integer not null default 0 check(attempts between 0 and 5),
 blocked_until timestamptz, reported_at timestamptz, verified_at timestamptz
);
create table public.handover_events (
 id bigint generated always as identity primary key,
 claim_id uuid not null references public.claims,
 meeting_id uuid references public.meetings,
 actor_id uuid references public.profiles,
 event text not null check(event in ('code_issued','delivery_reported','verified','invalidated')),
 created_at timestamptz not null default now()
);
alter table public.handovers enable row level security;
alter table public.handover_events enable row level security;
create policy handover_party on public.handovers for select to authenticated using(public.is_party(claim_id));
create policy handover_event_party on public.handover_events for select to authenticated using(public.is_party(claim_id));
revoke all on public.handovers,public.handover_events from anon,authenticated;
-- Never grant challenge material, including via SELECT * or realtime publication.
grant select(claim_id,meeting_id,expires_at,blocked_until,reported_at,verified_at) on public.handovers to authenticated;
grant select on public.handover_events to authenticated;
grant all on public.handovers,public.handover_events to service_role;
grant usage,select on sequence public.handover_events_id_seq to service_role;

create function public.handover_status(p_claim_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_party(p_claim_id) then raise exception 'Không có quyền' using errcode='42501'; end if;
 return (select jsonb_build_object('meeting_id',meeting_id,'expires_at',expires_at,'blocked_until',blocked_until,'reported_at',reported_at,'verified_at',verified_at) from handovers where claim_id=p_claim_id);
end $$;

create function public.require_handover(p_claim_id uuid) returns public.meetings
language plpgsql security definer set search_path=public as $$
declare c claims; m meetings;
begin
 c:=public.lock_claim(p_claim_id);
 if not public.can_chat(c.id) or exists(select 1 from abuse_reports where claim_id=c.id and not resolved) then
 raise exception 'Giao trả chưa được duyệt hoặc đang tạm dừng để xem xét' using errcode='42501'; end if;
 select * into m from meetings where claim_id=c.id and status='accepted';
 if m.id is null then raise exception 'Hai bên phải đồng ý lịch hẹn trước'; end if;
 return m;
end $$;

create function public.issue_handover_code(p_claim_id uuid) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare u uuid:=public.require_active(); m meetings; h handovers; v_code text; v_salt uuid:=gen_random_uuid(); v_exp timestamptz:=now()+interval '10 minutes';
begin
 m:=public.require_handover(p_claim_id);
 if not exists(select 1 from claims where id=p_claim_id and claimant_id=u) then
 raise exception 'Chỉ người nhận được tạo mã bàn giao' using errcode='42501'; end if;
 select * into h from handovers where claim_id=p_claim_id;
 if h.blocked_until>now() then raise exception 'Đã nhập sai 5 lần. Chờ hết 10 phút rồi tạo mã mới.'; end if;
 v_code:=lpad(((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)%1000000)::text,6,'0');
 insert into handovers(claim_id,meeting_id,code_hash,salt,expires_at)
 values(p_claim_id,m.id,extensions.digest(v_salt::text||v_code,'sha256'),v_salt,v_exp)
 on conflict(claim_id) do update set meeting_id=m.id,code_hash=excluded.code_hash,salt=v_salt,expires_at=v_exp,
 attempts=case when handovers.blocked_until is not null then 0 else handovers.attempts end,blocked_until=null;
 insert into handover_events(claim_id,meeting_id,actor_id,event) values(p_claim_id,m.id,u,'code_issued');
 return jsonb_build_object('code',v_code,'expires_at',v_exp);
end $$;

create function public.verify_handover_code(p_claim_id uuid,p_code text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare u uuid:=public.require_active(); c claims; r reports; m meetings; h handovers;
begin
 c:=public.lock_claim(p_claim_id); select * into r from reports where id=c.report_id;
 if r.owner_id is distinct from u then raise exception 'Chỉ người giao được nhập mã bàn giao' using errcode='42501'; end if;
 if exists(select 1 from abuse_reports where claim_id=c.id and not resolved) then raise exception 'Yêu cầu đang có tranh chấp'; end if;
 -- A lost response can be retried without reusing the secret or duplicating effects.
 if c.status='completed' and exists(select 1 from handovers where claim_id=c.id and verified_at is not null) then return jsonb_build_object('ok',true,'completed',true); end if;
 m:=public.require_handover(c.id);
 select * into h from handovers where claim_id=c.id;
 if h.blocked_until>now() then return jsonb_build_object('ok',false,'error','Đã nhập sai 5 lần. Vui lòng chờ 10 phút.'); end if;
 if h.code_hash is null or h.meeting_id<>m.id or h.expires_at<=now() then return jsonb_build_object('ok',false,'error','Mã đã hết hạn hoặc chưa được tạo. Nhờ người nhận tạo mã mới.'); end if;
 if p_code is null or trim(p_code)!~'^[0-9]{6}$' or extensions.digest(h.salt::text||trim(p_code),'sha256') is distinct from h.code_hash then
 update handovers set attempts=least(5,attempts+1),blocked_until=case when attempts>=4 then now()+interval '10 minutes' else null end where claim_id=c.id;
 return jsonb_build_object('ok',false,'error',case when h.attempts>=4 then 'Đã nhập sai 5 lần. Vui lòng chờ 10 phút.' else 'Mã chưa đúng. Kiểm tra lại với người nhận.' end);
 end if;
 update handovers set verified_at=now(),code_hash=null,salt=null,expires_at=null,attempts=0,blocked_until=null where claim_id=c.id;
 insert into handover_events(claim_id,meeting_id,actor_id,event) values(c.id,m.id,u,'verified');
 update claims set status='completed' where id=c.id;
 update reports set status='returned',revision=revision+1,ai_status='disabled' where id in (c.report_id,c.lost_report_id);
 update claims set status='rejected' where report_id=c.report_id and id<>c.id and status='pending';
 perform public.notify(c.claimant_id,'Đã hoàn tất giao trả bằng mã bàn giao',c.id,c.report_id);
 perform public.notify(u,'Đã hoàn tất giao trả bằng mã bàn giao',c.id,c.report_id);
 return jsonb_build_object('ok',true,'completed',true);
end $$;

create function public.report_delivery(p_claim_id uuid) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; m meetings;
begin
 m:=public.require_handover(p_claim_id); select * into c from claims where id=p_claim_id;
 if not exists(select 1 from reports where id=c.report_id and owner_id=u) then raise exception 'Chỉ người giao được báo đã giao' using errcode='42501'; end if;
 if exists(select 1 from handovers where claim_id=c.id and meeting_id=m.id and reported_at is not null) then return; end if;
 insert into handovers(claim_id,meeting_id,reported_at) values(c.id,m.id,now())
 on conflict(claim_id) do update set reported_at=now(),meeting_id=m.id;
 insert into handover_events(claim_id,meeting_id,actor_id,event) values(c.id,m.id,u,'delivery_reported');
 perform public.notify(c.claimant_id,'Người giao báo đã giao — chưa được xác thực. Nếu chưa nhận được đồ, hãy báo cáo.',c.id,c.report_id);
end $$;

create function public.invalidate_handover() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 update handovers set code_hash=null,salt=null,expires_at=null,reported_at=null
 where claim_id=new.claim_id and verified_at is null;
 if found then insert into handover_events(claim_id,meeting_id,actor_id,event) values(new.claim_id,new.id,auth.uid(),'invalidated'); end if;
 return new;
end $$;
create trigger invalidate_meeting_handover after update of status on public.meetings
for each row when(old.status is distinct from new.status) execute function public.invalidate_handover();

create or replace function public.confirm_return(p_claim_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
begin
 perform public.require_active();
 raise exception 'Luồng xác nhận cũ đã ngừng. Người nhận tạo mã bàn giao và người giao nhập mã để hoàn tất.';
end $$;

create or replace function public.dispute_claim(p_claim_id uuid,p_reason text) returns void
language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active(); v_id uuid;
begin
 c:=public.lock_claim(p_claim_id);
 if not public.is_party(c.id) or c.status not in ('approved','disputed','completed') then raise exception 'Không thể mở tranh chấp' using errcode='42501'; end if;
 if p_reason is null or char_length(trim(p_reason)) not between 10 and 2000 then raise exception 'Nội dung báo cáo cần từ 10 đến 2000 ký tự'; end if;
 select id into v_id from abuse_reports where claim_id=c.id and creator_id=u and not resolved order by created_at limit 1;
 if v_id is not null then update abuse_reports set reason=trim(p_reason) where id=v_id; return; end if;
 -- Do not reopen returned inventory on an allegation alone.
 if c.status<>'completed' then update claims set status='disputed' where id=c.id; end if;
 insert into abuse_reports(creator_id,report_id,claim_id,reason) values(u,c.report_id,c.id,trim(p_reason));
 delete from return_confirmations where claim_id=c.id;
 update handovers set code_hash=null,salt=null,expires_at=null where claim_id=c.id;
 perform public.notify(case when u=c.claimant_id then (select owner_id from reports where id=c.report_id) else c.claimant_id end,'Có báo cáo giao trả cần hai bên giải trình',c.id,c.report_id);
end $$;

revoke all on function public.handover_status(uuid),public.require_handover(uuid),public.issue_handover_code(uuid),public.verify_handover_code(uuid,text),public.report_delivery(uuid),public.invalidate_handover() from public,anon,authenticated;
grant execute on function public.handover_status(uuid),public.issue_handover_code(uuid),public.verify_handover_code(uuid,text),public.report_delivery(uuid) to authenticated,service_role;
