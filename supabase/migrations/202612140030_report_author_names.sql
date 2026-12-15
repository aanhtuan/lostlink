-- Fetch names for a page of cards while keeping each report's read permissions.
create function public.report_author_names(p_report_ids uuid[])
returns table(report_id uuid, display_name text)
language sql stable security invoker set search_path = ''
as $$
  select r.id, public.report_author_name(r.id)
    from public.reports r
    where cardinality(p_report_ids) between 1 and 50
      and r.id = any(p_report_ids)
$$;

revoke all on function public.report_author_names(uuid[]) from public, anon, authenticated;
grant execute on function public.report_author_names(uuid[]) to authenticated;
