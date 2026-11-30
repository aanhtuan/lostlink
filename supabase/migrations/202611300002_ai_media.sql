-- Server-only media registration serializes limits and report revisions.
create function public.register_media(p_user uuid,p_id uuid,p_report uuid,p_claim uuid,p_path text) returns uuid language plpgsql security definer set search_path=public as $$
declare c claims; r reports;
begin
 if not exists(select 1 from profiles p join auth.users u on u.id=p.id where p.id=p_user and not p.suspended and u.email_confirmed_at is not null) then raise exception 'Không có quyền' using errcode='42501'; end if;
 if (p_report is null)=(p_claim is null) then raise exception 'Chọn một tin hoặc yêu cầu'; end if;
 if p_report is not null then
 select * into r from reports where id=p_report for update;
 if r.owner_id is distinct from p_user or r.status<>'open' or r.hidden then raise exception 'Không thể sửa ảnh' using errcode='42501'; end if;
 if (select count(*) from media where report_id=p_report)>=3 then raise exception 'Tối đa ba ảnh'; end if;
 else
 c:=public.lock_claim(p_claim);
 if c.claimant_id is distinct from p_user or c.status<>'pending' then raise exception 'Không thể sửa bằng chứng' using errcode='42501'; end if;
 end if;
 insert into media(id,owner_id,report_id,claim_id,object_path) values(p_id,p_user,p_report,p_claim,p_path);
 if p_report is not null then update reports set revision=revision+1,ai_status='pending' where id=p_report; end if;
 return p_id;
end $$;
create function public.remove_media(p_user uuid,p_id uuid) returns text language plpgsql security definer set search_path=public as $$
declare m media; c claims; r reports;
begin
 if not exists(select 1 from profiles where id=p_user and not suspended) then raise exception 'Không có quyền' using errcode='42501'; end if;
 select * into m from media where id=p_id;
 if m.owner_id is distinct from p_user then raise exception 'Không có quyền' using errcode='42501'; end if;
 if m.report_id is not null then
 select * into r from reports where id=m.report_id for update;
 if r.status<>'open' or r.hidden then raise exception 'Không thể sửa tin này'; end if;
 else
 c:=public.lock_claim(m.claim_id);
 if c.status<>'pending' then raise exception 'Bằng chứng đã được khóa'; end if;
 end if;
 delete from media where id=p_id;
 if m.report_id is not null then update reports set revision=revision+1,ai_status='pending' where id=m.report_id; end if;
 return m.object_path;
end $$;

create function public.semantic_search(p_vector extensions.vector(768),p_kind text default null,p_category text default null,p_area text default null,p_model text default null)
returns table(id uuid,title text,kind text,category text,area text,occurred_at timestamptz,score double precision)
language plpgsql stable security definer set search_path=public,extensions as $$
begin
 perform public.require_active();
 return query select r.id,r.title,r.kind,r.category,r.area,r.occurred_at,
 ((1-(e.vector<=>p_vector))*0.85+case when p_category is not null and r.category=p_category then 0.10 else 0 end+case when p_area is not null and r.area ilike '%'||p_area||'%' then 0.05 else 0 end)::float8 as score
 from embeddings e join reports r on r.id=e.report_id join profiles p on p.id=r.owner_id
 where r.status='open' and not r.hidden and not p.suspended and e.revision=r.revision and (p_model is null or e.model_revision=p_model)
 and (p_kind is null or r.kind=p_kind) and (p_category is null or r.category=p_category) and (p_area is null or r.area ilike '%'||p_area||'%')
 order by score desc,r.id limit 5;
end $$;
create function public.get_suggestions(p_report_id uuid) returns table(id uuid,title text,kind text,category text,area text,score double precision)
language plpgsql stable security definer set search_path=public,extensions as $$
begin
 perform public.require_active();
 if not public.can_read_report(p_report_id) then raise exception 'Không có quyền' using errcode='42501'; end if;
 return query select r.id,r.title,r.kind,r.category,r.area,
 ((1-(e.vector<=>s.vector))*0.75+case when r.category=src.category then 0.12 else 0 end+case when r.area=src.area then 0.08 else 0 end+0.05*exp(-abs(extract(epoch from r.occurred_at-src.occurred_at))/604800))::float8 as score
 from reports src join embeddings s on s.report_id=src.id and s.revision=src.revision
 join reports r on r.kind<>src.kind and r.id<>src.id join embeddings e on e.report_id=r.id and e.revision=r.revision and e.model_revision=s.model_revision
 join profiles p on p.id=r.owner_id
 where src.id=p_report_id and src.status='open' and not src.hidden and r.status='open' and not r.hidden and not p.suspended
 order by score desc,r.id limit 5;
end $$;

