import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://localhost",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const templateVariables = [
  "id","country","destination","landmark","event","content_pillar","headline","subheadline","feature_items","cta",
  "subject","visual_concept","visual_description","composition","layout","style","color","typography","lighting",
  "mood","branding","quality","ratio","negative_prompt",
];
const esc = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;" }[char]!));
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function fillTemplate(template: string, values: Record<string, string>) {
  const unresolved = [...template.matchAll(/\{\{([a-z_]+)\}\}/g)].map((m) => m[1]).filter((key) => !(key in values));
  if (unresolved.length) throw new Error(`Unresolved prompt variables: ${[...new Set(unresolved)].join(", ")}`);
  return template.replace(/\{\{([a-z_]+)\}\}/g, (_, key) => values[key] ?? "");
}
function wrapSvgText(text: string, maxChars = 36) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > maxChars && line) { lines.push(line); line = word; }
    else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}
function svgText(lines: string[], y: number, size: number, weight: number, color: string) {
  return lines.map((line, i) => `<text x="72" y="${y + i * (size * 1.18)}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${esc(line)}</text>`).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  if (!supabaseUrl || !serviceKey || !openAiKey) return json({ error: "Missing server configuration" }, 500);
  const authHeader = req.headers.get("Authorization");
  const internalSecret = Deno.env.get("CRON_SECRET");
  const isInternal = Boolean(internalSecret && req.headers.get("x-internal-secret") === internalSecret);
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const { content_id, owner_id } = await req.json();
    if (typeof content_id !== "string") return json({ error: "content_id is required" }, 400);
    let ownerId = "";
    if (isInternal) {
      if (typeof owner_id !== "string") return json({ error: "owner_id is required for internal invocation" }, 400);
      ownerId = owner_id;
    } else {
      if (!authHeader) return json({ error: "Authentication required" }, 401);
      const { data: userData, error: authError } = await supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, ""));
      if (authError || !userData.user) return json({ error: "Invalid session" }, 401);
      ownerId = userData.user.id;
    }
    const { data: content, error } = await supabase.from("travel_contents").select("*").eq("id", content_id).eq("owner_id", ownerId).single();
    if (error || !content) return json({ error: "Content not found" }, 404);

    const { data: templateRow } = await supabase.from("prompt_templates").select("template,id").eq("owner_id", ownerId).eq("is_active", true).order("version", { ascending: false }).limit(1).maybeSingle();
    let template = templateRow?.template;
    if (!template) {
      const templateResponse = await fetch("https://raw.githubusercontent.com/alfazarqom/app-v3/main/docs/ai-travel-poster-generation.md");
      if (!templateResponse.ok) throw new Error("Unable to load the approved master prompt template");
      template = await templateResponse.text();
    }
    const values: Record<string, string> = {
      id: content.id, country: content.country, destination: content.destination, landmark: content.landmark,
      event: content.event_title, content_pillar: content.content_pillar, headline: content.headline,
      subheadline: content.subheadline, feature_items: content.feature_items.join(" • "), cta: content.cta,
      subject: content.subject, visual_concept: content.visual_concept, visual_description: content.visual_description,
      composition: content.composition, layout: content.layout, style: content.style, color: content.color,
      typography: content.typography, lighting: content.lighting, mood: content.mood, branding: content.branding,
      quality: content.quality, ratio: content.ratio, negative_prompt: content.negative_prompt,
    };
    const prompt = fillTemplate(template, values);
    const imageModel = Deno.env.get("OPENAI_IMAGE_MODEL") ?? "gpt-image-2.6-flare";
    const imageResponse = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: imageModel, prompt, n: 1, size: "1024x1536", quality: "high", output_format: "png" }),
    });
    if (!imageResponse.ok) throw new Error(`OpenAI image generation failed (${imageResponse.status}): ${(await imageResponse.text()).slice(0, 400)}`);
    const imagePayload = await imageResponse.json();
    const encoded = imagePayload.data?.[0]?.b64_json;
    if (!encoded) throw new Error("OpenAI response did not contain image data");
    const binary = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const basePath = `${ownerId}/${content.id}/${crypto.randomUUID()}`;
    const backgroundPath = `${basePath}-background.png`;
    const { error: uploadError } = await supabase.storage.from("travel-posters").upload(backgroundPath, binary, { contentType: "image/png", upsert: false });
    if (uploadError) throw uploadError;

    const titleLines = wrapSvgText(content.headline, 30);
    const subLines = wrapSvgText(content.subheadline, 48);
    const featureLines = content.feature_items.slice(0, 3).map((item: string, index: number) => `<text x="72" y="${1050 + index * 42}" font-family="Arial,sans-serif" font-size="25" fill="#ffffff">${esc(item)}</text>`).join("");
    const ctaLines = wrapSvgText(content.cta, 38);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="1350" viewBox="0 0 1080 1350"><defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".12"/><stop offset=".55" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></linearGradient></defs><image xlink:href="data:image/png;base64,${encoded}" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/><rect width="1080" height="1350" fill="url(#shade)"/><text x="72" y="110" font-family="Arial,sans-serif" font-size="24" letter-spacing="4" fill="#ffffff">${esc(content.branding.toUpperCase())}</text>${svgText(titleLines, 780, 76, 800, "#ffffff")}${svgText(subLines, 920, 32, 400, "#ffffff")}${featureLines}<rect x="72" y="1185" width="450" height="88" rx="18" fill="#ffffff"/>${svgText(ctaLines, 1240, 27, 700, "#0f172a")}</svg>`;
    const svgPath = `${basePath}-poster.svg`;
    const { error: finalUploadError } = await supabase.storage.from("travel-posters").upload(svgPath, new TextEncoder().encode(svg), { contentType: "image/svg+xml", upsert: false });
    if (finalUploadError) throw finalUploadError;

    const rows = [
      { owner_id: ownerId, travel_content_id: content.id, asset_type: "background", storage_path: backgroundPath, mime_type: "image/png", width: 1024, height: 1536, model: imageModel, prompt, generation_metadata: { usage: imagePayload.usage ?? null } },
      { owner_id: ownerId, travel_content_id: content.id, asset_type: "final-poster", storage_path: svgPath, mime_type: "image/svg+xml", width: 1080, height: 1350, model: imageModel, prompt, generation_metadata: { typography_overlay: "svg", template_id: templateRow?.id ?? null } },
    ];
    const { error: assetError } = await supabase.from("generated_assets").insert(rows);
    if (assetError) throw assetError;
    await supabase.from("travel_contents").update({ prompt_final: prompt, status: "generated" }).eq("id", content.id).eq("owner_id", ownerId);
    const { data: signed } = await supabase.storage.from("travel-posters").createSignedUrl(svgPath, 60 * 60);
    return json({ content_id: content.id, status: "generated", model: imageModel, poster_url: signed?.signedUrl ?? null, storage_path: svgPath });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Poster generation failed" }, 422);
  }
});
