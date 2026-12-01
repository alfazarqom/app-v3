import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://localhost",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const requiredEnv = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY", "CRON_SECRET"];
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function outputText(payload: any): string {
  if (typeof payload.output_text === "string") return payload.output_text;
  const chunks = (payload.output ?? []).flatMap((item: any) => item.content ?? []);
  return chunks.filter((part: any) => part.type === "output_text").map((part: any) => part.text).join("\n");
}
function parseJson(text: string) {
  const clean = text.trim().replace(/^\x60\x60\x60(?:json)?/i, "").replace(/\x60\x60\x60$/, "").trim();
  return JSON.parse(clean);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  for (const key of requiredEnv) if (!Deno.env.get(key)) return json({ error: `Missing server secret: ${key}` }, 500);

  const cronSecret = Deno.env.get("CRON_SECRET");
  const suppliedCronSecret = req.headers.get("x-cron-secret");
  const authHeader = req.headers.get("Authorization");
  const isCron = Boolean(cronSecret && suppliedCronSecret && suppliedCronSecret === cronSecret);
  if (!isCron && !authHeader) return json({ error: "Authentication required" }, 401);

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let ownerId = "";
  if (isCron) {
    const { data } = await supabase.from("automation_settings").select("owner_id").eq("enabled", true).limit(1).maybeSingle();
    ownerId = data?.owner_id ?? "";
  } else {
    const token = authHeader!.replace(/^Bearer\s+/i, "");
    const { data: userData, error } = await supabase.auth.getUser(token);
    if (error || !userData.user) return json({ error: "Invalid session" }, 401);
    ownerId = userData.user.id;
  }
  if (!ownerId) return json({ error: "No enabled automation owner found" }, 409);

  const { data: settings } = await supabase.from("automation_settings").select("*").eq("owner_id", ownerId).maybeSingle();
  if (isCron && !settings?.enabled) return json({ error: "Automation is disabled" }, 409);

  const today = new Date().toISOString().slice(0, 10);
  const idempotencyKey = req.headers.get("idempotency-key") ?? (isCron ? `scheduled-${ownerId}-${today}` : `manual-${crypto.randomUUID()}`);
  const { data: run, error: runError } = await supabase.from("content_runs").insert({
    owner_id: ownerId, idempotency_key: idempotencyKey, trigger_type: isCron ? "scheduled" : "manual",
    status: "researching", started_at: new Date().toISOString(),
  }).select().single();
  if (runError) {
    if (runError.code === "23505") return json({ error: "Duplicate run", idempotency_key: idempotencyKey }, 409);
    return json({ error: runError.message }, 500);
  }

  let contentId: string | null = null;
  try {
    const researchModel = Deno.env.get("OPENAI_RESEARCH_MODEL") ?? "gpt-6.2-astra";
    const researchPrompt = `Today is ${today}. Act as a rigorous international travel editor. Research one current or upcoming international or regional event that can credibly inspire travel content. Use live web search. Prefer official tourism boards, event organizers, government, venue, or established news sources. Do not invent dates, locations, attendance, or claims. Choose a country, a destination, and one recognizable real landmark related to the story. Choose one content pillar from: Destination Spotlight, Cultural Experience, Event Tourism, Seasonal Travel, Travel Inspiration. Write compelling Indonesian advertising copy. Return ONLY valid JSON with keys: event_title, event_summary, country, country_code, region, starts_at (YYYY-MM-DD or null), ends_at (YYYY-MM-DD or null), event_type, source_urls (array of absolute URLs), source_evidence (array of {url, claim}), destination, destination_description, destination_reason, landmark, landmark_description, landmark_authenticity, content_pillar, headline, subheadline, feature_items (array of 3 short strings), cta, subject, visual_concept, visual_description, composition, layout, style, color, typography, lighting, mood, branding, quality, ratio, negative_prompt. Require at least one credible source URL. If no verifiable current event can be established, return JSON with key research_status='insufficient_evidence' and reason.`;

    const researchResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: researchModel, tools: [{ type: "web_search", search_context_size: "high" }], tool_choice: "required", input: researchPrompt }),
    });
    if (!researchResponse.ok) throw new Error(`OpenAI research failed (${researchResponse.status}): ${(await researchResponse.text()).slice(0, 500)}`);
    const researchPayload = await researchResponse.json();
    const brief = parseJson(outputText(researchPayload));
    if (brief.research_status === "insufficient_evidence") throw new Error(brief.reason ?? "Insufficient evidence");
    if (!Array.isArray(brief.source_urls) || brief.source_urls.length < 1) throw new Error("Research result has no verifiable source URLs");
    for (const key of ["event_title","country","destination","landmark","content_pillar","headline","subheadline","cta","subject","visual_concept","visual_description","composition","layout","style","color","typography","lighting","mood","branding"]) {
      if (typeof brief[key] !== "string" || !brief[key].trim()) throw new Error(`Missing required research field: ${key}`);
    }

    await supabase.from("content_runs").update({ status: "copywriting" }).eq("id", run.id);
    const { data: event, error: eventError } = await supabase.from("events").upsert({
      owner_id: ownerId, title: brief.event_title, summary: brief.event_summary ?? brief.event_title,
      country: brief.country, country_code: brief.country_code ?? null, region: brief.region ?? null,
      starts_at: brief.starts_at ?? null, ends_at: brief.ends_at ?? null, event_type: brief.event_type ?? null,
      source_urls: brief.source_urls, source_evidence: brief.source_evidence ?? [], verification_status: "verified",
    }, { onConflict: "owner_id,title,starts_at,country" }).select().single();
    if (eventError) throw eventError;

    const { data: destination, error: destinationError } = await supabase.from("destinations").upsert({
      owner_id: ownerId, country: brief.country, country_code: brief.country_code ?? null,
      name: brief.destination, region: brief.region ?? null, description: brief.destination_description ?? "",
      relevance_reason: brief.destination_reason ?? "",
    }, { onConflict: "owner_id,country,name" }).select().single();
    if (destinationError) throw destinationError;

    const { data: landmark, error: landmarkError } = await supabase.from("landmarks").upsert({
      owner_id: ownerId, destination_id: destination.id, name: brief.landmark,
      description: brief.landmark_description ?? "", authenticity_notes: brief.landmark_authenticity ?? "",
      source_urls: brief.source_urls,
    }, { onConflict: "owner_id,destination_id,name" }).select().single();
    if (landmarkError) throw landmarkError;

    const { data: pillar, error: pillarError } = await supabase.from("content_pillars").upsert({
      owner_id: ownerId, name: brief.content_pillar, description: "Automatically selected by the AI content engine.",
    }, { onConflict: "owner_id,name" }).select().single();
    if (pillarError) throw pillarError;

    const { data: brand } = await supabase.from("brand_profiles").select("brand_name,tagline,primary_color").eq("owner_id", ownerId).maybeSingle();
    const branding = brief.branding || [brand?.brand_name, brand?.tagline].filter(Boolean).join(" | ") || "Travel & Tours";
    const { data: template } = await supabase.from("prompt_templates").select("id").eq("owner_id", ownerId).eq("is_active", true).order("version", { ascending: false }).limit(1).maybeSingle();
    const { data: content, error: contentError } = await supabase.from("travel_contents").insert({
      owner_id: ownerId, content_run_id: run.id, event_id: event.id, destination_id: destination.id,
      landmark_id: landmark.id, content_pillar_id: pillar.id, prompt_template_id: template?.id ?? null,
      headline: brief.headline, subheadline: brief.subheadline, feature_items: brief.feature_items ?? [], cta: brief.cta,
      subject: brief.subject, visual_concept: brief.visual_concept, visual_description: brief.visual_description,
      composition: brief.composition, layout: brief.layout, style: brief.style, color: brief.color,
      typography: brief.typography, lighting: brief.lighting, mood: brief.mood, branding,
      quality: brief.quality ?? "high", ratio: brief.ratio ?? "4:5", negative_prompt: brief.negative_prompt ?? "",
      country: brief.country, destination: brief.destination, landmark: brief.landmark, event_title: brief.event_title,
      content_pillar: brief.content_pillar, source_urls: brief.source_urls, status: "draft",
    }).select().single();
    if (contentError) throw contentError;
    contentId = content.id;

    await supabase.from("content_runs").update({ status: "generating", metadata: { travel_content_id: content.id, sources: brief.source_urls } }).eq("id", run.id);
    const internalSecret = Deno.env.get("CRON_SECRET");
    if (!internalSecret) throw new Error("CRON_SECRET must be configured for automatic poster generation");
    const posterResponse = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-travel-generate-poster`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": internalSecret },
      body: JSON.stringify({ content_id: content.id, owner_id: ownerId }),
    });
    if (!posterResponse.ok) throw new Error(`Automatic poster generation failed: ${(await posterResponse.text()).slice(0, 400)}`);
    const posterResult = await posterResponse.json();
    await supabase.from("content_runs").update({
      status: "completed", finished_at: new Date().toISOString(),
      metadata: { travel_content_id: content.id, sources: brief.source_urls, poster: posterResult },
    }).eq("id", run.id);
    if (settings?.id) await supabase.from("automation_settings").update({ last_run_at: new Date().toISOString() }).eq("id", settings.id);
    return json({ run_id: run.id, content_id: content.id, status: "completed", poster: posterResult, source_urls: brief.source_urls });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected content cycle error";
    if (contentId) await supabase.from("travel_contents").update({ status: "failed" }).eq("id", contentId).eq("owner_id", ownerId);
    await supabase.from("content_runs").update({ status: "failed", finished_at: new Date().toISOString(), error_message: message }).eq("id", run.id);
    return json({ run_id: run.id, status: "failed", error: message }, 422);
  }
});
