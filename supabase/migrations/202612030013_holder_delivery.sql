-- User correction: holder confirms delivery; recipient can report nonreceipt afterward.
-- Historical verified returns/events remain intact. No reset or retroactive completion.
alter table public.handovers add column delivered_at timestamptz;
alter table public.handover_events drop constraint handover_events_event_check;
alter table public.handover_events add constraint handover_events_event_check
 check(event in ('code_issued','delivery_reported','verified','invalidated','delivery_confirmed'));
grant select(delivered_at) on public.handovers to authenticated;

insert into public.handover_events(claim_id,meeting_id,event)
select claim_id,meeting_id,'invalidated' from public.handovers where code_hash is not null;
update public.handovers set code_hash=null,salt=null,expires_at=null,attempts=0,blocked_until=null;

create or replace function public.handover_status(p_claim_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_party(p_claim_id) then raise exception 'Không có quyền' using errcode='42501'; end if;
 return (select jsonb_build_object('meeting_id',meeting_id,'reported_at',reported_at,'verified_at',verified_at,'delivered_at',delivered_at) from handovers where claim_id=p_claim_id);
end $$;

create function public.complete_handover(p_claim_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; r reports; m meetings;
begin
 c:=public.lock_claim(p_claim_id);
 select * into r from reports where id=c.report_id;
 if r.owner_id is distinct from u then raise exception 'Chỉ người giao được xác nhận đã giao đồ' using errcode='42501'; end if;
 -- Lost responses and retries during a later complaint never duplicate or undo effects.
 -- Preserve historical completed returns without inventing a new confirmation event.
 if c.status='completed' then return true; end if;
 m:=public.require_handover(c.id);
 if exists(select 1 from account_sanctions s where s.user_id=c.claimant_id and s.action='suspension' and s.revoked_at is null and s.expires_at>now()) then
 raise exception 'Tài khoản người nhận đang bị đình chỉ hoạt động' using errcode='42501'; end if;
 insert into handovers(claim_id,meeting_id,delivered_at) values(c.id,m.id,now())
 on conflict(claim_id) do update set meeting_id=m.id,delivered_at=now(),code_hash=null,salt=null,expires_at=null,attempts=0,blocked_until=null;
 insert into handover_events(claim_id,meeting_id,actor_id,event) values(c.id,m.id,u,'delivery_confirmed');
 update claims set status='completed' where id=c.id;
 update reports set status='returned',revision=revision+1,ai_status='disabled' where id in(c.report_id,c.lost_report_id);
 update claims set status='rejected' where report_id=c.report_id and id<>c.id and status='pending';
 perform public.notify(c.claimant_id,'Người giao đã xác nhận giao đồ. Nếu chưa nhận được đồ, mở yêu cầu để báo cáo.',c.id,c.report_id);
 perform public.notify(u,'Bạn đã xác nhận giao đồ. Giao trả đã hoàn tất; người nhận có thể báo cáo vấn đề.',c.id,c.report_id);
 return true;
end $$;

-- Stale clients must reload rather than silently convert an unverified report into completion.
create or replace function public.report_delivery(p_claim_id uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
 perform public.require_active();
 raise exception 'Luồng báo đã giao cũ đã ngừng. Tải lại trang và dùng Xác nhận đã giao đồ.';
end $$;
create or replace function public.issue_handover_code(p_claim_id uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
 raise exception 'Mã bàn giao đã ngừng sử dụng. Người giao xác nhận đã giao đồ.';
end $$;
create or replace function public.verify_handover_code(p_claim_id uuid,p_code text) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
 raise exception 'Mã bàn giao đã ngừng sử dụng. Người giao xác nhận đã giao đồ.';
end $$;
create or replace function public.confirm_return(p_claim_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
begin
 perform public.require_active();
 raise exception 'Luồng xác nhận cũ đã ngừng. Tải lại trang và dùng Xác nhận đã giao đồ.';
end $$;

revoke all on function public.issue_handover_code(uuid),public.verify_handover_code(uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.complete_handover(uuid) from public,anon,authenticated;
grant execute on function public.complete_handover(uuid) to authenticated,service_role;
