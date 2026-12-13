create function public.admin_case_activity(p_days integer)
returns table(day date, received integer, processed integer)
language plpgsql stable security invoker set search_path = ''
as $$
declare
  last_day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  first_day date;
  starts_at timestamptz;
  ends_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Chỉ quản trị viên' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (7, 14, 30) then
    raise exception 'Khoảng ngày không hợp lệ' using errcode = '22023';
  end if;

  first_day := last_day - (p_days - 1);
  starts_at := first_day::timestamp at time zone 'Asia/Ho_Chi_Minh';
  ends_at := (last_day + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';

  return query
  with intake as (
    select (a.created_at at time zone 'Asia/Ho_Chi_Minh')::date as local_day, count(*)::integer as n
    from public.abuse_reports a
    where a.created_at >= starts_at and a.created_at < ends_at
    group by 1
  ), resolutions as (
    select (a.resolved_at at time zone 'Asia/Ho_Chi_Minh')::date as local_day, count(*)::integer as n
    from public.abuse_reports a
    where a.resolved and a.resolved_at >= starts_at and a.resolved_at < ends_at
    group by 1
  )
  select first_day + d.offset_days, coalesce(i.n, 0), coalesce(r.n, 0)
  from generate_series(0, p_days - 1) as d(offset_days)
  left join intake i on i.local_day = first_day + d.offset_days
  left join resolutions r on r.local_day = first_day + d.offset_days
  order by d.offset_days;
end;
$$;

revoke execute on function public.admin_case_activity(integer) from public, anon;
grant execute on function public.admin_case_activity(integer) to authenticated;
