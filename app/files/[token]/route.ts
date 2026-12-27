import { selectSupabaseRows, insertSupabaseRow } from "@/lib/lead-system/supabase-rest";
import { createShortLivedStorageUrl } from "@/lib/lead-system/file-shares";
import { shareableCategories } from "@/lib/admin/upload-batch";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = {
  "Cache-Control":"private, no-store, max-age=0",
  "Referrer-Policy":"no-referrer",
  "X-Robots-Tag":"noindex, nofollow, noarchive",
  "X-Content-Type-Options":"nosniff",
  "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
};
function escape(value: unknown) {
  return String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
function page(content: string, status = 200) {
  return new Response(`<!doctype html><html lang="uk"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Документи TimberX</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:6vh 14px;background:#f3f2ef;color:#192336;font:16px/1.5 Arial,sans-serif}
main{max-width:660px;margin:auto;background:white;border-radius:14px;overflow:hidden}
header,footer{background:#192336;color:white;padding:20px 6%}header{font-weight:bold;font-size:23px;border-bottom:4px solid #ed911d}
section{padding:24px 6% 34px}h1{font-size:25px;margin:0}p{color:#595f68}a{color:inherit}
.file{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 0;border-top:1px solid #ddd;text-decoration:none}
span{overflow-wrap:anywhere;min-width:0}small{display:block;color:#595f68}b{color:#a44909;font-size:14px;text-decoration:underline}
footer{font-size:14px}footer a{display:inline-block;margin-right:12px}strong{color:#ffb65f}
</style><main><header>Timber<strong>X</strong></header><section>${content}</section>
<footer>Команда TimberX<br><a href="tel:+380674121310">+38 (067) 412 13 10</a> <a href="mailto:office@timberx.com.ua">office@timberx.com.ua</a></footer></main></html>`,
    {status, headers:{...headers,"content-type":"text/html; charset=utf-8"}});
}
const unavailable = () => page("<h1>Документи недоступні</h1><p>Зверніться до менеджера TimberX за новим посиланням.</p>",410);

export async function GET(request: Request, context: {params: Promise<{token:string}>}) {
  const {token} = await context.params;
  if (!/^[\w-]{24}$/.test(token)) return unavailable();
  try {
    const [bundle] = await selectSupabaseRows({
      table:"lead_events", select:"id,client_id,lead_id,metadata",
      filters:{event_type:"document_bundle","metadata->>token":token}, limit:1,
    });
    if (!bundle?.client_id || !bundle.lead_id) return unavailable();
    const meta = bundle.metadata as {expiresAt:string; files:{id:string}[]};
    const expires = new Date(meta.expiresAt);
    if (!(expires.getTime() > Date.now()) || !Array.isArray(meta.files)) return unavailable();
    const ids = meta.files.map(file => file.id);
    if (!ids.length || !ids.every(id => /^[a-f0-9-]{36}$/i.test(id))) return unavailable();
    const index = new URL(request.url).searchParams.get("file");
    if (index !== null && (!/^\d+$/.test(index) || !ids[Number(index)])) return unavailable();
    const selected = index === null ? ids : [ids[Number(index)]];
    const files = new Map<string,Record<string,unknown>>();
    for (let i=0; i<selected.length; i+=70) {
      const rows = await selectSupabaseRows({
        table:"lead_files", select:"id,file_name,file_size,file_category,storage_bucket,storage_path",
        filters:{client_id:String(bundle.client_id)},
        rawFilters:{id:"in.("+selected.slice(i,i+70).join(",")+")", or:"(lead_id.eq."+bundle.lead_id+",lead_id.is.null)"},
      });
      for (const row of rows) {
        if (shareableCategories.includes(String(row.file_category))) files.set(String(row.id),row);
      }
    }
    if (!files.size) return unavailable();
    if (index !== null) {
      const file = files.get(selected[0]);
      if (!file?.storage_bucket || !file.storage_path) return unavailable();
      const url = await createShortLivedStorageUrl(String(file.storage_bucket),String(file.storage_path));
      if (!url) return unavailable();
      const upstream = await fetch(url,{cache:"no-store"});
      if (!upstream.ok || !upstream.body) return unavailable();
      const name = encodeURIComponent(String(file.file_name)).replace(/['()*]/g, c => "%"+c.charCodeAt(0).toString(16));
      // Only count a complete transfer, never a visit to the list or a HEAD request.
      let bytes = 0;
      const body = upstream.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
        transform(chunk,controller) {
          bytes += chunk.byteLength;
          controller.enqueue(chunk);
        },
        async flush() {
          if (request.method !== "GET" || request.signal.aborted || bytes !== Number(file.file_size) || !bytes) return;
          try {
            const filters = {lead_id:String(bundle.lead_id),client_id:String(bundle.client_id),event_type:"bundle_file_served"};
            const previous = await selectSupabaseRows({table:"lead_events",select:"id",limit:1,
              filters:{...filters,"metadata->>bundleId":String(bundle.id),"metadata->>fileId":String(file.id)}});
            if (!previous.length) await insertSupabaseRow({table:"lead_events",payload:{
              ...filters,channel:"web",metadata:{bundleId:bundle.id,fileId:file.id,name:file.file_name},
            }});
          } catch { console.error("Bundle transfer log unavailable"); }
        },
      }));
      return new Response(body,{headers:{...headers,
        "Content-Type":"application/octet-stream","Content-Disposition":"attachment; filename*=UTF-8''"+name}});
    }
    const rows = ids.map((id,i)=>{
      const file = files.get(id);
      if (!file) return "";
      const size = Number(file.file_size);
      const label = size >= 1048576 ? (size/1048576).toFixed(1)+" МБ" : Math.ceil(size/1024)+" КБ";
      return `<a class="file" href="?file=${i}"><span>${escape(file.file_name)}<small>${label}</small></span><b>Завантажити</b></a>`;
    }).join("");
    const notice = files.size < ids.length ? `<p>Доступно файлів — ${files.size} із ${ids.length}. Зверніться до менеджера TimberX за повним комплектом.</p>` : "";
    return page(`<h1>Ваші документи</h1><p>Доступ до ${expires.toLocaleString("uk-UA",{timeZone:"Europe/Kyiv",dateStyle:"short",timeStyle:"short"})} за Києвом</p>${notice}${rows}`);
  } catch {
    return page("<h1>Спробуйте ще раз за кілька хвилин</h1>",503);
  }
}
