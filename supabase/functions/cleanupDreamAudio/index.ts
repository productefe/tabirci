/**
 * Called by pg_cron, not by the app: deploy with --no-verify-jwt; the key in
 * `x-cleanup-key` is the only way in. No user and no AI call, so no quota check.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { handleCleanup } from "./cleanup.ts";

Deno.serve((req: Request) =>
  handleCleanup(req, Deno.env.get("AUDIO_CLEANUP_KEY"), () =>
    createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    ).storage.from("dream-audio"))
);
