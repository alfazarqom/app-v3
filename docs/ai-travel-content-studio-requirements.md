# AI Travel Content Studio — Approved Requirements

Status: **Approved for implementation**
Repository: `alfazarqom/app-v3`
Target branch: `main`
Backend: Supabase
Research and copywriting: OpenAI Responses API with web search
Image generation: OpenAI Image API
Automation: Full automatic

## Scope

The Studio is an additional, separately scoped product module. It must not remove or silently rewrite the existing Travel & Tours booking, guest access, routing, or blueprint governance contracts.

## ACS-01–ACS-05 — Application foundation

- ACS-01 Mobile-first dashboard with content activity and generation summaries.
- ACS-02 Navigation for Dashboard, Discover, Destinations, Content Pillars, Generator, Library, Automation, and Settings.
- ACS-03 Supabase integration using authenticated browser sessions and server-side Edge Functions.
- ACS-04 Editable brand configuration.
- ACS-05 Configurable content, schedule, and generation settings.

## ACS-06–ACS-12 — Content intelligence

- ACS-06 Automatically discover current and upcoming international or regional events.
- ACS-07 Store evidence URLs and verification status; do not publish unverified claims as verified.
- ACS-08 Select country based on event relevance and travel opportunity.
- ACS-09 Select a relevant destination and record the reason.
- ACS-10 Select a recognizable landmark and record authenticity notes.
- ACS-11 Select an appropriate content pillar automatically.
- ACS-12 Prevent duplicates using stable event identity and idempotent content runs.

## ACS-13–ACS-18 — AI content generation

- ACS-13 Generate Indonesian headline and subheadline.
- ACS-14 Generate concise feature items.
- ACS-15 Generate a CTA aligned with the content objective.
- ACS-16 Use `docs/ai-travel-poster-generation.md` as the approved master prompt.
- ACS-17 Map all 24 template variables.
- ACS-18 Reject unresolved required placeholders before calling image generation.

## ACS-19–ACS-24 — Image generation

- ACS-19 Generate images through the server-side OpenAI API.
- ACS-20 Produce a portrait poster with a configured aspect ratio.
- ACS-21 Render exact supplied copy using a deterministic typography layer.
- ACS-22 Apply the configured brand identity.
- ACS-23 Validate file type, dimensions, prompt completeness, and stored metadata.
- ACS-24 Allow regeneration while preserving generation history.

## ACS-25–ACS-30 — Content management

- ACS-25 Store generated content in a searchable library.
- ACS-26 Record prompt, model, timestamp, and provider usage metadata.
- ACS-27 Display event, country, destination, landmark, pillar, and sources.
- ACS-28 Export poster assets.
- ACS-29 Support draft, generated, ready, published, and failed statuses.
- ACS-30 Search and filter by status, country, destination, pillar, and date.

## ACS-31–ACS-38 — Automation and governance

- ACS-31 Run a daily scheduled content cycle.
- ACS-32 Track each job with a unique ID and lifecycle status.
- ACS-33 Apply bounded retries for transient failures and never retry permanent validation failures indefinitely.
- ACS-34 Track provider usage and estimated costs.
- ACS-35 Keep OpenAI and Supabase server secrets out of browser bundles.
- ACS-36 Enforce owner-scoped RLS and private asset access.
- ACS-37 Test schemas, prompt mapping, RLS, Edge Functions, and application workflows.
- ACS-38 Verify runtime build, typecheck, CI, and deployment separately.

## Acceptance policy

- A research result without credible source URLs fails closed.
- Event dates and locations must not be fabricated.
- All 24 master prompt placeholders must resolve.
- A poster is not marked generated until the asset and metadata are stored.
- A run is completed only after the poster-generation step succeeds.
- API keys are never committed to the repository.
- Deployment and production scheduling require a separately configured Supabase project and secrets.
