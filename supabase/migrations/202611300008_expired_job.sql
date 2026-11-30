-- Queue exposes report media IDs only, never evidence or storage paths.
create or replace function public.lease_ai_job() returns jsonb language plpgsql security definer set search_path=public as $$
declare j ai_jobs; r reports;
begin
 -- Mark the current report failed when the final worker lease expires.
 for r in select p.* from reports p where p.status='open' and not p.hidden and exists(select 1 from ai_jobs q where q.report_id=p.id and q.revision=p.revision and q.status='running' and q.lease_until<now() and q.attempts>=5) for update of p loop
 update ai_jobs set status='failed',last_error='lease expired after final attempt' where report_id=r.id and revision=r.revision and status='running' and lease_until<now() and attempts>=5;
 if found then update reports set ai_status='failed' where id=r.id; end if;
 end loop;
 -- A crashed fifth attempt must reach a terminal state rather than stay running forever.
 update ai_jobs set status='failed',last_error='lease expired after final attempt' where status='running' and lease_until<now() and attempts>=5;
 select * into j from ai_jobs where attempts<5 and available_at<=now() and (status='queued' or (status='running' and lease_until<now())) order by id for update skip locked limit 1;
 if j.id is null then return null; end if;
 select * into r from reports where id=j.report_id;
 if r.revision<>j.revision or r.status<>'open' or r.hidden then update ai_jobs set status='done' where id=j.id; return jsonb_build_object('stale',true); end if;
 update ai_jobs set status='running',attempts=attempts+1,lease_until=now()+interval '15 minutes',lease_token=gen_random_uuid() where id=j.id returning * into j;
 return jsonb_build_object('id',j.id,'lease_token',j.lease_token,'report_id',r.id,'revision',r.revision,'title',r.title,'description',r.description,'photos',coalesce((select jsonb_agg(jsonb_build_object('id',id) order by created_at) from media where report_id=r.id),'[]'::jsonb));
end $$;
