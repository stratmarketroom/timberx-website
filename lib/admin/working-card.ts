type Contact = {id:string;type:string;value:string;label:string|null;isPrimary:boolean};

export function contactKey(type:string,value:string) {
  const clean=value.trim().toLowerCase();
  return type+":"+ (type==="telegram"?clean.replace(/^@/,""):["phone","whatsapp","viber"].includes(type)?clean.replace(/\D/g,""):clean);
}

export function contactTitle(label:string|null) {
  return (label??"").replace(/^(телефон|email|viber|telegram|whatsapp)(?: з Leeloo|:\s*|$)/i,"").trim();
}

export function primaryConflicts(contacts:Contact[]) {
  const counts=new Map<string,number>();
  for (const c of contacts) if(c.isPrimary) counts.set(c.type,(counts.get(c.type)??0)+1);
  return new Set([...counts].filter(([,n])=>n>1).map(([type])=>type));
}

export function bundleMembers(metadata: Record<string,unknown>) {
  return Array.isArray(metadata.files) ? metadata.files.filter((f):f is {id:string;name:string}=>
    typeof f?.id==="string" && typeof f?.name==="string") : [];
}

export function protectedFiles(shares:Record<string,unknown>[],bundles:Record<string,unknown>[],now=Date.now()) {
  const result:Record<string,{links:number;bundles:number}>={};
  function mark(id:unknown,key:"links"|"bundles") {
    if(typeof id!=="string" || !/^[a-f0-9-]{36}$/i.test(id)) return;
    (result[id]??={links:0,bundles:0})[key]++;
  }
  for(const s of shares) if(!s.revoked_at && Date.parse(String(s.expires_at))>now) mark(s.file_id,"links");
  for(const b of bundles) {
    const m=b.metadata as Record<string,unknown>|null;
    if(b.event_type!=="document_bundle" || !m || !(Date.parse(String(m.expiresAt))>now)) continue;
    for(const f of bundleMembers(m)) mark(f.id,"bundles");
  }
  return result;
}
