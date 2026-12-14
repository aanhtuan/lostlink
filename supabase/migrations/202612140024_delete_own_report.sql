-- Retain only the storage keys needed to retry physical cleanup after the commit.
create table public.report_photo_deletions (
  id bigint generated always as identity primary key,
  object_path text not null unique
);
alter table public.report_photo_deletions enable row level security;
revoke all on public.report_photo_deletions from public, anon, authenticated, service_role;
grant select, delete on public.report_photo_deletions to service_role;

create function public.delete_own_report(p_report_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := public.require_active();
  v_report public.reports;
begin
  select * into v_report from public.reports where id = p_report_id for update;
  if v_report.owner_id is distinct from v_user then
    raise exception 'Bạn chỉ có thể xóa tin do mình đăng' using errcode = '42501';
  end if;
  if v_report.hidden or v_report.status not in ('open', 'archived') then
    raise exception 'Không thể xóa tin đã hoàn tất giao trả hoặc bị quản trị viên ẩn';
  end if;
  if exists (select 1 from public.claims where report_id = p_report_id or lost_report_id = p_report_id)
    or exists (select 1 from public.abuse_reports where report_id = p_report_id) then
    raise exception 'Không thể xóa vĩnh viễn vì tin có yêu cầu nhận, trả đồ hoặc hồ sơ kiểm duyệt';
  end if;

  insert into public.report_photo_deletions(object_path)
    select object_path from public.media where report_id = p_report_id
    on conflict (object_path) do nothing;
  delete from public.notifications where report_id = p_report_id and claim_id is null;
  delete from public.reports where id = p_report_id;
exception
  -- A concurrent reference must never orphan a case or leave the cleanup queued.
  when foreign_key_violation then
    raise exception 'Tin đang được liên kết với hồ sơ khác. Tải lại và kiểm tra trước khi xóa';
end;
$$;
revoke execute on function public.delete_own_report(uuid) from public, anon, authenticated;
grant execute on function public.delete_own_report(uuid) to authenticated;
