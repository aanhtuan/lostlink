-- Expose only the two names required by this private conversation.
-- Keep general profile-table RLS unchanged.
create function public.claim_participants(p_claim_id uuid)
returns table(id uuid, display_name text)
language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_party(p_claim_id) then
   raise exception 'Chỉ hai người trong yêu cầu được xem tên tài khoản'
     using errcode='42501';
 end if;
 return query
   select p.id, p.display_name
   from public.profiles p
   join public.claims c on c.id=p_claim_id
   join public.reports r on r.id=c.report_id
   where p.id in (c.claimant_id,r.owner_id);
end $$;
revoke all on function public.claim_participants(uuid) from public,anon,authenticated;
grant execute on function public.claim_participants(uuid) to authenticated;
