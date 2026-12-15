-- Post visibility decisions send a private notification to the post owner.
alter table public.notifications add column body text;

create function public.admin_action(
 p_action text,p_target uuid,p_note text,p_owner_message text
) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); a abuse_reports; r reports; changed_visibility boolean:=false;
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 if p_note is null or char_length(trim(p_note)) not between 5 and 2000 then
   raise exception 'Cần lý do quản trị từ 5 đến 2000 ký tự';
 end if;

 if p_action in ('hide','resolve_abuse_hide')
    and (p_owner_message is null or char_length(trim(p_owner_message)) not between 5 and 500) then
   raise exception 'Cần nhập lý do gửi chủ tin từ 5 đến 500 ký tự';
 end if;

 case p_action
 when 'hide','unhide' then
   update reports set hidden=(p_action='hide'),revision=revision+1,ai_status=case when p_action='hide' then 'disabled' else 'pending' end
   where id=p_target and hidden<>(p_action='hide') returning * into r;
   if not found then raise exception 'Tin không còn ở trạng thái đã xem. Vui lòng làm mới.'; end if;
   changed_visibility:=true;
 when 'restore' then
   update profiles set suspended=false where id=p_target and suspended;
   if not found then raise exception 'Tài khoản không còn bị khóa theo cơ chế cũ.'; end if;
 when 'resolve_abuse','resolve_abuse_hide' then
   select * into a from abuse_reports where id=p_target and claim_id is null for update;
   if a.id is null or a.resolved then raise exception 'Không có báo cáo tin đăng đang chờ xử lý'; end if;
   select * into r from reports where id=a.report_id for update;
   if u in(a.creator_id,r.owner_id) then
     raise exception 'Quản trị viên liên quan không được tự xử lý báo cáo' using errcode='42501';
   end if;
   if p_action='resolve_abuse_hide' and not r.hidden then
     update reports set hidden=true,revision=revision+1,ai_status='disabled' where id=r.id;
     changed_visibility:=true;
     insert into audit_log(actor_id,action,target,note) values(u,'hide',r.id,trim(p_note));
   end if;
   -- The reporter can read their complaint row. Keep the internal note in audit_log.
   update abuse_reports set resolved=true,reviewed_by=u,resolved_at=now()
   where id=a.id;
 when 'suspend','resolve_reopen','resolve_reject' then
   raise exception 'Hãy mở hồ sơ, ghi căn cứ và quyết định qua quy trình xét duyệt';
 else raise exception 'Thao tác không hợp lệ';
 end case;
 insert into audit_log(actor_id,action,target,note) values(u,p_action,p_target,trim(p_note));
 if changed_visibility then
   insert into notifications(recipient,title,report_id,body)
   values (
     r.owner_id,
     case when p_action='unhide' then format('Tin “%s” đã được bỏ ẩn',r.title)
          else format('Tin “%s” đã bị ẩn',r.title) end,
     r.id,
     case when p_action<>'unhide' then trim(p_owner_message) end
   );
 end if;
end $$;

-- Keep older clients working without sharing their internal audit note.
create or replace function public.admin_action(p_action text,p_target uuid,p_note text)
returns void language sql security invoker set search_path=public as $$
 select public.admin_action(
   p_action,p_target,p_note,'Quản trị viên đã ẩn tin sau khi xem xét nội dung.'::text
 );
$$;

revoke all on function public.admin_action(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_action(text,uuid,text,text) to authenticated,service_role;
