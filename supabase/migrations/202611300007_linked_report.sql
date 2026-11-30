create or replace function public.decide_claim(p_claim_id uuid,p_approve boolean) returns void language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; r reports;
begin
 c:=public.lock_claim(p_claim_id); select * into r from reports where id=c.report_id;
 if r.owner_id<>u then raise exception 'Không có quyền' using errcode='42501'; end if;
 if c.status=(case when p_approve then 'approved' else 'rejected' end) then return; end if;
 if c.status<>'pending' or r.status<>'open' or r.hidden then raise exception 'Yêu cầu không còn chờ duyệt'; end if;
 if p_approve and exists(select 1 from claims where report_id=r.id and status in ('approved','disputed')) then raise exception 'Tin đã có yêu cầu được chấp thuận'; end if;
 if p_approve and c.lost_report_id is not null and not exists(select 1 from reports where id=c.lost_report_id and owner_id=c.claimant_id and kind='LOST' and status='open' and not hidden) then raise exception 'Tin mất liên kết không còn đang mở'; end if;
 if exists(select 1 from profiles where id=c.claimant_id and suspended) then raise exception 'Tài khoản đã tạm khóa'; end if;
 update claims set status=case when p_approve then 'approved' else 'rejected' end where id=c.id;
 perform public.notify(c.claimant_id,case when p_approve then 'Yêu cầu đã được chấp thuận' else 'Yêu cầu chưa được chấp thuận' end,c.id,r.id);
end $$;
