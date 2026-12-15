-- Keep current defaults and privileges. Allow an explicit 2 km expansion.
create or replace function public.journey_route_matches(
  p_item text, p_path jsonb, p_radius integer default 150, p_areas text[] default '{}',
  p_day date default null, p_preferred_from timestamptz default null, p_preferred_until timestamptz default null,
  p_alternates jsonb default '[]'
) returns table (
  id uuid, title text, kind text, category text, area text, description text,
  status text, owner_id uuid, occurred_at timestamptz, ai_status text, hidden boolean,
  match_type text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_route extensions.geography;
  v_alternates extensions.geography[];
  v_query tsquery;
  v_day_start timestamptz := p_day::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_day_end timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';
begin
  perform public.require_active();
  if coalesce(char_length(btrim(p_item)), 0) not between 2 and 100
     or p_radius is null or p_radius not in (150, 300, 1000, 2000)
     or coalesce(cardinality(p_areas), 0) > 3
     or p_alternates is null or jsonb_typeof(p_alternates) <> 'array' then
    raise exception 'Thông tin tìm theo tuyến không hợp lệ' using errcode = '22023';
  end if;
  if jsonb_array_length(p_alternates) > 2 then
    raise exception 'Chỉ hỗ trợ tối đa hai tuyến phụ' using errcode = '22023';
  end if;
  v_route := public.journey_search_line(p_path);
  select array(select public.journey_search_line(path) from jsonb_array_elements(p_alternates) path)
  into v_alternates;
  v_query := plainto_tsquery('simple', btrim(p_item));

  return query
  with lines as (
    select v_route as line, true as selected
    union all
    select line, false from unnest(v_alternates) line
  ), nearby as (
    select p.report_id, bool_or(l.selected) as on_selected,
      coalesce(
        min(extensions.st_distance(p.position, l.line)) filter (where l.selected),
        min(extensions.st_distance(p.position, l.line))
      ) as distance
    from lines l
    join public.report_found_pins p on extensions.st_dwithin(p.position, l.line, p_radius)
    group by p.report_id
  ), matching as (
    select r.*, n.distance,
      case when n.on_selected then 'route' when n.report_id is not null then 'alternate' else 'area' end as matched,
      ts_rank_cd(to_tsvector('simple', r.title || ' ' || r.description), v_query) as relevance,
      case when p_preferred_from is null and p_preferred_until is null then false
           else (p_preferred_from is null or r.occurred_at >= p_preferred_from)
            and (p_preferred_until is null or r.occurred_at < p_preferred_until) end as preferred
    from public.reports r
    left join nearby n on n.report_id = r.id
    where r.kind = 'FOUND' and r.status = 'open' and not r.hidden
      and public.can_read_report(r.id)
      and r.area ~* '(^|[,;])[[:space:]]*((tp[.]?|thành phố|thanh pho)[[:space:]]*)?(đà nẵng|da nang)[[:space:]]*$'
      and r.search_document @@ v_query
      and to_tsvector('simple', r.title || ' ' || r.description) @@ v_query
      and (p_day is null or (r.occurred_at >= v_day_start and r.occurred_at < v_day_end))
      and (n.report_id is not null or (
        not exists (select 1 from public.report_found_pins p where p.report_id = r.id)
        and exists (
          select 1 from unnest(p_areas) a
          cross join lateral regexp_split_to_table(a, '[,;]') part
          where char_length(a) <= 100
            and char_length(btrim(part)) >= 2
            and lower(btrim(part)) not in ('đà nẵng', 'da nang', 'việt nam', 'vietnam')
            and strpos(lower(r.area), lower(btrim(part))) > 0
        )
      ))
  ), ranked as (
    select m.*, row_number() over (
      partition by m.matched order by m.relevance desc, m.preferred desc,
        m.distance nulls last, m.occurred_at desc, m.id
    ) as rank
    from matching m
  )
  select r.id, r.title, r.kind, r.category, r.area, r.description,
    r.status, r.owner_id, r.occurred_at, r.ai_status, r.hidden, r.matched
  from ranked r where r.rank <= 12
  order by case r.matched when 'route' then 1 when 'alternate' then 2 else 3 end, r.rank;
end
$$;

create or replace function public.journey_landmark_reports(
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
      or p_radius is null or p_radius not in (300, 500, 1000, 2000)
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
