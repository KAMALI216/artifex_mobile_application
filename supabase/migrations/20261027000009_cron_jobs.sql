-- Migration: 20261027000009_cron_jobs.sql
-- Description: Scheduled database maintenance, materialized view refreshes, and queue janitor tasks
-- Re-runnable: Yes

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        -- Remove existing cron jobs if previously scheduled to avoid duplicates
        BEGIN
            PERFORM cron.unschedule('refresh_artifex_analytics_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
        BEGIN
            PERFORM cron.unschedule('expire_old_rfqs_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
        BEGIN
            PERFORM cron.unschedule('release_stale_job_locks_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
        BEGIN
            PERFORM cron.unschedule('purge_old_events_job');
        EXCEPTION WHEN OTHERS THEN NULL;
        END;

        -- 1. Refresh all 7 analytics materialized views every 6 hours
        PERFORM cron.schedule(
            'refresh_artifex_analytics_job',
            '0 */6 * * *',
            'SELECT public.refresh_artifex_analytics();'
        );

        -- 2. Expire old RFQs daily at midnight
        PERFORM cron.schedule(
            'expire_old_rfqs_job',
            '5 0 * * *',
            'UPDATE public.rfqs SET status = ''expired''::public.rfq_status, updated_at = NOW() WHERE status = ''open''::public.rfq_status AND needed_by < CURRENT_DATE;'
        );

        -- 3. Release stale AI job locks (> 10 minutes) every 5 minutes
        PERFORM cron.schedule(
            'release_stale_job_locks_job',
            '*/5 * * * *',
            'UPDATE public.ai_jobs 
             SET status = CASE WHEN attempts >= max_attempts THEN ''failed''::public.ai_job_status ELSE ''queued''::public.ai_job_status END, 
                 locked_at = NULL, 
                 locked_by = NULL, 
                 error = CASE WHEN attempts >= max_attempts THEN ''Job failed: timed out exceeding max attempts'' ELSE ''Stale job lock released; returned to queue'' END, 
                 updated_at = NOW() 
             WHERE status = ''running''::public.ai_job_status 
               AND locked_at < NOW() - INTERVAL ''10 minutes'';'
        );

        -- 4. Purge events older than 13 months weekly on Sunday at 03:00 AM
        PERFORM cron.schedule(
            'purge_old_events_job',
            '0 3 * * 0',
            'DELETE FROM public.events WHERE created_at < NOW() - INTERVAL ''13 months'';'
        );

        RAISE NOTICE 'pg_cron maintenance jobs scheduled successfully.';
    ELSE
        RAISE NOTICE 'pg_cron extension not installed; skipping cron schedule provisioning.';
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron scheduling error encountered: %', SQLERRM;
END $$;
