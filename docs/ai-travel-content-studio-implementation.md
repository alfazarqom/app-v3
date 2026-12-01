# AI Travel Content Studio — Implementation Baseline

## Approved architecture

- Repository: `alfazarqom/app-v3`
- Target branch: `main`
- Backend: Supabase
- Research and copywriting: OpenAI Responses API with the hosted `web_search` tool
- Image generation: OpenAI Image API
- Automation mode: full automatic, with bounded retry and explicit failure states
- Existing Travel & Tours blueprint 1.4.0 and its validation governance remain intact.

## Current implementation increment

This increment adds:

1. `supabase/schema.sql`: ten owner-scoped tables, indexes, RLS policies, and a private Storage bucket.
2. `supabase/functions/ai-travel-content-cycle/index.ts`: authenticated or cron-secret-triggered event research, destination and landmark selection, copywriting, source capture, and content persistence.
3. `supabase/functions/ai-travel-generate-poster/index.ts`: authenticated OpenAI image generation, master-prompt variable validation, typography overlay, and private Storage persistence.

The current increment is the backend foundation, not a claim that all 38 ACS requirements are complete. A React + TypeScript Studio interface, operational schedule configuration, comprehensive tests, CI coverage, and deployment verification remain follow-up implementation work.

## Database objects

| Table | Purpose |
|---|---|
| brand_profiles | Brand identity and visual settings |
| content_pillars | Content category library |
| events | Event research and evidence |
| destinations | Country and destination intelligence |
| landmarks | Landmark data and authenticity notes |
| content_runs | Idempotent execution history |
| prompt_templates | Versioned master prompt templates |
| travel_contents | Copywriting and final creative brief |
| generated_assets | Poster and image metadata |
| automation_settings | Daily schedule preferences |

All application tables are protected by RLS and use `owner_id`. Edge Functions use the server-side service key only after verifying the caller or the configured cron secret. Never place an OpenAI or Supabase secret key in browser code.

## Required server secrets

Configure these in Supabase Edge Function Secrets:

- `OPENAI_API_KEY` — required
- `OPENAI_RESEARCH_MODEL` — optional; defaults to `gpt-6.2-astra`
- `OPENAI_IMAGE_MODEL` — optional; defaults to `gpt-image-2.6-flare`
- `CRON_SECRET` — required before enabling scheduled invocation
- `APP_ORIGIN` — optional; set to the exact deployed Studio origin

Supabase injects `SUPABASE_URL` and the server-side service key into Edge Functions. Do not add secrets to Git.

## Local setup

1. Install the Supabase CLI and initialize/link the intended Supabase project.
2. Apply `supabase/schema.sql` in a controlled SQL session. This file is a schema baseline, not a generated migration; convert it to a tracked migration using the Supabase CLI migration workflow before production rollout.
3. Deploy both Edge Functions.
4. Configure the server secrets listed above.
5. Create a brand profile, enable automation settings, and create at least one authenticated owner.
6. Invoke `ai-travel-content-cycle` with a valid user session. For scheduled execution, configure a scheduler to POST to the function with `x-cron-secret`.
7. Invoke `ai-travel-generate-poster` with the returned `content_id`.
8. Verify content rows, source URLs, asset metadata, and Storage objects.

## Automation safety

- Each run uses an idempotency key.
- Research must return at least one source URL and required fields.
- Insufficient evidence fails closed; it must not invent an event.
- OpenAI calls are server-side.
- Failed jobs are recorded in `content_runs`.
- Scheduled calls require a secret header and must be configured only after the owner has selected the correct Supabase project.
- The current cron handler selects one enabled owner per invocation. Multi-tenant scheduled fan-out and per-owner quotas must be implemented before enabling this as a shared multi-user service.

## Master prompt variables

The approved template contains 24 variables:

`id`, `country`, `destination`, `landmark`, `event`, `content_pillar`, `headline`, `subheadline`, `feature_items`, `cta`, `subject`, `visual_concept`, `visual_description`, `composition`, `layout`, `style`, `color`, `typography`, `lighting`, `mood`, `branding`, `quality`, `ratio`, `negative_prompt`.

The poster function rejects unresolved placeholders. It generates the background image first, then composes supplied copy into a deterministic SVG typography layer. This reduces reliance on image-model text rendering.

## Remote deployment status — 2026-12-01

Target Supabase project: `mvwflakurihhakdrlteg` (region `ap-south-1`, status `ACTIVE_HEALTHY`).

The selected project already contains other application tables and Edge Functions. This rollout added only the ten new AI Travel Content Studio tables and the private `travel-posters` bucket; it did not modify the pre-existing application tables.

Remote database migrations recorded:
- `20261201113805` — `ai_travel_content_studio_initial_schema`
- `20261201113848` — `secure_ai_travel_updated_at_search_path`

Deployed Edge Functions:
- `ai-travel-content-cycle` — ACTIVE, version 2, `verify_jwt=false`; handler validates user JWT or the cron secret.
- `ai-travel-generate-poster` — ACTIVE, version 1, `verify_jwt=false`; handler validates user JWT or the internal secret.

Vault entries already created:
- `ai_travel_project_url`
- `ai_travel_publishable_key`

Security verification:
- All ten Studio tables have RLS enabled.
- Each Studio table has four owner-scoped policies (SELECT, INSERT, UPDATE, DELETE).
- The Studio trigger function uses a fixed `search_path`.
- Current security warnings are two pre-existing mutable-search-path warnings on unrelated functions `public.handle_updated_at` and `public.set_updated_at`; they were not modified.

## Required activation steps

The Edge Functions are deployed but cannot run the full AI cycle until these two values are added under Supabase Dashboard → Edge Functions → Secrets:

- `OPENAI_API_KEY` — the user's OpenAI API key.
- `CRON_SECRET` — a long random secret shared only by the two Edge Functions and the database scheduler.

Use the same `CRON_SECRET` value in Supabase Vault under the name `ai_travel_cron_secret`. Do not commit either value to Git. The project URL and publishable API key have already been placed in Vault. After the secrets are configured, run `supabase/cron.sql` once to enable the daily 08:00 Asia/Makassar schedule. The schedule is not active yet.

The research model defaults to `gpt-6.2-astra`; the image model defaults to `gpt-image-2.6-flare`. Both are configurable through Edge Function secrets. The image endpoint uses a supported portrait size of `1024x1536`, with the final poster composition currently exported as 4:5 SVG.

## Known follow-up requirements

- React + TypeScript mobile-first UI for Dashboard, Discover, Destinations, Content Pillars, Generator, Library, Automation, and Settings.
- Template editor and version management UI.
- Robust event-date, country-code, and source-quality validation.
- Per-owner scheduler fan-out, timezone-aware scheduling, concurrency lock, daily quota enforcement, bounded retries, and stale-run recovery.
- Cost accounting based on actual provider usage and pricing configuration.
- SVG sanitization and raster export for social platforms.
- Unit, integration, RLS, Edge Function, and end-to-end tests.
- CI for runtime build, typecheck, database lint, and Edge Function checks.
- Supabase project selection, migration execution, secrets configuration, Edge Function deployment, and production verification are separate operational steps.
