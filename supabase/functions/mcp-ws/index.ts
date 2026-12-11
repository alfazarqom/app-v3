import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { McpServer } from 'npm:@modelcontextprotocol/sdk@1.30.0/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from 'npm:@modelcontextprotocol/sdk@1.30.0/server/webStandardStreamableHttp.js'
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from 'npm:@modelcontextprotocol/ext-apps@1.7.5/server'
import { Hono } from 'npm:hono@4.11.4'
import { cors } from 'npm:hono@4.11.4/cors'
import { z } from 'npm:zod@4.2.0'

const SUPABASE_URL=Deno.env.get('SUPABASE_URL')
if(!SUPABASE_URL) throw new Error('Missing SUPABASE_URL')
const BACKEND_URL=SUPABASE_URL.replace(/\/$/,'')+'/functions/v1/get-insert-ws-produk'
const UI_URI='ui://ws-product-manager/dashboard.html'
const uiHtml="<!doctype html>\n<html lang=\"id\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>WS Product Manager</title>\n<style>\n:root{color-scheme:light dark;--bg:var(--color-background-primary,#fff);--panel:var(--color-background-secondary,#f6f7f8);--text:var(--color-text-primary,#17202a);--muted:var(--color-text-secondary,#687386);--line:var(--color-border-primary,#dfe3e8);--accent:#176b52;--bad:#b42318;--warn:#9a6700}\n*{box-sizing:border-box}body{margin:0;padding:16px;background:var(--bg);color:var(--text);font:14px/1.45 system-ui,sans-serif}.shell{max-width:960px;margin:auto}.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.brand{display:flex;align-items:center;gap:10px}.mark{width:36px;height:36px;border-radius:11px;background:var(--accent);color:white;display:grid;place-items:center;font-weight:800}.brand h1{font-size:18px;margin:0}.muted,.note{color:var(--muted);font-size:12px}.search{display:flex;gap:8px;margin:18px 0}.field,button{font:inherit;border-radius:10px;border:1px solid var(--line);padding:10px 12px;background:var(--bg);color:var(--text)}.field{flex:1;min-width:0}button{cursor:pointer;font-weight:650}button.primary{background:var(--accent);color:white;border-color:var(--accent)}button:disabled{opacity:.45;cursor:not-allowed}.toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}.spacer{flex:1}.stats{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.stat{padding:6px 10px;border-radius:999px;background:var(--panel);color:var(--muted);font-size:12px}.stat b{color:var(--text)}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:10px;margin-top:12px}.product,.panel{border:1px solid var(--line);border-radius:13px;padding:12px;min-width:0}.product h3{font-size:14px;margin:0 0 4px;overflow-wrap:anywhere}.meta{font-size:12px;color:var(--muted);overflow-wrap:anywhere}.price{font-weight:750;margin-top:8px}.tag{display:inline-block;font-size:11px;font-weight:750;border-radius:6px;padding:3px 7px;margin-top:8px;background:var(--panel)}.tag.NEW{color:var(--accent)}.tag.DUPLICATE{color:var(--bad)}.tag.REVIEW{color:var(--warn)}.empty{border:1px dashed var(--line);border-radius:13px;padding:26px 16px;text-align:center;color:var(--muted);margin-top:14px}.panel{margin-top:14px}.panel h2{font-size:15px;margin:0 0 10px}.review{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px}.hidden{display:none!important}.error{color:var(--bad)}.success{color:var(--accent)}@media(max-width:520px){body{padding:12px}.search{flex-direction:column}.search button{width:100%}}\n</style></head>\n<body><main class=\"shell\">\n<header class=\"top\"><div class=\"brand\"><div class=\"mark\">WS</div><div><h1>Product Manager</h1><div class=\"muted\">Shop discovery · Duplicate review · Supabase catalog</div></div></div><div class=\"muted\" id=\"connection\">MCP ready</div></header>\n<section class=\"search\"><input id=\"query\" class=\"field\" placeholder=\"Cari produk di ChatGPT Shop…\" aria-label=\"Cari produk\"><button id=\"searchBtn\" class=\"primary\">Cari di Shop</button></section>\n<section class=\"toolbar\"><label><input type=\"checkbox\" id=\"showExisting\"> Existing Products</label><button id=\"refreshBtn\" disabled>Refresh katalog</button><span class=\"spacer\"></span><span class=\"note\" id=\"countLabel\">Dashboard kosong · cari produk untuk memulai</span></section>\n<div class=\"stats\" id=\"stats\"></div><section><div class=\"empty\" id=\"emptyState\"><strong>Belum ada produk.</strong><br>Gunakan pencarian Shop untuk menampilkan kandidat di sini.</div><div class=\"cards\" id=\"candidateCards\"></div></section>\n<section class=\"panel hidden\" id=\"existingPanel\"><div class=\"top\"><h2>Katalog tersimpan</h2><span class=\"note\" id=\"existingCount\"></span></div><div class=\"cards\" id=\"existingCards\"></div></section>\n<section class=\"panel hidden\" id=\"previewPanel\"><h2>Preview import</h2><div id=\"previewList\" class=\"note\"></div><div class=\"review\"><label><input type=\"checkbox\" id=\"confirmCheck\"> Saya sudah meninjau dan mengonfirmasi penyimpanan pilihan ini.</label><button id=\"importBtn\" class=\"primary\" disabled>Import pilihan</button></div><div id=\"importStatus\" class=\"note\" aria-live=\"polite\"></div></section>\n</main>\n<script type=\"module\">\nimport { App } from \"https://esm.sh/@modelcontextprotocol/ext-apps@1.7.5?bundle\";\nconst app=new App({name:\"WS Product Manager\",version:\"1.0.0\"});\nlet candidates=[],existingCache=null,selected=new Set(),busy=false;\nconst $=id=>document.getElementById(id);\nconst money=v=>typeof v===\"number\"?new Intl.NumberFormat(\"id-ID\",{style:\"currency\",currency:\"IDR\",maximumFractionDigits:0}).format(v):\"Harga tidak tersedia\";\nconst esc=v=>String(v??\"\").replace(/[&<>\"']/g,c=>({\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[c]));\nfunction stats(){const n=candidates.filter(x=>x.status===\"NEW\").length,d=candidates.filter(x=>x.status===\"DUPLICATE\").length,r=candidates.filter(x=>x.status===\"REVIEW\").length;$(\"stats\").innerHTML=candidates.length?'<span class=\"stat\"><b>'+candidates.length+'</b> kandidat</span><span class=\"stat\"><b>'+n+'</b> NEW</span><span class=\"stat\"><b>'+d+'</b> DUPLICATE</span><span class=\"stat\"><b>'+r+'</b> REVIEW</span>':\"\";$(\"countLabel\").textContent=candidates.length?selected.size+' dipilih · maksimum 50 per import':\"Dashboard kosong · cari produk untuk memulai\"}\nfunction productCard(p,i,existing){return '<article class=\"product\"><div style=\"display:flex;gap:8px\"><div>'+(!existing?'<input type=\"checkbox\" data-select=\"'+i+'\" '+(selected.has(i)?\"checked\":\"\")+' aria-label=\"Pilih produk\">':\"\")+'</div><div style=\"min-width:0;flex:1\"><h3>'+esc(p.title)+'</h3><div class=\"meta\">'+esc(p.brand||\"Brand tidak tersedia\")+' · '+esc(p.product_type||\"Kategori tidak tersedia\")+'</div></div></div><div class=\"price\">'+money(p.price)+'</div><div class=\"meta\">'+(p.shop_id?esc(p.shop_id):\"shop_id tidak tersedia\")+'</div>'+(!existing?'<span class=\"tag '+esc(p.status)+'\">'+esc(p.status)+'</span><div class=\"meta\">'+esc(p.duplicate_reason||\"\")+(p.matched_title?\" · Cocok dengan: \"+esc(p.matched_title):\"\")+'</div>':\"\")+(p.link?'<div class=\"meta\"><a href=\"'+esc(p.link)+'\" target=\"_blank\" rel=\"noreferrer\">Buka sumber produk</a></div>':\"\")+'</article>'}\nfunction renderCandidates(){$(\"candidateCards\").innerHTML=candidates.map((p,i)=>productCard(p,i,false)).join(\"\");$(\"emptyState\").classList.toggle(\"hidden\",candidates.length>0);$(\"previewPanel\").classList.toggle(\"hidden\",selected.size===0);stats();$(\"previewList\").textContent=Array.from(selected).map(i=>candidates[i]?.title).filter(Boolean).join(\" · \");$(\"importBtn\").disabled=!selected.size||!$(\"confirmCheck\").checked||busy}\nfunction renderExisting(){const rows=existingCache||[];$(\"existingCards\").innerHTML=rows.map(p=>productCard(p,0,true)).join(\"\");$(\"existingCount\").textContent=rows.length+\" produk\";if(!rows.length)$(\"existingCards\").innerHTML='<div class=\"empty\">Belum ada produk tersimpan.</div>'}\nfunction dataOf(r){return r?.structuredContent||{}}\nasync function refreshExisting(){busy=true;$(\"refreshBtn\").disabled=true;$(\"connection\").textContent=\"Memuat katalog…\";try{const r=await app.callServerTool({name:\"get_existing_products\",arguments:{}});if(r.isError)throw new Error(r.content?.[0]?.text||\"Gagal membaca katalog\");existingCache=dataOf(r).products||[];renderExisting();$(\"connection\").textContent=\"Katalog diperbarui\"}catch(e){$(\"connection\").textContent=\"Gagal memuat katalog\";$(\"importStatus\").textContent=e.message;$(\"importStatus\").className=\"note error\"}finally{busy=false;$(\"refreshBtn\").disabled=!$(\"showExisting\").checked;renderCandidates()}}\napp.ontoolresult=r=>{if(r.isError){$(\"connection\").textContent=\"MCP error\";return}const d=dataOf(r);if(Array.isArray(d.candidates)){candidates=d.candidates;selected.clear();renderCandidates();$(\"connection\").textContent=\"Hasil Shop siap ditinjau\"}else if(Array.isArray(d.products)){existingCache=d.products;renderExisting()}};\n$(\"searchBtn\").addEventListener(\"click\",async()=>{const q=$(\"query\").value.trim();if(!q)return;$(\"connection\").textContent=\"Meminta pencarian Shop…\";await app.sendMessage({role:\"user\",content:[{type:\"text\",text:\"Cari produk berikut menggunakan ChatGPT Shop, lalu tampilkan hasilnya di WS Product Manager dengan memanggil tool render_shop_results. Maksimal 50 kandidat. Jangan insert otomatis. Query: \"+q}]})});\n$(\"query\").addEventListener(\"keydown\",e=>{if(e.key===\"Enter\")$(\"searchBtn\").click()});\n$(\"showExisting\").addEventListener(\"change\",async e=>{$(\"existingPanel\").classList.toggle(\"hidden\",!e.target.checked);$(\"refreshBtn\").disabled=!e.target.checked;if(e.target.checked){if(existingCache===null)await refreshExisting();else renderExisting()}});\n$(\"refreshBtn\").addEventListener(\"click\",refreshExisting);\n$(\"candidateCards\").addEventListener(\"change\",e=>{const i=Number(e.target.dataset.select);if(!Number.isInteger(i)||!candidates[i])return;if(e.target.checked){if(selected.size>=50){e.target.checked=false;$(\"importStatus\").textContent=\"Maksimum 50 produk per batch.\";return}selected.add(i)}else selected.delete(i);renderCandidates()});\n$(\"confirmCheck\").addEventListener(\"change\",renderCandidates);\n$(\"importBtn\").addEventListener(\"click\",async()=>{if(!selected.size||!$(\"confirmCheck\").checked||busy)return;const products=Array.from(selected).map(i=>candidates[i]).map(({status,duplicate_reason,matched_title,matched_product_id,...p})=>p);busy=true;$(\"importBtn\").disabled=true;$(\"importStatus\").textContent=\"Mengirim ke backend…\";try{const r=await app.callServerTool({name:\"insert_ws_products\",arguments:{products}});if(r.isError)throw new Error(r.content?.[0]?.text||\"Import gagal\");const s=dataOf(r).summary||{};$(\"importStatus\").textContent=\"Selesai · SUCCESS \"+(s.success??0)+\" · DUPLICATE \"+(s.duplicate??0)+\" · INVALID \"+(s.invalid??0)+\" · FAILED \"+(s.failed??0);$(\"importStatus\").className=\"note success\";selected.clear();$(\"confirmCheck\").checked=false;await refreshExisting()}catch(e){$(\"importStatus\").textContent=e.message;$(\"importStatus\").className=\"note error\"}finally{busy=false;renderCandidates()}});\napp.onhostcontextchanged=ctx=>{document.documentElement.style.colorScheme=ctx.theme===\"dark\"?\"dark\":\"light\"};\nawait app.connect();\n</script></body></html>"

