import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.1";
// This endpoint authenticates a new user with the employer's high-entropy,
// single-use invitation. No service credentials or raw invite hashes are exposed.
const origins = new Set(["https://nguycha96.github.io", "https://singbox.fi", "https://www.singbox.fi"]);
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const headers: Record<string,string> = {
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store", "Vary":"Origin",
    "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS"
  };
  if (origins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});
  if (origin && !origins.has(origin)) return reply(403,{error:"Tuntematon sivusto."});
  if (req.method==="OPTIONS") return new Response(null,{status:204,headers});
  if (req.method!=="POST") return reply(405,{error:"Virheellinen pyyntö."});
  let reservation: {id:number;nonce:string;email:string;existing_account?:boolean}|null=null;
  const url=Deno.env.get("SUPABASE_URL"), secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!secret)return reply(503,{error:"Tunnusten aktivointi ei ole juuri nyt käytettävissä."});
  const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const release=async()=>{if(reservation?.id&&reservation.nonce)await admin.rpc("singbox_workforce_release_invite",{p_id:reservation.id,p_nonce:reservation.nonce});};
  try {
    const raw=await req.text();if(raw.length>8192)return reply(413,{error:"Pyyntö on liian pitkä."});
    let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:"Virheellinen pyyntö."});}
    if(!body||typeof body.email!=="string"||typeof body.code!=="string"||typeof body.password!=="string")return reply(400,{error:"Täytä kaikki kentät."});
    const email=body.email.trim().toLowerCase(),code=body.code.trim().toLowerCase(),password=body.password;
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^[0-9a-f]{36}$/.test(code)||password.length<10||password.length>128)
      return reply(400,{error:"Tarkista sähköposti, kutsukoodi ja salasana (10–128 merkkiä)."});
    const reserved=await admin.rpc("singbox_workforce_reserve_invite",{p_email:email,p_code:code});
    if(reserved.error||!reserved.data)return reply(403,{error:"Kutsu ei kelpaa, on vanhentunut tai sitä käsitellään parhaillaan."});
    if(reserved.data.existing_account)return reply(409,{error:"Sähköpostilla on jo tunnus. Kirjaudu sisään ja liitä kutsukoodi.",existing_account:true});
    reservation=reserved.data;
    const created=await admin.auth.admin.createUser({email:reservation!.email,password,email_confirm:true});
    if(created.error||!created.data.user){
      await release();
      return reply(400,{error:"Tunnuksen luominen ei onnistunut. Tarkista salasanan vaatimukset. Jos tunnus on jo olemassa, kirjaudu sisään ja liitä kutsukoodi."});
    }
    const result=await admin.rpc("singbox_workforce_finalize_invite",{p_id:reservation!.id,p_nonce:reservation!.nonce,p_user:created.data.user.id});
    if(result.error||result.data!==true){
      await release();
      return reply(409,{error:"Tunnus luotiin, mutta kutsun liittäminen jäi kesken. Kirjaudu valitsemallasi salasanalla ja liitä kutsukoodi.",existing_account:true});
    }
    return reply(200,{ok:true});
  }catch{
    try{await release();}catch{/* claim lease expires automatically */}
    return reply(500,{error:"Aktivointi keskeytyi. Yritä uudelleen tai kirjaudu sisään, jos tunnus jo luotiin."});
  }
});
