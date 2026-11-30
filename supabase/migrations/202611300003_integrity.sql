-- A linked lost report cannot participate in two approved returns at once.
create unique index one_active_lost_claim on public.claims(lost_report_id) where lost_report_id is not null and status in ('approved','disputed');
-- Vector distance operators live in extensions.
alter function public.finish_ai_job(bigint,uuid,extensions.vector,extensions.vector,extensions.vector,text) set search_path=public,extensions;
-- Lock order matches edits/finish: report before job.
create or replace function public.fail_ai_job(p_job bigint,p_lease uuid) returns void language plpgsql security definer set search_path=public as $$
declare j ai_jobs;
begin
 perform 1 from reports where id=(select report_id from ai_jobs where id=p_job) for update;
 select * into j from ai_jobs where id=p_job for update;
 if j.status<>'running' or j.lease_token is distinct from p_lease then return; end if;
 update ai_jobs set status=case when attempts>=5 then 'failed' else 'queued' end,available_at=now()+make_interval(secs=>least(900,power(2,attempts)::int*15)),lease_until=null,last_error='inference or storage unavailable' where id=j.id;
 if j.attempts>=5 then update reports set ai_status='failed' where id=j.report_id and revision=j.revision; end if;
end $$;
