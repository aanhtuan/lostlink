-- Either report type can start a private connection. The report author reviews it;
-- the person holding the item confirms delivery, regardless of who posted first.
create or replace function public.submit_claim(p_report_id uuid,p_evidence text,p_lost_report_id uuid,p_request_id uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); r reports; c claims; v_id uuid;
begin
 select * into c from claims where claimant_id=u and request_id=p_request_id;
 if found then
   if c.report_id<>p_report_id then raise exception 'Khóa gửi lặp thuộc yêu cầu khác'; end if;
   return c.id;
 end if;
 select * into r from reports where id=p_report_id for update;
 if r.id is null or r.owner_id=u or r.status<>'open' or r.hidden then raise exception 'Không thể kết nối tin này'; end if;
 if p_lost_report_id is not null and (r.kind<>'FOUND' or not exists(
   select 1 from reports where id=p_lost_report_id and owner_id=u and kind='LOST' and status='open' and not hidden
 )) then raise exception 'Tin mất không hợp lệ'; end if;
 insert into claims(report_id,claimant_id,lost_report_id,request_id) values(r.id,u,p_lost_report_id,p_request_id) returning id into v_id;
 insert into claim_evidence values(v_id,trim(p_evidence));
 perform public.notify(r.owner_id,case when r.kind='LOST' then 'Có người báo đã nhặt được đồ của bạn' else 'Có yêu cầu nhận đồ mới' end,v_id,r.id);
 return v_id;
end $$;

create or replace function public.decide_claim(p_claim_id uuid,p_approve boolean) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; r reports;
begin
 select * into c from claims where id=p_claim_id;
 -- A LOST report can be a connection's main report or a linked report. Lock both
 -- in the same order so opposite-direction approvals cannot reserve it twice.
 perform 1 from reports where id in(c.report_id,c.lost_report_id) order by id for update;
 c:=public.lock_claim(p_claim_id);
 select * into r from reports where id=c.report_id;
 if r.owner_id<>u then raise exception 'Không có quyền' using errcode='42501'; end if;
 if c.status=(case when p_approve then 'approved' else 'rejected' end) then return; end if;
 if c.status<>'pending' or r.status<>'open' or r.hidden then raise exception 'Yêu cầu không còn chờ duyệt'; end if;
 if p_approve and exists(
   select 1 from claims other where other.id<>c.id and other.status in ('approved','disputed')
   and (other.report_id in(c.report_id,c.lost_report_id) or other.lost_report_id in(c.report_id,c.lost_report_id))
 ) then raise exception 'Tin đã có kết nối được chấp thuận'; end if;
 if p_approve and c.lost_report_id is not null and not exists(
   select 1 from reports where id=c.lost_report_id and owner_id=c.claimant_id and kind='LOST' and status='open' and not hidden
 ) then raise exception 'Tin mất liên kết không còn đang mở'; end if;
 if exists(select 1 from profiles where id=c.claimant_id and suspended)
 or exists(select 1 from account_sanctions where user_id=c.claimant_id and action='suspension' and revoked_at is null and expires_at>now()) then
   raise exception 'Tài khoản đã tạm khóa' using errcode='42501';
 end if;
 update claims set status=case when p_approve then 'approved' else 'rejected' end where id=c.id;
 perform public.notify(c.claimant_id,case when p_approve then 'Yêu cầu đã được chấp thuận' else 'Yêu cầu chưa được chấp thuận' end,c.id,r.id);
end $$;

create or replace function public.complete_handover(p_claim_id uuid) returns boolean
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; r reports; m meetings; holder uuid; recipient uuid;
begin
 select * into c from claims where id=p_claim_id;
 perform 1 from reports where id in(c.report_id,c.lost_report_id) order by id for update;
 c:=public.lock_claim(p_claim_id);
 select * into r from reports where id=c.report_id;
 holder:=case when r.kind='FOUND' then r.owner_id else c.claimant_id end;
 recipient:=case when r.kind='FOUND' then c.claimant_id else r.owner_id end;
 if holder is distinct from u then raise exception 'Chỉ người giao được xác nhận đã giao đồ' using errcode='42501'; end if;
 if c.status='completed' then return true; end if;
 m:=public.require_handover(c.id);
 if exists(select 1 from account_sanctions s where s.user_id=recipient and s.action='suspension' and s.revoked_at is null and s.expires_at>now()) then
   raise exception 'Tài khoản người nhận đang bị đình chỉ hoạt động' using errcode='42501';
 end if;
 insert into handovers(claim_id,meeting_id,delivered_at) values(c.id,m.id,now())
 on conflict(claim_id) do update set meeting_id=m.id,delivered_at=now(),code_hash=null,salt=null,expires_at=null,attempts=0,blocked_until=null;
 insert into handover_events(claim_id,meeting_id,actor_id,event) values(c.id,m.id,u,'delivery_confirmed');
 update claims set status='completed' where id=c.id;
 update reports set status='returned',revision=revision+1,ai_status='disabled' where id in(c.report_id,c.lost_report_id);
 update claims set status='rejected' where id<>c.id and status='pending'
   and (report_id in(c.report_id,c.lost_report_id) or lost_report_id in(c.report_id,c.lost_report_id));
 perform public.notify(recipient,'Người giao đã xác nhận giao đồ. Nếu chưa nhận được đồ, mở yêu cầu để báo cáo.',c.id,c.report_id);
 perform public.notify(holder,'Bạn đã xác nhận giao đồ. Giao trả đã hoàn tất; người nhận có thể báo cáo vấn đề.',c.id,c.report_id);
 return true;
end $$;

-- Administrator reopen decisions obey the same cross-direction reservation rule.
create or replace function public.review_case(p_case_id uuid,p_resolution text,p_target uuid,p_action text,p_reason text,p_findings text,p_heard_both boolean) returns void
language plpgsql security definer set search_path=public as $$
declare a abuse_reports; c claims; owner uuid; u uuid:=public.require_active(); v_sanction uuid;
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
 if exists(select 1 from claims x where x.id<>c.id and (x.report_id in(c.report_id,c.lost_report_id) or x.lost_report_id in(c.report_id,c.lost_report_id)) and x.status in('approved','disputed','completed')) then raise exception 'Tin đã có giao trả khác; không thể mở lại'; end if;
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

