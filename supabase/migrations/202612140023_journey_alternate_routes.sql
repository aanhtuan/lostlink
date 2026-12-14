-- Search a selected route and at most two independent alternatives. Never join
-- the geometries end to end: the synthetic connecting segments would match pins.
create function public.journey_search_line(p_path jsonb)
returns extensions.geography language plpgsql immutable set search_path = '' as $$
declare
  v_route extensions.geography;
begin
  if p_path is null or jsonb_typeof(p_path) <> 'array' then
    raise exception 'Tuyến đường không hợp lệ' using errcode = '22023';
  end if;
  if jsonb_array_length(p_path) not between 2 and 4000 then
    raise exception 'Tuyến đường không hợp lệ' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_path) node
    where case when jsonb_typeof(node -> 'lat') = 'number' and jsonb_typeof(node -> 'lng') = 'number'
      then not public.is_journey_point((node ->> 'lat')::double precision, (node ->> 'lng')::double precision)
      else true end
  ) then
    raise exception 'Tuyến phải nằm trong khu vực tìm kiếm tại Đà Nẵng' using errcode = '22023';
  end if;

  select extensions.st_setsrid(extensions.st_makeline(
    extensions.st_makepoint((node ->> 'lng')::double precision, (node ->> 'lat')::double precision) order by seq
  ), 4326)::extensions.geography into v_route
  from jsonb_array_elements(p_path) with ordinality as t(node, seq);
  if extensions.st_length(v_route) not between 10 and 100000 then
    raise exception 'Độ dài tuyến không hợp lệ' using errcode = '22023';
  end if;
  return v_route;
end
$$;

create function public.journey_route_matches(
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
     or p_radius is null or p_radius not in (150, 300)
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

-- Preserve single-route clients through the same search implementation.
create or replace function public.journey_route_reports(
  p_item text, p_path jsonb, p_radius integer default 150, p_areas text[] default '{}',
  p_day date default null, p_preferred_from timestamptz default null, p_preferred_until timestamptz default null
) returns table (
  id uuid, title text, kind text, category text, area text, description text,
  status text, owner_id uuid, occurred_at timestamptz, ai_status text, hidden boolean,
  match_type text
)
language sql stable security definer set search_path = '' as $$
  select * from public.journey_route_matches(
    p_item, p_path, p_radius, p_areas, p_day, p_preferred_from, p_preferred_until
  )
$$;

revoke all on function public.journey_search_line(jsonb),
  public.journey_route_matches(text,jsonb,integer,text[],date,timestamptz,timestamptz,jsonb)
  from public, anon, authenticated;
grant execute on function public.journey_route_matches(text,jsonb,integer,text[],date,timestamptz,timestamptz,jsonb)
  to authenticated;
