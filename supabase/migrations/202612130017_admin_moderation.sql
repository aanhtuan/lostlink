-- A post complaint can be closed and its post hidden in one reviewed action.
create or replace function public.admin_action(p_action text,p_target uuid,p_note text) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); a abuse_reports; r reports;
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 if p_note is null or char_length(trim(p_note)) not between 5 and 2000 then
   raise exception 'Cần lý do quản trị từ 5 đến 2000 ký tự';
 end if;

 case p_action
 when 'hide','unhide' then
   update reports set hidden=(p_action='hide'),revision=revision+1,ai_status=case when p_action='hide' then 'disabled' else 'pending' end
   where id=p_target and hidden<>(p_action='hide');
   if not found then raise exception 'Tin không còn ở trạng thái đã xem. Vui lòng làm mới.'; end if;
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
     insert into audit_log(actor_id,action,target,note) values(u,'hide',r.id,trim(p_note));
   end if;
   update abuse_reports set resolved=true,decision_reason=trim(p_note),reviewed_by=u,resolved_at=now()
   where id=a.id;
 when 'suspend','resolve_reopen','resolve_reject' then
   raise exception 'Hãy mở hồ sơ, ghi căn cứ và quyết định qua quy trình xét duyệt';
 else raise exception 'Thao tác không hợp lệ';
 end case;
 insert into audit_log(actor_id,action,target,note) values(u,p_action,p_target,trim(p_note));
end $$;

-- Case reviewers need the timeline, while exact meeting details belong to the parties.
create or replace function public.case_record(p_case_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare a abuse_reports; c claims; owner uuid; party boolean;
begin
 a:=public.require_case_access(p_case_id);
 select * into c from claims where id=a.claim_id;
 select owner_id into owner from reports where id=c.report_id;
 party:=coalesce(auth.uid() in(c.claimant_id,owner),false);
 return jsonb_build_object(
 'case',to_jsonb(a),
 'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name)) from profiles p where p.id in(c.claimant_id,owner)),'[]'::jsonb),
 'statements',coalesce((select jsonb_agg(to_jsonb(s) order by s.updated_at) from case_statements s where s.case_id=a.id),'[]'::jsonb),
 'meetings',coalesce((select jsonb_agg(jsonb_build_object('scheduled_at',m.scheduled_at,'status',m.status)
   || case when party then jsonb_build_object('place',m.place) else '{}'::jsonb end
   order by m.created_at) from meetings m where m.claim_id=c.id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(jsonb_build_object('event',e.event,'actor_id',e.actor_id,'created_at',e.created_at) order by e.created_at) from handover_events e where e.claim_id=c.id),'[]'::jsonb),
 'sanction',(select to_jsonb(s) from account_sanctions s where s.case_id=a.id));
end $$;