const nullableText=z.union([z.string(),z.null()]).optional()
const productSchema=z.object({
  shop_id:z.string().regex(/^gid:\/\/shopify\/Product\/\d+$/).nullable().optional(),
  title:z.string().min(1),description:nullableText,
  price:z.union([z.number().finite().nonnegative(),z.null()]).optional(),
  sale_price:z.union([z.number().finite().nonnegative(),z.null()]).optional(),
  link:nullableText,image_link:nullableText,additional_image_link:nullableText,
  brand:nullableText,item_group_id:nullableText,color:nullableText,size:nullableText,product_type:nullableText,
}).strict()
const productRecordSchema=z.object({
  id:z.string(),shop_id:z.string().nullable(),title:z.string(),description:z.string().nullable(),
  availability:z.string(),condition:z.string(),price:z.number().nullable(),sale_price:z.number().nullable(),
  link:z.string().nullable(),image_link:z.string().nullable(),additional_image_link:z.string().nullable(),
  brand:z.string().nullable(),item_group_id:z.string().nullable(),color:z.string().nullable(),
  size:z.string().nullable(),product_type:z.string().nullable(),quantity_to_sell_on_facebook:z.number(),
})
const existingOutputSchema=z.object({products:z.array(productRecordSchema)})
const insertOutputSchema=z.object({
  success:z.boolean(),
  summary:z.object({total:z.number(),success:z.number(),duplicate:z.number(),invalid:z.number(),failed:z.number()}),
  results:z.array(z.object({
    index:z.number(),status:z.enum(['SUCCESS','DUPLICATE','INVALID','FAILED']),shop_id:z.string().nullable(),
    product_id:z.string().optional(),existing_product_id:z.string().optional(),duplicate_reason:z.string().optional(),
    message:z.string(),
  }).strict()),
})
const candidateSchema=productSchema.extend({
  status:z.enum(['NEW','DUPLICATE','REVIEW']),duplicate_reason:z.string().nullable(),
  matched_title:z.string().nullable(),matched_product_id:z.string().nullable(),
})
const renderInputSchema=z.object({products:z.array(productSchema).min(1).max(50)})
const renderOutputSchema=z.object({
  candidates:z.array(candidateSchema),
  summary:z.object({total:z.number(),new:z.number(),duplicate:z.number(),review:z.number()}),
})
function jsonText(value){return JSON.stringify(value)}
async function getCatalog(){
  const response=await fetch(BACKEND_URL,{method:'GET'})
  const body=await response.text()
  if(!response.ok) throw new Error('Backend GET failed ('+response.status+'): '+body)
  const data=JSON.parse(body)
  if(!Array.isArray(data)) throw new Error('Backend GET did not return an array')
  return data
}
function normalize(value){return String(value??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')}
function normalizeLink(value){return String(value??'').trim()}
function similarity(a,b){
  if(!a||!b)return 0
  if(a===b)return 1
  const prev=Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++){
    let diagonal=prev[0];prev[0]=i
    for(let j=1;j<=b.length;j++){
      const old=prev[j]
      prev[j]=Math.min(prev[j]+1,prev[j-1]+1,diagonal+(a[i-1]===b[j-1]?0:1))
      diagonal=old
    }
  }
  return 1-prev[b.length]/Math.max(a.length,b.length)
}
function assess(candidate,existing){
  const shopId=String(candidate.shop_id??''),link=normalizeLink(candidate.link)
  const brand=normalize(candidate.brand),title=normalize(candidate.title)
  let review=null
  for(const row of existing){
    if(shopId&&shopId===String(row.shop_id??''))return {status:'DUPLICATE',reason:'shop_id',row}
    if(link&&link===normalizeLink(row.link))return {status:'DUPLICATE',reason:'link',row}
    if(brand&&title&&brand===normalize(row.brand)&&title===normalize(row.title))return {status:'DUPLICATE',reason:'brand_title',row}
    const sameBrand=!brand||!normalize(row.brand)||brand===normalize(row.brand)
    const score=similarity(title,normalize(row.title))
    if(sameBrand&&score>=0.86&&(!review||score>review.score))review={row,score}
  }
  if(review)return {status:'REVIEW',reason:'title_similarity_'+Math.round(review.score*100),row:review.row}
  return {status:'NEW',reason:null,row:null}
}
function serverFactory(){
  const server=new McpServer({name:'mcp-ws',version:'1.1.0'})
  registerAppResource(server,'WS Product Manager Dashboard',UI_URI,{
    description:'Interactive product discovery, duplicate review, and controlled import dashboard.',
    mimeType:RESOURCE_MIME_TYPE,_meta:{ui:{prefersBorder:true}},
  },async()=>({contents:[{
    uri:UI_URI,mimeType:RESOURCE_MIME_TYPE,text:uiHtml,
    _meta:{ui:{prefersBorder:true,csp:{resourceDomains:['https://esm.sh','https://cdn.shopify.com','https://*.shopify.com']}}},
  }]}))

  server.registerTool('get_existing_products',{
    title:'Get Existing WS Products',description:'Read all rows from public.ws_produk through the existing GET endpoint. Read-only.',
    inputSchema:z.object({}),outputSchema:existingOutputSchema,annotations:{readOnlyHint:true,openWorldHint:false},
  },async()=>{
    try{const products=await getCatalog();const structuredContent={products};return {content:[{type:'text',text:jsonText(structuredContent)}],structuredContent}}
    catch(error){return {isError:true,content:[{type:'text',text:error instanceof Error?error.message:String(error)}]}}
  })

  server.registerTool('insert_ws_products',{
    title:'Insert WS Products',description:'Insert one to 50 products through the existing get-insert-ws-produk POST endpoint. Do not call until the user explicitly confirms the exact products. Partial results are possible.',
    inputSchema:z.object({products:z.array(productSchema).min(1).max(50)}),outputSchema:insertOutputSchema,
    annotations:{destructiveHint:true,idempotentHint:false,openWorldHint:true},
  },async({products})=>{
    try{
      const response=await fetch(BACKEND_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(products)})
      const body=await response.text()
      if(!response.ok)return {isError:true,content:[{type:'text',text:'Backend POST failed ('+response.status+'): '+body}]}
      const data=JSON.parse(body)
      return {content:[{type:'text',text:jsonText(data)}],structuredContent:data}
    }catch(error){return {isError:true,content:[{type:'text',text:error instanceof Error?error.message:String(error)}]}}
  })

  registerAppTool(server,'open_product_manager',{
    title:'Open WS Product Manager',description:'Open the interactive WS Product Manager dashboard. The dashboard starts empty. Use this when the user asks to open Product Manager.',
    inputSchema:z.object({}),outputSchema:z.object({status:z.literal('ready'),candidates:z.array(candidateSchema)}),
    _meta:{ui:{resourceUri:UI_URI}},
  },async()=>({content:[{type:'text',text:'WS Product Manager is ready. Search products with ChatGPT Shop, then render the candidates in the dashboard.'}],structuredContent:{status:'ready',candidates:[]}}))

  registerAppTool(server,'render_shop_results',{
    title:'Render Shop Search Results',description:'Display up to 50 products discovered with ChatGPT Shop in the Product Manager dashboard. Always use this after Shop search. The server checks existing catalog matches and labels each candidate NEW, DUPLICATE, or REVIEW. This tool does not insert products.',
    inputSchema:renderInputSchema,outputSchema:renderOutputSchema,_meta:{ui:{resourceUri:UI_URI}},
  },async({products})=>{
    try{
      const existing=await getCatalog()
      const candidates=products.map(product=>{
        const match=assess(product,existing)
        return {...product,status:match.status,duplicate_reason:match.reason,matched_title:match.row?String(match.row.title??''):null,matched_product_id:match.row?String(match.row.id??''):null}
      })
      const summary={total:candidates.length,new:candidates.filter(x=>x.status==='NEW').length,duplicate:candidates.filter(x=>x.status==='DUPLICATE').length,review:candidates.filter(x=>x.status==='REVIEW').length}
      const structuredContent={candidates,summary}
      return {content:[{type:'text',text:jsonText(structuredContent)}],structuredContent}
    }catch(error){return {isError:true,content:[{type:'text',text:error instanceof Error?error.message:String(error)}]}}
  })
  return server
}

const app=new Hono().basePath('/mcp-ws')
app.use('*',cors({origin:'*',allowMethods:['POST','OPTIONS'],allowHeaders:['content-type','accept','mcp-session-id','mcp-protocol-version']}))
app.all('*',async(c)=>{
  if(c.req.method==='OPTIONS')return c.body(null,204)
  const server=serverFactory()
  const transport=new WebStandardStreamableHTTPServerTransport()
  await server.connect(transport)
  return transport.handleRequest(c.req.raw)
})
Deno.serve(app.fetch)
