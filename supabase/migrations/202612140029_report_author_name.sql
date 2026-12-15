-- Show only a chosen display name to people who can already read the report.
create function public.report_author_name(p_report_id uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when jsonb_typeof(u.raw_user_meta_data -> 'display_name') = 'string'
      and btrim(p.display_name) = btrim(left(u.raw_user_meta_data ->> 'display_name', 80))
      and btrim(p.display_name) <> ''
      and p.display_name !~* '(@|https?://|www[.]|[0-9]([[:space:]().-]*[0-9]){7,})'
    then btrim(p.display_name)
  end
    from public.reports r
    join public.profiles p on p.id = r.owner_id
    join auth.users u on u.id = p.id
    where r.id = p_report_id and public.can_read_report(r.id)
$$;

revoke all on function public.report_author_name(uuid) from public, anon, authenticated;
grant execute on function public.report_author_name(uuid) to authenticated;
