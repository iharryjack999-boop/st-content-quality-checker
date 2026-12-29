const{json,body,timeout,deadline,fail}=require("../lib/util");
const{parseLoose}=require("../lib/json");
const gate=require("../lib/gate");
const URLRE=/(?:https?:\/\/|www\.)[^\s)\]"'<>]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s)\]"'<>]*/gi;
const norm=u=>u.toLowerCase().replace(/^https?:\/\//,"").replace(/^www\./,"").replace(/[.,;:!?)\]]+$/,"").replace(/\/$/,"");
async function ask(p,left,tries=2){
 const{AI_API_KEY,AI_BASE_URL,AI_MODEL,AI_JSON_MODE}=process.env;
 const ms=Math.min(left()-800,26000);if(ms<3000){const e=new Error("timed out");e.name="AbortError";throw e}
 const go=j=>{const b={model:AI_MODEL,temperature:0.7,max_tokens:2000,messages:[{role:"user",content:p}]};if(j)b.response_format={type:"json_object"};if(/gpt-oss/i.test(AI_MODEL))b.reasoning_effort="low";
  return fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(ms),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify(b)})};
 let r=await go(AI_JSON_MODE!=="false");if(r.status===400)r=await go(false);
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
 const raw=d.choices?.[0]?.message?.content||"";try{return parseLoose(raw)}catch(e){if(tries>1&&left()>9000)return ask(p,left,tries-1);throw e}}
// Real search results (with their text) so evidence comes from actual pages, never from the model's imagination
async function findSources(q){
 const tk=process.env.TAVILY_API_KEY,sk=process.env.SERPER_API_KEY;
 try{
  if(tk){const r=await fetch("https://api.tavily.com/search",{method:"POST",signal:timeout(7000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+tk},body:JSON.stringify({query:q.slice(0,380),max_results:5,search_depth:"basic"})});
   if(r.ok)return((await r.json()).results||[]).map(x=>({url:x.url,title:x.title||"",snip:String(x.content||"").slice(0,450)}))}
  else if(sk){const r=await fetch("https://google.serper.dev/search",{method:"POST",signal:timeout(7000),headers:{"Content-Type":"application/json","X-API-KEY":sk},body:JSON.stringify({q:q.slice(0,380),num:5})});
   if(r.ok)return((await r.json()).organic||[]).map(x=>({url:x.link,title:x.title||"",snip:String(x.snippet||"").slice(0,450)}))}
 }catch{}
 return[]}
exports.handler=async e=>{
 const left=deadline(),b=body(e),{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env;
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(500,{error:"AI is not configured. Set AI_API_KEY, AI_BASE_URL and AI_MODEL in Netlify."});
 const problem=String(b.problem||"").slice(0,300),excerpt=String(b.excerpt||"").slice(0,1500),fix=String(b.fix||"").slice(0,600),cat=String(b.category||"").slice(0,60),kw=String(b.keyword||"").slice(0,120),full=String(b.text||"").slice(0,80000);
 if(!problem&&!fix)return json(400,{error:"Nothing to fix."});
 const gt=await gate.begin(e,{kind:"fix"});if(gt.stop)return gt.stop;
 const ix=excerpt?full.indexOf(excerpt.slice(0,40)):-1,s0=ix>2000?ix-2000:0,ctx=full.slice(s0,s0+5000);
 const allowed=new Set(((full+" "+excerpt).match(URLRE)||[]).map(norm));
 let found=[];
 if(/link|url|source|cit|reference|evidence|proof|statistic|data|support|example|verif|credib/i.test(problem+" "+fix)){
  const around=(ix>=0?full.slice(Math.max(0,ix-200),ix+300):excerpt||ctx.slice(0,300)).replace(/\[([^\]]*)\]\([^)]*\)/g,"$1").replace(/\s+/g," ").trim();
  found=await findSources((kw?kw+" ":"")+around);found.forEach(f=>allowed.add(norm(f.url)))}
 const today=new Date().toDateString();
 const prompt=`You are a senior editor. Solve the issue below for the writer. Today's date is ${today}.\nCHECK: ${cat}\nISSUE: ${problem}\nEXCERPT FROM THE CONTENT: ${excerpt||"(none, the issue concerns the content as a whole)"}\nSUGGESTED FIX: ${fix}\n${kw?"TARGET KEYWORD: "+kw+"\n":""}${found.length?"WEB SEARCH RESULTS (real pages found just now). You may cite a page with an inline [title](url) link. State a fact as supported by a page only if its snippet says so:\n"+found.map((f,i)=>"["+(i+1)+"] "+f.title+" | "+f.url+"\n    "+f.snip).join("\n")+"\n":""}\nCONTENT FOR CONTEXT (keep its voice, tone and spelling style, for example British or American English):\n${ctx}\n\nReturn ONLY JSON: {"revised":"...","explanation":"one short sentence on what you changed"}.\nRules:\n- If an excerpt is given, "revised" must be a drop-in replacement for exactly that excerpt: same meaning and facts, fixed as the issue describes, and clearly different wording from the original.\n- If there is no excerpt, "revised" must be ready-to-paste text (one or two short paragraphs, or a short list) that resolves the issue and fits the content.\n- If the issue asks for evidence, a source, data or proof behind a claim or example, the revised text must itself contain that evidence: attribute each factual claim to a specific search result with an inline [title](url) link, using only facts stated in that result's snippet. If no result supports the claim, do not invent support: keep the claim general or present it as a clearly labelled illustration (for example "Imagine a manager who..."), and add a placeholder naming the exact kind of source to add, such as [add source: official announcement of the change].\n- If the content is about the future (after today's date), cite the official announcement or published timeline for what is confirmed and label forecasts as expected or planned. Never present a prediction as a proven result.\n- If the issue is an off-topic or irrelevant section, either rewrite it so it clearly serves the main topic (keeping anything useful), or, if it adds nothing, return revised as "Remove this section." and explain why.\n- Never invent statistics, names, quotes, dates, studies or sources. Where a real fact or source is needed and none was found, write a placeholder such as [add your data or source here].\n- You cannot browse the internet. Never write a web address (URL) unless it already appears in the CONTENT or in the search results above. For a missing link, name the source and use the placeholder [paste the real URL here].\n- Keep any [text](url) links exactly as written.\n- Output plain text only, apart from [text](url) links.`;
 try{
  const o=await ask(prompt,left);let r=String(o.revised||"").trim(),ex=String(o.explanation||"");
  if(!r)throw new Error("The model returned no text. Try again.");
  // Safety net: remove any link that is not in the writer's content or the real search results
  const clean=t=>t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(m,x,u)=>allowed.has(norm(u))?m:x+" [paste the real URL here]").replace(URLRE,u=>allowed.has(norm(u))?u:"[paste the real URL here]"+((u.match(/[.,;:!?]+$/)||[""])[0]));
  r=clean(r);ex=clean(ex);
  if(found.some(f=>r.includes(f.url)))ex=(ex+" Open the cited source and check it says what the text claims before publishing.").trim();
  const quota=await gt.commit(null);
  return json(200,{revised:r,explanation:ex,quota})
 }catch(err){return fail(err,"Could not write the fix: ")}};
