-- Calls cleanupDreamAudio every 12 hours, at 03:17 and 15:17 UTC.
-- Needs the Vault secret `audio_cleanup_key`, equal to the function's AUDIO_CLEANUP_KEY.
-- Running this again replaces the job of the same name.

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create extension if not exists pg_net with schema extensions;

-- The key is read from Vault on each run, so it is stored neither here nor in cron.job.
-- pg_net gives up after 2 seconds unless told otherwise.
select cron.schedule(
  'cleanup-dream-audio',
  '17 3,15 * * *',
  $$
  select net.http_post(
    url := 'https://eapyekeysememnbenfvv.supabase.co/functions/v1/cleanupDreamAudio',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cleanup-key',
      (select decrypted_secret from vault.decrypted_secrets where name = 'audio_cleanup_key')
    ),
    timeout_milliseconds := 120000
  );
  $$
);
