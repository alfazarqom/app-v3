-- Run after schema.sql and Edge Function deployment.
-- Store secrets in Supabase Vault; never paste them into committed SQL.
create extension if not exists pg_cron with schema pg_catalog;
create schema if not exists extensions;
create extension if not exists pg_net with schema extensions;

-- Project URL and publishable API key are already stored in Vault as:
-- ai_travel_project_url and ai_travel_publishable_key.
-- After adding CRON_SECRET to Edge Function Secrets, store the SAME value in Vault:
-- select vault.create_secret('<same-long-random-CRON_SECRET>', 'ai_travel_cron_secret');

-- Default schedule: 00:00 UTC = 08:00 Asia/Makassar.
-- Re-running cron.schedule with the same name updates the existing schedule.
select cron.schedule(
  'ai-travel-content-daily',
  '0 0 * * *',
  $$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'ai_travel_project_url')
        || '/functions/v1/ai-travel-content-cycle',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_travel_publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ai_travel_cron_secret')
      ),
      body := jsonb_build_object('trigger', 'daily-schedule'),
      timeout_milliseconds := 600000
    );
  $$
);

-- Inspect job status:
-- select * from cron.job where jobname = 'ai-travel-content-daily';
-- select * from cron.job_run_details where jobid = (
--   select jobid from cron.job where jobname = 'ai-travel-content-daily'
-- ) order by start_time desc limit 20;
