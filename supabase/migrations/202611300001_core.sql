create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(char_length(display_name) between 1 and 80),
 suspended boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.admins (user_id uuid primary key references public.profiles(id));
create function public.bootstrap_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into profiles(id,display_name) values(new.id,left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''),split_part(new.email,'@',1),'Người dùng'),80));
 return new;
end $$;
create trigger new_profile after insert on auth.users for each row execute function public.bootstrap_profile();
create function public.is_active() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and not p.suspended and u.email_confirmed_at is not null)
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
 select public.is_active() and exists(select 1 from admins where user_id=auth.uid())
$$;
create function public.require_active() returns uuid language plpgsql stable security definer set search_path=public as $$
begin
 if not public.is_active() then raise exception 'Tài khoản chưa xác thực hoặc bị tạm khóa' using errcode='42501'; end if;
 return auth.uid();
end $$;

create table public.reports (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references profiles,
 kind text not null check(kind in ('LOST','FOUND')),
 title text not null check(char_length(title) between 3 and 120),
 description text not null check(char_length(description) between 10 and 3000),
 category text not null check(category in ('electronics','documents','keys','bags','pets','other')),
 area text not null check(char_length(area) between 2 and 120),
 occurred_at timestamptz not null check(occurred_at<=now()+interval '1 day'),
 status text not null default 'open' check(status in ('open','archived','returned')),
 hidden boolean not null default false, revision integer not null default 1,
 ai_status text not null default 'pending' check(ai_status in ('pending','ready','failed','disabled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 search_document tsvector generated always as (to_tsvector('simple',title||' '||description||' '||area)) stored
);
create index report_search on reports using gin(search_document);
create index report_filters on reports(status,kind,category,area);
create table public.claims (
 id uuid primary key default gen_random_uuid(), report_id uuid not null references reports,
 claimant_id uuid not null references profiles, lost_report_id uuid references reports,
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn','disputed','completed')),
 request_id uuid not null, created_at timestamptz not null default now(), unique(claimant_id,request_id)
);
create unique index one_active_claim on claims(report_id) where status in ('approved','disputed');
create unique index one_pending_claim_per_user on claims(report_id,claimant_id) where status in ('pending','approved','disputed');
create table public.claim_evidence (
 claim_id uuid primary key references claims on delete cascade,
 evidence text not null check(char_length(evidence) between 10 and 3000)
);
create table public.media (
 id uuid primary key default gen_random_uuid(), report_id uuid references reports on delete cascade,
 claim_id uuid references claims on delete cascade, owner_id uuid not null references profiles,
 object_path text not null unique, created_at timestamptz not null default now(),
 check((report_id is not null)::int+(claim_id is not null)::int=1)
);
create unique index one_evidence_photo on media(claim_id) where claim_id is not null;
create table public.messages (
 id uuid primary key default gen_random_uuid(), claim_id uuid not null references claims,
 sender_id uuid not null references profiles, body text not null check(char_length(body) between 1 and 2000),
 request_id uuid not null, created_at timestamptz not null default now(), unique(sender_id,request_id)
);
create table public.meetings (
 id uuid primary key default gen_random_uuid(), claim_id uuid not null references claims,
 proposer_id uuid not null references profiles, place text not null check(char_length(place) between 3 and 200),
 scheduled_at timestamptz not null, status text not null default 'proposed' check(status in ('proposed','accepted','cancelled')),
 created_at timestamptz not null default now()
);
create unique index one_current_meeting on meetings(claim_id) where status in ('proposed','accepted');
create table public.return_confirmations (
 claim_id uuid not null references claims, user_id uuid not null references profiles,
 meeting_id uuid not null references meetings, created_at timestamptz not null default now(), primary key(claim_id,user_id)
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(), recipient uuid not null references profiles,
 title text not null, claim_id uuid references claims, report_id uuid references reports,
 is_read boolean not null default false, created_at timestamptz not null default now()
);
create table public.abuse_reports (
 id uuid primary key default gen_random_uuid(), creator_id uuid not null references profiles,
 report_id uuid not null references reports, claim_id uuid references claims,
 reason text not null check(char_length(reason) between 10 and 2000),
 resolved boolean not null default false, created_at timestamptz not null default now()
);
create table public.audit_log (
 id bigint generated always as identity primary key, actor_id uuid not null references profiles,
 action text not null, target uuid not null, note text not null, created_at timestamptz not null default now()
);
create table public.ai_jobs (
 id bigint generated always as identity primary key, report_id uuid not null references reports on delete cascade,
 revision integer not null, status text not null default 'queued' check(status in ('queued','running','done','failed')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 available_at timestamptz not null default now(), lease_until timestamptz, lease_token uuid,
 last_error text, unique(report_id,revision)
);
create table public.embeddings (
 report_id uuid primary key references reports on delete cascade, revision integer not null,
 model_revision text not null, vector extensions.vector(768) not null,
 image_vector extensions.vector(768), text_vector extensions.vector(768), updated_at timestamptz not null default now()
);
create table public.matches (
 source_id uuid not null references reports on delete cascade,
 candidate_id uuid not null references reports on delete cascade,
 source_revision integer not null, candidate_revision integer not null,
 score double precision not null, primary key(source_id,candidate_id), check(source_id<>candidate_id)
);

create function public.is_party(p_claim_id uuid) returns boolean language sql stable security definer set search_path=public as $$
 select public.is_active() and exists(select 1 from claims c join reports r on r.id=c.report_id where c.id=p_claim_id and auth.uid() in (c.claimant_id,r.owner_id))
$$;
create function public.can_read_report(p_report_id uuid) returns boolean language sql stable security definer set search_path=public as $$
 select public.is_active() and exists(select 1 from reports r where r.id=p_report_id and (not r.hidden or r.owner_id=auth.uid() or public.is_admin()))
$$;
create function public.can_chat(p_claim_id uuid) returns boolean language sql stable security definer set search_path=public as $$
 select public.is_party(p_claim_id) and exists(select 1 from claims c join reports r on r.id=c.report_id join profiles p on p.id=c.claimant_id join profiles o on o.id=r.owner_id where c.id=p_claim_id and c.status='approved' and not r.hidden and r.status='open' and not p.suspended and not o.suspended)
$$;
create function public.notify(p_recipient uuid,p_title text,p_claim uuid default null,p_report uuid default null) returns void language sql security definer set search_path=public as $$
 insert into notifications(recipient,title,claim_id,report_id) values(p_recipient,p_title,p_claim,p_report)
$$;
create function public.report_changed() returns trigger language plpgsql security definer set search_path=public as $$
begin
 delete from embeddings where report_id=new.id;
 delete from matches where source_id=new.id or candidate_id=new.id;
 if new.status='open' and not new.hidden then
 insert into ai_jobs(report_id,revision) values(new.id,new.revision) on conflict do nothing;
 end if;
 return new;
end $$;
create trigger report_ai after insert or update of revision,status,hidden on reports for each row execute function public.report_changed();

-- All writes below are explicitly validated transactional RPCs. Client table writes denied.
create function public.save_report(p_id uuid,p_kind text,p_title text,p_description text,p_category text,p_area text,p_occurred_at timestamptz) returns uuid language plpgsql security definer set search_path=public as $$
declare v_user uuid:=public.require_active(); v_row reports;
begin
 select * into v_row from reports where id=p_id for update;
 if found then
 if v_row.owner_id<>v_user or v_row.status<>'open' or v_row.hidden then raise exception 'Không thể sửa tin này' using errcode='42501'; end if;
 if v_row.kind<>p_kind and exists(select 1 from claims where report_id=p_id or lost_report_id=p_id) then raise exception 'Không thể đổi loại tin đã có yêu cầu'; end if;
 update reports set kind=p_kind,title=trim(p_title),description=trim(p_description),category=p_category,area=trim(p_area),occurred_at=p_occurred_at,revision=revision+1,ai_status='pending',updated_at=now() where id=p_id;
 else
 insert into reports(id,owner_id,kind,title,description,category,area,occurred_at) values(coalesce(p_id,gen_random_uuid()),v_user,p_kind,trim(p_title),trim(p_description),p_category,trim(p_area),p_occurred_at) returning id into p_id;
 end if;
 return p_id;
end $$;
create function public.archive_report(p_report_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare r reports; u uuid:=public.require_active();
begin
 select * into r from reports where id=p_report_id for update;
 if r.id is null or r.owner_id<>u then raise exception 'Không có quyền' using errcode='42501'; end if;
 if exists(select 1 from claims where (report_id=r.id or lost_report_id=r.id) and status in ('approved','disputed')) then raise exception 'Hãy hủy hoặc giải quyết yêu cầu đang hoạt động trước'; end if;
 if r.status='returned' then raise exception 'Tin đã hoàn tất'; end if;
 update reports set status='archived',revision=revision+1,ai_status='disabled' where id=r.id;
 update claims set status='rejected' where (report_id=r.id or lost_report_id=r.id) and status='pending';
end $$;
create function public.submit_claim(p_report_id uuid,p_evidence text,p_lost_report_id uuid,p_request_id uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); r reports; c claims; v_id uuid;
begin
 select * into c from claims where claimant_id=u and request_id=p_request_id;
 if found then
 if c.report_id<>p_report_id then raise exception 'Khóa gửi lặp thuộc yêu cầu khác'; end if;
 return c.id; end if;
 select * into r from reports where id=p_report_id for update;
 if r.id is null or r.kind<>'FOUND' or r.owner_id=u or r.status<>'open' or r.hidden then raise exception 'Không thể yêu cầu tin này'; end if;
 if p_lost_report_id is not null and not exists(select 1 from reports where id=p_lost_report_id and owner_id=u and kind='LOST' and status='open' and not hidden) then raise exception 'Tin mất không hợp lệ'; end if;
 insert into claims(report_id,claimant_id,lost_report_id,request_id) values(r.id,u,p_lost_report_id,p_request_id) returning id into v_id;
 insert into claim_evidence values(v_id,trim(p_evidence));
 perform public.notify(r.owner_id,'Có yêu cầu nhận đồ mới',v_id,r.id);
 return v_id;
end $$;
create function public.lock_claim(p_claim_id uuid) returns public.claims language plpgsql security definer set search_path=public as $$
declare c claims;
begin
 perform 1 from reports where id=(select report_id from claims where id=p_claim_id) for update;
 select * into c from claims where id=p_claim_id for update;
 if c.id is null then raise exception 'Không tìm thấy yêu cầu'; end if;
 return c;
end $$;
create function public.decide_claim(p_claim_id uuid,p_approve boolean) returns void language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; r reports;
begin
 c:=public.lock_claim(p_claim_id); select * into r from reports where id=c.report_id;
 if r.owner_id<>u then raise exception 'Không có quyền' using errcode='42501'; end if;
 if c.status=(case when p_approve then 'approved' else 'rejected' end) then return; end if;
 if c.status<>'pending' or r.status<>'open' or r.hidden then raise exception 'Yêu cầu không còn chờ duyệt'; end if;
 if p_approve and exists(select 1 from claims where report_id=r.id and status in ('approved','disputed')) then raise exception 'Tin đã có yêu cầu được chấp thuận'; end if;
 if exists(select 1 from profiles where id=c.claimant_id and suspended) then raise exception 'Tài khoản đã tạm khóa'; end if;
 update claims set status=case when p_approve then 'approved' else 'rejected' end where id=c.id;
 perform public.notify(c.claimant_id,case when p_approve then 'Yêu cầu đã được chấp thuận' else 'Yêu cầu chưa được chấp thuận' end,c.id,r.id);
end $$;
create function public.send_message(p_claim_id uuid,p_body text,p_request_id uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); c claims; v_id uuid; other uuid;
begin
 c:=public.lock_claim(p_claim_id);
 if not public.can_chat(c.id) then raise exception 'Chat chỉ dành cho yêu cầu được chấp thuận' using errcode='42501'; end if;
 select id into v_id from messages where sender_id=u and request_id=p_request_id and claim_id=c.id;
 if found then return v_id; end if;
 insert into messages(claim_id,sender_id,body,request_id) values(c.id,u,trim(p_body),p_request_id) returning id into v_id;
 select case when u=c.claimant_id then owner_id else c.claimant_id end into other from reports where id=c.report_id;
 perform public.notify(other,'Bạn có tin nhắn mới',c.id,c.report_id);
 return v_id;
end $$;
create function public.propose_meeting(p_claim_id uuid,p_place text,p_scheduled_at timestamptz) returns uuid language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active(); v_id uuid; other uuid;
begin
 c:=public.lock_claim(p_claim_id);
 if not public.can_chat(c.id) then raise exception 'Không thể hẹn gặp' using errcode='42501'; end if;
 if p_scheduled_at<=now() then raise exception 'Lịch hẹn phải ở tương lai'; end if;
 update meetings set status='cancelled' where claim_id=c.id and status<>'cancelled';
 delete from return_confirmations where claim_id=c.id;
 insert into meetings(claim_id,proposer_id,place,scheduled_at) values(c.id,u,trim(p_place),p_scheduled_at) returning id into v_id;
 select case when u=c.claimant_id then owner_id else c.claimant_id end into other from reports where id=c.report_id;
 perform public.notify(other,'Có đề xuất lịch hẹn mới',c.id,c.report_id);
 return v_id;
end $$;
create function public.answer_meeting(p_meeting_id uuid,p_accept boolean) returns void language plpgsql security definer set search_path=public as $$
declare c claims; m meetings; u uuid:=public.require_active();
begin
 c:=public.lock_claim((select claim_id from meetings where id=p_meeting_id));
 if not public.can_chat(c.id) then raise exception 'Không có quyền' using errcode='42501'; end if;
 select * into m from meetings where id=p_meeting_id;
 if m.status='cancelled' then raise exception 'Lịch đã hủy'; end if;
 if p_accept and m.proposer_id=u then raise exception 'Chờ bên còn lại đồng ý'; end if;
 update meetings set status=case when p_accept then 'accepted' else 'cancelled' end where id=m.id;
 if not p_accept then delete from return_confirmations where claim_id=c.id; end if;
 perform public.notify(case when u=c.claimant_id then (select owner_id from reports where id=c.report_id) else c.claimant_id end,'Lịch hẹn đã cập nhật',c.id,c.report_id);
end $$;
create function public.confirm_return(p_claim_id uuid) returns boolean language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active(); m meetings;
begin
 c:=public.lock_claim(p_claim_id);
 if not public.is_party(c.id) then raise exception 'Không có quyền' using errcode='42501'; end if;
 if c.status='completed' then return true; end if;
 if not public.can_chat(c.id) then raise exception 'Yêu cầu đang bị tạm dừng hoặc chưa duyệt'; end if;
 select * into m from meetings where claim_id=c.id and status='accepted';
 if m.id is null then raise exception 'Hai bên phải đồng ý lịch hẹn trước'; end if;
 insert into return_confirmations(claim_id,user_id,meeting_id) values(c.id,u,m.id) on conflict do nothing;
 if (select count(*) from return_confirmations where claim_id=c.id and meeting_id=m.id)=2 then
 update claims set status='completed' where id=c.id;
 update reports set status='returned',revision=revision+1,ai_status='disabled' where id in (c.report_id,c.lost_report_id);
 update claims set status='rejected' where report_id=c.report_id and id<>c.id and status='pending';
 perform public.notify(c.claimant_id,'Đã hoàn tất giao trả',c.id,c.report_id);
 perform public.notify((select owner_id from reports where id=c.report_id),'Đã hoàn tất giao trả',c.id,c.report_id);
 return true;
 end if;
 perform public.notify(case when u=c.claimant_id then (select owner_id from reports where id=c.report_id) else c.claimant_id end,'Bên kia đã xác nhận giao trả; chờ xác nhận của bạn',c.id,c.report_id);
 return false;
end $$;
create function public.dispute_claim(p_claim_id uuid,p_reason text) returns void language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active();
begin
 c:=public.lock_claim(p_claim_id);
 if not public.is_party(c.id) or c.status not in ('approved','disputed') then raise exception 'Không thể mở tranh chấp' using errcode='42501'; end if;
 update claims set status='disputed' where id=c.id;
 insert into abuse_reports(creator_id,report_id,claim_id,reason) values(u,c.report_id,c.id,trim(p_reason));
 delete from return_confirmations where claim_id=c.id;
 perform public.notify(case when u=c.claimant_id then (select owner_id from reports where id=c.report_id) else c.claimant_id end,'Yêu cầu đang có tranh chấp',c.id,c.report_id);
end $$;
create function public.withdraw_claim(p_claim_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare c claims; u uuid:=public.require_active();
begin
 c:=public.lock_claim(p_claim_id);
 if c.claimant_id<>u or c.status not in ('pending','approved') then raise exception 'Không thể rút yêu cầu' using errcode='42501'; end if;
 update claims set status='withdrawn' where id=c.id;
 update meetings set status='cancelled' where claim_id=c.id;
 delete from return_confirmations where claim_id=c.id;
 perform public.notify((select owner_id from reports where id=c.report_id),'Yêu cầu đã được rút',c.id,c.report_id);
end $$;
create function public.report_abuse(p_report_id uuid,p_reason text) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=public.require_active(); v_id uuid;
begin
 if not public.can_read_report(p_report_id) then raise exception 'Không có quyền' using errcode='42501'; end if;
 insert into abuse_reports(creator_id,report_id,reason) values(u,p_report_id,trim(p_reason)) returning id into v_id;
 return v_id;
end $$;
create function public.admin_action(p_action text,p_target uuid,p_note text) returns void language plpgsql security definer set search_path=public as $$
declare c claims;
begin
 if not public.is_admin() then raise exception 'Chỉ quản trị viên' using errcode='42501'; end if;
 if char_length(trim(p_note))<5 then raise exception 'Cần lý do quản trị'; end if;
 case p_action
 when 'hide','unhide' then update reports set hidden=(p_action='hide'),revision=revision+1,ai_status=case when p_action='hide' then 'disabled' else 'pending' end where id=p_target;
 when 'suspend','restore' then
 if p_target=auth.uid() then raise exception 'Không tự khóa tài khoản quản trị'; end if;
 update profiles set suspended=(p_action='suspend') where id=p_target;
 when 'resolve_reopen','resolve_reject' then
 c:=public.lock_claim(p_target);
 if c.status<>'disputed' then raise exception 'Không có tranh chấp đang mở'; end if;
 update claims set status=case when p_action='resolve_reopen' then 'approved' else 'rejected' end where id=c.id;
 update meetings set status='cancelled' where claim_id=c.id;
 delete from return_confirmations where claim_id=c.id;
 update abuse_reports set resolved=true where claim_id=c.id;
 perform public.notify(c.claimant_id,'Tranh chấp đã được xử lý; hãy kiểm tra yêu cầu',c.id,c.report_id);
 perform public.notify((select owner_id from reports where id=c.report_id),'Tranh chấp đã được xử lý; hãy kiểm tra yêu cầu',c.id,c.report_id);
 when 'resolve_abuse' then update abuse_reports set resolved=true where id=p_target;
 else raise exception 'Thao tác không hợp lệ'; end case;
 if not found and p_action not in ('resolve_reopen','resolve_reject') then raise exception 'Không tìm thấy đối tượng'; end if;
 insert into audit_log(actor_id,action,target,note) values(auth.uid(),p_action,p_target,trim(p_note));
end $$;
create function public.mark_notification(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 perform public.require_active(); update notifications set is_read=true where id=p_id and recipient=auth.uid();
end $$;

-- RLS: evidence is isolated even from general admin reads.
alter table profiles enable row level security;
alter table admins enable row level security;
alter table reports enable row level security;
alter table claims enable row level security;
alter table claim_evidence enable row level security;
alter table media enable row level security;
alter table messages enable row level security;
alter table meetings enable row level security;
alter table return_confirmations enable row level security;
alter table notifications enable row level security;
alter table abuse_reports enable row level security;
alter table audit_log enable row level security;
alter table ai_jobs enable row level security;
alter table embeddings enable row level security;
alter table matches enable row level security;
create policy profile_read on profiles for select to authenticated using(public.is_active() and (id=auth.uid() or public.is_admin()));
create policy admin_read on admins for select to authenticated using(user_id=auth.uid() and public.is_active());
create policy report_read on reports for select to authenticated using(public.can_read_report(id));
create policy claim_read on claims for select to authenticated using(public.is_party(id) or public.is_admin());
create policy evidence_read on claim_evidence for select to authenticated using(public.is_party(claim_id));
create policy media_read on media for select to authenticated using((report_id is not null and public.can_read_report(report_id)) or (claim_id is not null and public.is_party(claim_id)));
create policy message_read on messages for select to authenticated using(public.is_party(claim_id) and exists(select 1 from claims c where c.id=claim_id and c.status in ('approved','disputed','completed','withdrawn','rejected')));
create policy meeting_read on meetings for select to authenticated using(public.is_party(claim_id));
create policy confirmation_read on return_confirmations for select to authenticated using(public.is_party(claim_id));
create policy notification_read on notifications for select to authenticated using(recipient=auth.uid() and public.is_active());
create policy abuse_read on abuse_reports for select to authenticated using(public.is_active() and (creator_id=auth.uid() or public.is_admin()));
create policy audit_read on audit_log for select to authenticated using(public.is_admin());
revoke all on all tables in schema public from anon,authenticated;
grant select on profiles,admins,reports,claims,claim_evidence,media,messages,meetings,return_confirmations,notifications,abuse_reports,audit_log to authenticated;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.is_active(),public.is_admin(),public.is_party(uuid),public.can_read_report(uuid),public.can_chat(uuid) to authenticated;
grant execute on function public.save_report(uuid,text,text,text,text,text,timestamptz),public.archive_report(uuid),public.submit_claim(uuid,text,uuid,uuid),public.decide_claim(uuid,boolean),public.send_message(uuid,text,uuid),public.propose_meeting(uuid,text,timestamptz),public.answer_meeting(uuid,boolean),public.confirm_return(uuid),public.dispute_claim(uuid,text),public.withdraw_claim(uuid),public.report_abuse(uuid,text),public.admin_action(text,uuid,text),public.mark_notification(uuid) to authenticated;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('report-photos','report-photos',false,8388608,array['image/jpeg']),('claim-evidence','claim-evidence',false,8388608,array['image/jpeg']);
-- No storage.objects client policy: all media is normalized and authorized by the API.
alter publication supabase_realtime add table public.messages,public.notifications,public.claims,public.meetings;
