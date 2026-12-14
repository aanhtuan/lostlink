-- Pins are separate from the public report representation and never returned in search.
create extension if not exists postgis with schema extensions;
create table public.report_found_pins (
  report_id uuid primary key references public.reports(id) on delete cascade,
  position extensions.geography(Point, 4326) not null
);
alter table public.report_found_pins enable row level security;
revoke all on public.report_found_pins from public, anon, authenticated;
create index report_found_pins_position on public.report_found_pins using gist(position);

create function public.is_journey_point(p_lat double precision, p_lng double precision)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_lat between 15.80 and 16.25 and p_lng between 107.90 and 108.45, false)
$$;

create function public.clear_obsolete_found_pin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'FOUND' or old.area is distinct from new.area then
    delete from public.report_found_pins where report_id = new.id;
  end if;
  return new;
end
$$;
create trigger clear_obsolete_found_pin after update of kind, area on public.reports
  for each row execute function public.clear_obsolete_found_pin();

create function public.save_report_with_found_pin(
  p_id uuid, p_kind text, p_title text, p_description text, p_category text,
  p_area text, p_occurred_at timestamptz,
  p_lat double precision default null, p_lng double precision default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (p_lat is not null or p_lng is not null) and
     (p_kind <> 'FOUND' or not public.is_journey_point(p_lat, p_lng)
      or p_area !~* '(^|[,;])[[:space:]]*((tp[.]?|thành phố|thanh pho)[[:space:]]*)?(đà nẵng|da nang)[[:space:]]*$') then
    raise exception 'Ghim phải thuộc khu vực tìm kiếm tại Đà Nẵng' using errcode = '22023';
  end if;

  v_id := public.save_report(p_id, p_kind, p_title, p_description, p_category, p_area, p_occurred_at);
  if p_lat is null then
    delete from public.report_found_pins where report_id = v_id;
  else
    insert into public.report_found_pins(report_id, position)
    values (v_id, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography)
    on conflict (report_id) do update set position = excluded.position;
  end if;
  return v_id;
end
$$;

create function public.my_found_pin(p_report_id uuid)
returns table(lat double precision, lng double precision)
language sql stable security definer set search_path = '' as $$
  select extensions.st_y(p.position::extensions.geometry), extensions.st_x(p.position::extensions.geometry)
  from public.report_found_pins p join public.reports r on r.id = p.report_id
  where r.owner_id = auth.uid() and public.is_active() and r.kind = 'FOUND' and r.id = p_report_id
$$;

create function public.journey_route_reports(
  p_item text, p_path jsonb, p_radius integer default 150, p_areas text[] default '{}',
  p_day date default null, p_preferred_from timestamptz default null, p_preferred_until timestamptz default null
) returns table (
  id uuid, title text, kind text, category text, area text, description text,
  status text, owner_id uuid, occurred_at timestamptz, ai_status text, hidden boolean,
  match_type text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_route extensions.geography;
  v_query tsquery;
  v_day_start timestamptz := p_day::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_day_end timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';
begin
  perform public.require_active();
  if coalesce(char_length(btrim(p_item)), 0) not between 2 and 100
     or p_radius is null or p_radius not in (150, 300)
     or coalesce(cardinality(p_areas), 0) > 3
     or p_path is null or jsonb_typeof(p_path) <> 'array' then
    raise exception 'Thông tin tìm theo tuyến không hợp lệ' using errcode = '22023';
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
  v_query := plainto_tsquery('simple', btrim(p_item));

  return query
  with nearby as (
    select p.report_id, extensions.st_distance(p.position, v_route) as distance
    from public.report_found_pins p
    where extensions.st_dwithin(p.position, v_route, p_radius)
  ), matching as (
    select r.*, n.distance,
      case when n.report_id is not null then 'route' else 'area' end as matched,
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
  from ranked r where r.rank <= 12 order by r.matched desc, r.rank;
end
$$;

revoke all on function public.is_journey_point(double precision,double precision),
  public.clear_obsolete_found_pin(), public.my_found_pin(uuid),
  public.save_report_with_found_pin(uuid,text,text,text,text,text,timestamptz,double precision,double precision),
  public.journey_route_reports(text,jsonb,integer,text[],date,timestamptz,timestamptz)
  from public, anon, authenticated;
grant execute on function public.my_found_pin(uuid),
  public.save_report_with_found_pin(uuid,text,text,text,text,text,timestamptz,double precision,double precision),
  public.journey_route_reports(text,jsonb,integer,text[],date,timestamptz,timestamptz)
  to authenticated;
