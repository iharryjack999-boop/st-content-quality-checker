import{getStore}from"@netlify/blobs";
import{cleanReport,newId}from"../lib/sanitize.mjs";
import gate from"../lib/gate.js";
const H={"Content-Type":"application/json"};
const out=(c,o)=>new Response(JSON.stringify(o),{status:c,headers:H});
export default async req=>{
 if(req.method!=="POST")return out(405,{error:"POST only"});
 const gt=await gate.begin(req,{kind:"free"});if(gt.stop)return new Response(gt.stop.body,{status:gt.stop.statusCode,headers:H});
 try{
  const raw=await req.text();if(raw.length>80000)return out(413,{error:"Report is too large to share."});
  const rep=cleanReport(JSON.parse(raw).report);if(!rep)return out(400,{error:"Nothing to share."});
  const id=newId();await getStore("shared-reports").setJSON(id,rep);
  return out(200,{id})
 }catch(e){return out(500,{error:"Could not save the report: "+e.message})}};
