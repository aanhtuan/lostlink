-- Find reports around one confirmed map point without returning private pins.
create function public.journey_landmark_reports(
  p_item text, p_lat double precision, p_lng double precision,
  p_radius integer default 300, p_area_hint text default null,
  p_from timestamptz default null, p_until timestamptz default null
) returns table (
  id uuid, title text, kind text, category text, area text, description text,
  status text, owner_id uuid, occurred_at timestamptz, ai_status text, hidden boolean,
  match_type text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_center extensions.geography;
  v_query tsquery;
  v_hint text := lower(btrim(p_area_hint));
begin
  perform public.require_active();
  if not public.is_journey_point(p_lat, p_lng)
      or coalesce(char_length(btrim(p_item)), 0) not between 2 and 100
      or p_radius is null or p_radius not in (300, 500)
      or char_length(v_hint) > 100
      or (p_from is not null and p_until is not null and p_from >= p_until) then
    raise exception 'Thông tin quét quanh mốc không hợp lệ' using errcode = '22023';
  end if;
  v_center := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  v_query := plainto_tsquery('simple', btrim(p_item));

  return query
  with nearby as (
    select p.report_id, extensions.st_distance(p.position, v_center) as distance
    from public.report_found_pins p
    where extensions.st_dwithin(p.position, v_center, p_radius)
  ), matching as (
    select r.*, n.distance,
      case when n.report_id is not null then 'nearby' else 'area' end as matched,
      ts_rank_cd(to_tsvector('simple', r.title || ' ' || r.description), v_query) as relevance
    from public.reports r
    left join nearby n on n.report_id = r.id
    where r.kind = 'FOUND' and r.status = 'open' and not r.hidden
      and public.can_read_report(r.id)
      and r.area ~* '(^|[,;])[[:space:]]*((tp[.]?|thành phố|thanh pho)[[:space:]]*)?(đà nẵng|da nang)[[:space:]]*$'
      and r.search_document @@ v_query
      and to_tsvector('simple', r.title || ' ' || r.description) @@ v_query
      and (p_from is null or r.occurred_at >= p_from)
      and (p_until is null or r.occurred_at < p_until)
      and (n.report_id is not null or (
        char_length(v_hint) >= 2 and v_hint not in ('đà nẵng', 'da nang', 'việt nam', 'vietnam')
        and strpos(lower(r.area), v_hint) > 0
        and not exists (select 1 from public.report_found_pins p where p.report_id = r.id)
      ))
  ), ranked as (
    select m.*, row_number() over (
      partition by m.matched order by m.distance nulls last, m.relevance desc, m.occurred_at desc, m.id
    ) as rank
    from matching m
  )
  select r.id, r.title, r.kind, r.category, r.area, r.description,
    r.status, r.owner_id, r.occurred_at, r.ai_status, r.hidden, r.matched
  from ranked r where r.rank <= 12
  order by case r.matched when 'nearby' then 1 else 2 end, r.rank;
end
$$;

revoke all on function public.journey_landmark_reports(
  text,double precision,double precision,integer,text,timestamptz,timestamptz
) from public, anon, authenticated;
grant execute on function public.journey_landmark_reports(
  text,double precision,double precision,integer,text,timestamptz,timestamptz
) to authenticated;