-- Dedicated worker role can only access a whitelisted report projection via RPC.
do $$ begin if not exists(select 1 from pg_roles where rolname='lostlink_worker') then create role lostlink_worker nologin; end if; end $$;
grant usage on schema public,extensions to lostlink_worker;
create function public.lease_ai_job() returns jsonb language plpgsql security definer set search_path=public as $$
declare j ai_jobs; r reports;
begin
 -- A crashed fifth attempt must reach a terminal state rather than stay running forever.
 update ai_jobs set status='failed',last_error='lease expired after final attempt' where status='running' and lease_until<now() and attempts>=5;
 select * into j from ai_jobs where attempts<5 and available_at<=now() and (status='queued' or (status='running' and lease_until<now())) order by id for update skip locked limit 1;
 if j.id is null then return null; end if;
 select * into r from reports where id=j.report_id;
 if r.revision<>j.revision or r.status<>'open' or r.hidden then update ai_jobs set status='done' where id=j.id; return jsonb_build_object('stale',true); end if;
 update ai_jobs set status='running',attempts=attempts+1,lease_until=now()+interval '15 minutes',lease_token=gen_random_uuid() where id=j.id returning * into j;
 return jsonb_build_object('id',j.id,'lease_token',j.lease_token,'report_id',r.id,'revision',r.revision,'title',r.title,'description',r.description,'photos',coalesce((select jsonb_agg(object_path order by created_at) from media where report_id=r.id),'[]'::jsonb));
end $$;
create function public.finish_ai_job(p_job bigint,p_lease uuid,p_vector extensions.vector(768),p_image extensions.vector(768),p_text extensions.vector(768),p_model text) returns boolean language plpgsql security definer set search_path=public as $$
declare j ai_jobs; r reports;
begin
 -- Same lock order as report edits: report first, then job.
 select * into r from reports where id=(select report_id from ai_jobs where id=p_job) for update;
 select * into j from ai_jobs where id=p_job for update;
 if j.status<>'running' or j.lease_token is distinct from p_lease or j.lease_until<now() then return false; end if;
 if r.revision<>j.revision or r.status<>'open' or r.hidden then update ai_jobs set status='done' where id=j.id; return false; end if;
 insert into embeddings(report_id,revision,model_revision,vector,image_vector,text_vector) values(r.id,r.revision,p_model,p_vector,p_image,p_text) on conflict(report_id) do update set revision=excluded.revision,model_revision=excluded.model_revision,vector=excluded.vector,image_vector=excluded.image_vector,text_vector=excluded.text_vector,updated_at=now();
 update reports set ai_status='ready' where id=r.id;
 update ai_jobs set status='done',lease_until=null where id=j.id;
 -- Versioned cache. Live suggestions also validate both revisions and current visibility.
 delete from matches where source_id=r.id or candidate_id=r.id;
 insert into matches(source_id,candidate_id,source_revision,candidate_revision,score)
 select r.id,c.id,r.revision,c.revision,1-(e.vector<=>p_vector) from reports c join embeddings e on e.report_id=c.id and e.revision=c.revision where c.kind<>r.kind and c.status='open' and not c.hidden and e.model_revision=p_model order by e.vector<=>p_vector limit 5;
 return true;
end $$;
create function public.fail_ai_job(p_job bigint,p_lease uuid) returns void language plpgsql security definer set search_path=public as $$
declare j ai_jobs;
begin
 select * into j from ai_jobs where id=p_job for update;
 if j.status<>'running' or j.lease_token is distinct from p_lease then return; end if;
 update ai_jobs set status=case when attempts>=5 then 'failed' else 'queued' end,available_at=now()+make_interval(secs=>least(900,power(2,attempts)::int*15)),lease_until=null,last_error='inference or storage unavailable' where id=j.id;
 if j.attempts>=5 then update reports set ai_status='failed' where id=j.report_id and revision=j.revision; end if;
end $$;
revoke execute on function public.register_media(uuid,uuid,uuid,uuid,text),public.remove_media(uuid,uuid),public.lease_ai_job(),public.finish_ai_job(bigint,uuid,extensions.vector,extensions.vector,extensions.vector,text),public.fail_ai_job(bigint,uuid) from public,anon,authenticated;
revoke execute on function public.semantic_search(extensions.vector,text,text,text,text),public.get_suggestions(uuid) from public,anon;
grant execute on function public.semantic_search(extensions.vector,text,text,text,text),public.get_suggestions(uuid) to authenticated;
grant execute on function public.register_media(uuid,uuid,uuid,uuid,text),public.remove_media(uuid,uuid) to service_role;
grant execute on function public.lease_ai_job(),public.finish_ai_job(bigint,uuid,extensions.vector,extensions.vector,extensions.vector,text),public.fail_ai_job(bigint,uuid) to lostlink_worker,service_role;
