-- The account directory needs role membership; regular users still see only themselves.
alter policy admin_read on public.admins to authenticated
using (public.is_active() and (user_id = auth.uid() or public.is_admin()));
