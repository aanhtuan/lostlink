-- Local postgres is not a superuser on Supabase; explicit membership is required.
-- Production should use a separate LOGIN granted only this role (see runbook).
grant lostlink_worker to postgres;
