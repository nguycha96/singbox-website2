import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.1";
// TEST-ONLY endpoint. Proof of possession of a high-entropy test card code
// authorizes its simulated use. Never accepts or processes production cards.
const origins = new Set(["https://nguycha96.github.io"]);
Deno.serve(async (req:Request) => {
 const origin=req.headers.get("origin")||"";
 const headers:Record<string,string>={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Vary":"Origin","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
 if(origins.has(origin))headers["Access-Control-Allow-Origin"]=origin;
 const reply=(status:number,body:Record<string,unknown>)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply(403,{error:"not_allowed"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{error:"invalid"});
 try{
  if(Number(req.headers.get("content-length")||0)>2048)return reply(413,{error:"invalid"});
  const raw=await req.text();if(raw.length>2048)return reply(413,{error:"invalid"});
  const b=JSON.parse(raw);
  if(!b||typeof b.code!=="string"||b.code.length>60)return reply(400,{error:"invalid"});
  const code=b.code.trim().toUpperCase().replace(/[-\s]/g,"");
  if(!/^SB[0-9A-F]{24}$/.test(code)||!["quote","consume"].includes(b.action))return reply(400,{error:"invalid"});
  if(b.action==="consume"&&(!Number.isInteger(b.units)||b.units<1||b.units>1000000||typeof b.request_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.request_id)))return reply(400,{error:"invalid"});
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return reply(503,{error:"unavailable"});
  const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await client.rpc("singbox_gift_card_test_operation",{p_code:code,p_action:b.action,p_units:b.action==="consume"?b.units:null,p_request:b.action==="consume"?b.request_id:null});
  if(error)return reply(503,{error:"unavailable"});
  if(!data||data.is_test!==true)return reply(200,{ok:false,error:"unusable"});
  return reply(200,{ok:true,...data});
 }catch{return reply(400,{error:"invalid"});}
});
