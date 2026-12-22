import{getStore}from"@netlify/blobs";
import{validId}from"../lib/sanitize.mjs";
const H={"Content-Type":"application/json"};
const out=(c,o,h)=>new Response(JSON.stringify(o),{status:c,headers:{...H,...h}});
export default async req=>{
 const id=new URL(req.url).searchParams.get("id");
 if(!validId(id))return out(400,{error:"Invalid link."});
 try{
  const rep=await getStore("shared-reports").get(id,{type:"json"});
  if(!rep)return out(404,{error:"This report was not found."});
  return out(200,rep,{"Cache-Control":"public, max-age=300"})
 }catch(e){return out(500,{error:"Could not load the report."})}};
