alter table public.reports add column self_recovered_at timestamptz
  check (self_recovered_at is null or (kind = 'LOST' and status = 'archived'));

create function public.my_report_activity(p_report_ids uuid[])
returns table(report_id uuid, pending_count integer, next_claim_id uuid, next_claim_status text,
              awaiting_peer boolean, suggestion_count integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := public.require_active();
begin
  if cardinality(p_report_ids) > 20 then
    raise exception 'Tối đa 20 tin mỗi lần';
  end if;
  return query
  select r.id, coalesce(q.incoming, 0), q.id, q.status, coalesce(q.linked, false),
    case when r.status = 'open' and not r.hidden and r.ai_status = 'ready'
      then (select count(*)::integer from public.get_suggestions(r.id))
      else 0 end
  from public.reports r
  left join lateral (
    select c.id, c.status, c.lost_report_id = r.id and c.report_id <> r.id as linked,
      count(*) filter (where c.report_id = r.id and c.status = 'pending') over ()::integer as incoming
    from public.claims c
    where (c.report_id = r.id or (c.lost_report_id = r.id and c.claimant_id = v_user))
      and c.status in ('pending', 'approved', 'disputed')
    order by case when c.status = 'disputed' then 0 when c.status = 'approved' then 1
      when c.report_id = r.id then 2 else 3 end, c.created_at, c.id
    limit 1
  ) q on true
  where r.owner_id = v_user and r.id = any(p_report_ids);
end;
$$;

create function public.mark_report_self_recovered(p_report_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public.require_active();
  r public.reports;
  c record;
begin
  select * into r from public.reports where id = p_report_id for update;
  if r.owner_id is distinct from v_user then
    raise exception 'Bạn chỉ có thể cập nhật tin do mình đăng' using errcode = '42501';
  end if;
  if r.self_recovered_at is not null then return; end if;
  if r.kind <> 'LOST' or r.status <> 'open' or r.hidden then
    raise exception 'Chỉ có thể ghi nhận tự tìm thấy với tin mất đang mở';
  end if;
  for c in
    select cl.id, case when cl.report_id = r.id then cl.claimant_id else target.owner_id end as peer
    from public.claims cl join public.reports target on target.id = cl.report_id
    where (cl.report_id = r.id or cl.lost_report_id = r.id) and cl.status = 'pending'
    order by cl.id for update of cl
  loop
    perform public.notify(c.peer, 'Người đăng đã tự tìm thấy đồ. Kết nối này đã đóng.', c.id, r.id);
  end loop;
  -- Reuse the archive transaction: ongoing handovers/disputes block closing.
  perform public.archive_report(r.id);
  update public.reports set self_recovered_at = now(), updated_at = now() where id = r.id;
end;
$$;

-- Serialize new linked requests with closing either of their reports, in the same
-- lock order as decide_claim, so a pending request cannot appear after closing.
create or replace function public.submit_claim(p_report_id uuid,p_evidence text,p_lost_report_id uuid,p_request_id uuid) returns uuid
language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); r reports; c claims; v_id uuid;
begin
 select * into c from claims where claimant_id=u and request_id=p_request_id;
 if found then
   if c.report_id<>p_report_id then raise exception 'Khóa gửi lặp thuộc yêu cầu khác'; end if;
   return c.id;
 end if;
 perform 1 from reports where id in (p_report_id, p_lost_report_id) order by id for update;
 select * into r from reports where id=p_report_id;
 if r.id is null or r.owner_id=u or r.status<>'open' or r.hidden then raise exception 'Không thể kết nối tin này'; end if;
 if p_lost_report_id is not null and (r.kind<>'FOUND' or not exists(
   select 1 from reports where id=p_lost_report_id and owner_id=u and kind='LOST' and status='open' and not hidden
 )) then raise exception 'Tin mất không hợp lệ'; end if;
 insert into claims(report_id,claimant_id,lost_report_id,request_id) values(r.id,u,p_lost_report_id,p_request_id) returning id into v_id;
 insert into claim_evidence values(v_id,trim(p_evidence));
 perform public.notify(r.owner_id,case when r.kind='LOST' then 'Có người báo đã nhặt được đồ của bạn' else 'Có yêu cầu nhận đồ mới' end,v_id,r.id);
 return v_id;
end $$;

revoke execute on function public.my_report_activity(uuid[]), public.mark_report_self_recovered(uuid) from public, anon;
grant execute on function public.my_report_activity(uuid[]), public.mark_report_self_recovered(uuid) to authenticated;
