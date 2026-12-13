-- Supabase may grant new public functions directly to anon via default privileges.
revoke execute on function public.journey_found_reports(text, text, timestamptz, timestamptz)
  from anon;
