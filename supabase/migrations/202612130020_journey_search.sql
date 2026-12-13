-- Invoker rights: report RLS still applies. No embedding or worker is required.
create function public.journey_found_reports(
  p_item text, p_area text default null,
  p_from timestamptz default null, p_until timestamptz default null
) returns table (
  id uuid, title text, kind text, category text, area text, description text,
  status text, owner_id uuid, occurred_at timestamptz, ai_status text, hidden boolean
)
language sql stable security invoker set search_path = ''
as $$
  select r.id, r.title, r.kind::text, r.category::text, r.area, r.description,
         r.status::text, r.owner_id, r.occurred_at, r.ai_status::text, r.hidden
    from public.reports r
    where r.kind = 'FOUND' and r.status = 'open' and not r.hidden
      -- Use the explicit city at the end of the area. A street named Đà Nẵng
      -- or a duplicated ward name in another city must not qualify.
      and r.area ~* '(^|[,;])[[:space:]]*((tp[.]?|thành phố|thanh pho)[[:space:]]*)?(đà nẵng|da nang)[[:space:]]*$'
      and char_length(btrim(p_item)) between 2 and 100
      and r.search_document @@ plainto_tsquery('simple', btrim(p_item))
      and to_tsvector('simple', r.title || ' ' || r.description)
        @@ plainto_tsquery('simple', btrim(p_item))
      and (nullif(btrim(p_area), '') is null or
           (char_length(p_area) <= 100 and strpos(lower(r.area), lower(btrim(p_area))) > 0))
      and (p_from is null or r.occurred_at >= p_from)
      and (p_until is null or r.occurred_at < p_until)
    order by ts_rank_cd(to_tsvector('simple', r.title || ' ' || r.description),
                       plainto_tsquery('simple', btrim(p_item))) desc, r.occurred_at desc, r.id
    limit 8
$$;
revoke all on function public.journey_found_reports(text,text,timestamptz,timestamptz) from public;
grant execute on function public.journey_found_reports(text,text,timestamptz,timestamptz) to authenticated;
