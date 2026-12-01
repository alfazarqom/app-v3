import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const expectedVariables = [
  "id","country","destination","landmark","event","content_pillar","headline","subheadline","feature_items","cta",
  "subject","visual_concept","visual_description","composition","layout","style","color","typography","lighting",
  "mood","branding","quality","ratio","negative_prompt",
];
export function validateStudioContract() {
  const errors = [];
  const template = read("docs/ai-travel-poster-generation.md");
  const placeholders = [...template.matchAll(/\{\{([a-z_]+)\}\}/g)].map((match) => match[1]);
  const unique = [...new Set(placeholders)];
  if (unique.length !== expectedVariables.length || expectedVariables.some((key) => !unique.includes(key))) {
    errors.push("Master prompt variables must match the approved 24-variable contract.");
  }
  const schema = read("supabase/schema.sql");
  const tables = ["brand_profiles","content_pillars","events","destinations","landmarks","content_runs","prompt_templates","travel_contents","generated_assets","automation_settings"];
  for (const table of tables) {
    if (!schema.includes(`create table if not exists public.${table}`)) errors.push(`Missing Supabase table: ${table}`);
    if (!schema.includes(`alter table public.${table} enable row level security`)) errors.push(`RLS is not enabled for ${table}`);
  }
  const cycle = read("supabase/functions/ai-travel-content-cycle/index.ts");
  const poster = read("supabase/functions/ai-travel-generate-poster/index.ts");
  if (!cycle.includes('type: "web_search"')) errors.push("Content cycle must use OpenAI web search.");
  if (!cycle.includes("ai-travel-generate-poster")) errors.push("Daily content cycle must invoke poster generation.");
  if (!poster.includes("https://api.openai.com/v1/images/generations")) errors.push("Poster function must use OpenAI Image API.");
  if (!poster.includes("x-internal-secret")) errors.push("Poster function must authenticate internal invocations.");
  for (const source of [cycle, poster]) {
    if (!source.includes("SUPABASE_SERVICE_ROLE_KEY")) errors.push("Server-side Supabase service key usage is missing.");
    if (source.includes("sk-proj-")) errors.push("A literal OpenAI secret must never be committed.");
  }
  return errors;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = validateStudioContract();
  if (errors.length) {
    console.error(errors.map((error) => `- ${error}`).join("\n"));
    process.exitCode = 1;
  } else {
    console.log("AI Travel Content Studio contract validation passed.");
  }
}
