const{json,body,timeout,deadline,fail}=require("../lib/util");
const{parseLoose}=require("../lib/json");
const gate=require("../lib/gate");
const K={relevance:"every section, heading and paragraph serves the main topic and search intent; flag off-topic sections, tangents, filler and unrelated promotion (quote the heading or opening words)",value:"solves the reader's need, matches search intent, goes beyond the obvious",originality:"fresh angle, own insight and voice, not generic or AI-sounding",readiness:"structure, headings, intro, conclusion, flow, formatting, ready to publish",grammar:"spelling, grammar, punctuation, awkward phrasing",eeat:"experience, expertise, authority, first-hand evidence, author credentials, citations",trust:"accuracy, sources, balanced claims, no exaggeration, transparency",info:"specific facts, data, examples, depth versus filler"};
const ALIAS=[["info",/valuable|information|info/],["eeat",/eeat|eat|experience|expertise|authorit/],["originality",/origin/],["relevance",/relevan|focus|topic/],["readiness",/read/],["grammar",/grammar|spelling/],["trust",/trust/],["value",/value/]];
const keyOf=n=>{const s=String(n||"").toLowerCase().replace(/[^a-z]/g,"");const a=ALIAS.find(([,re])=>re.test(s));return a&&a[0]};
function prepare(text,wc,max=11000){
 if(text.length<=max)return{body:text,note:""};
 let lines=text.split("\n");if(lines.length<8)lines=text.split(/(?<=[.!?])\s+/);
 const head=[],tail=[];let h=0,t=0,i=0,j=lines.length-1;
 for(;i<lines.length&&h+lines[i].length<4200;i++){head.push(lines[i]);h+=lines[i].length+1}
 for(;j>=i&&t+lines[j].length<3300;j--){tail.unshift(lines[j]);t+=lines[j].length+1}
 const rest=lines.slice(i,j+1).filter(l=>l.trim());let cap=110,mid;
 do{mid=rest.map(l=>l.length>cap?l.slice(0,cap).replace(/\s+\S*$/,"")+" ...":l);cap-=15}while(mid.join("\n").length>5000&&cap>35);
 return{body:head.join("\n")+"\n\n[CONDENSED MIDDLE: each paragraph below is shortened to its opening words, for structure only]\n"+mid.join("\n")+"\n[END OF CONDENSED MIDDLE]\n\n"+tail.join("\n"),
  note:"The full content has "+wc+" words. To fit, the start and the end are given in full and the middle is condensed. Never report unfinished sentences, cut-off text, missing sections or grammar problems in or next to the condensed middle, and never mention the shortening."}}
function prompt(keys,text,keyword,note){
 const tpl=`{"categories":{${keys.map(k=>`"${k}":{"score":0,"summary":"","issues":[{"problem":"","excerpt":"","fix":""}]}`).join(",")}},"verdict":""}`;
 return `You are a strict senior content editor and SEO auditor. Score the CONTENT from 0 to 100 on EVERY key below. Be honest, do not inflate scores.\nToday\'s date is ${new Date().toDateString()}. Your own knowledge may be older than the content, so never call a claim false or unsourced just because you do not recognise it: judge only whether the content supports it. Judge evidence fairly: a claim or example with an inline link, or a named and dated source, counts as evidenced, and a clearly labelled hypothetical illustration needs no evidence. For content about the future (anything after today\'s date, such as upcoming changes, plans or predictions), never ask for proof of outcomes that cannot exist yet; instead check that confirmed facts are tied to an official announcement or published timeline and that forecasts are clearly labelled as expected or planned. Scope: judge only the article itself, from its title to the end of its last section (an FAQ section counts as part of the article). Never report issues in anything that is not the article: site-wide banners and hero sections, trust badges (such as "Trusted by 12.5K+ customers"), navigation, a table of contents list, share buttons, "was this helpful" widgets, author bio boxes, latest-posts lists, banners selling other services, sign-up forms, cookie notices, footers, contact details and related posts. Heading levels appear as markdown marks (# is H1, ## is H2): judge heading structure only from those marks, for example a skipped level or several H1s, never suggest changing a heading to a level it already has, and if there are no # marks do not comment on heading levels or styles. If the article is a brand's own blog, a call to action or a few mentions of the brand are normal: do not ask for disclaimers and do not flag promotion, and flag a superlative such as "#1" or "best" only when the article body states it as fact without proof, suggesting proof or softer wording.\n${keys.map(k=>`- ${k}: ${K[k]}`).join("\n")}\nReturn ONLY valid JSON in exactly this shape, using exactly these key names and including ALL of them: ${tpl}\nRules: inside every string value use single quotes for any quoted words, never double quotes, and no line breaks; a closing section under any heading such as Conclusion, Final thoughts, Wrap Up, Wrapping up, Summary, Key takeaways, To sum up or Bringing Everything Together (even when a symbol such as + follows it) counts as a conclusion, so never ask for a conclusion when such a section exists (an FAQ after it is fine); hyperlinks appear in the content as [anchor text](url), so treat them as existing links, never report a source as unlinked when a link is present, and ignore URLs when checking grammar; score is an integer; summary is one sentence; max 3 issues per key; each issue has a short problem, a short exact quote from the content (or empty), and a specific actionable fix; use an empty issues list if there are no problems; verdict is one sentence.\n${keyword?"Target keyword: "+keyword+"\n":""}\n${note?note+"\n":""}\nCONTENT:\n${text}`}
async function ask(p,left,tries=2){
 const{AI_API_KEY,AI_BASE_URL,AI_MODEL,AI_JSON_MODE}=process.env;
 const ms=Math.min(left()-800,26000);if(ms<3000){const e=new Error("timed out");e.name="AbortError";throw e}
 const go=async j=>{const b={model:AI_MODEL,temperature:0.2,max_tokens:3000,messages:[{role:"user",content:p}]};if(j)b.response_format={type:"json_object"};
  if(/gpt-oss/i.test(AI_MODEL))b.reasoning_effort="low"; // keeps reasoning models fast and leaves room for the answer
  
  return fetch(AI_BASE_URL.replace(/\/$/,"")+"/chat/completions",{method:"POST",signal:timeout(ms),headers:{"Content-Type":"application/json",Authorization:"Bearer "+AI_API_KEY},body:JSON.stringify(b)})};
 let useJson=AI_JSON_MODE!=="false",r=await go(useJson);
 if(r.status===400&&useJson)r=await go(false); // provider/model without JSON mode
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"AI error "+r.status);
 const raw=d.choices?.[0]?.message?.content||"";
 try{return parseLoose(raw)}catch(e){if(tries>1&&left()>9000)return ask(p,left,tries-1);throw e}}
function normalise(o,into){
 const src=(o&&o.categories)||o||{};
 const entries=Array.isArray(src)?src.map(c=>[c&&(c.key||c.name||c.category),c]):Object.entries(src);
 for(const[n,c]of entries){const k=keyOf(n);if(!k||!c||typeof c!=="object")continue;
  const sc=Math.round(parseFloat(c.score));
  into[k]={score:isNaN(sc)?null:Math.max(0,Math.min(100,sc)),summary:String(c.summary||""),
   issues:(Array.isArray(c.issues)?c.issues:[]).slice(0,3).map(i=>({problem:String(i.problem||i.issue||""),excerpt:String(i.excerpt||""),fix:String(i.fix||i.solution||"")})).filter(i=>i.problem||i.fix)}}}
exports.handler=async e=>{
 const left=deadline(),{text="",keyword=""}=body(e);const{AI_API_KEY,AI_BASE_URL,AI_MODEL}=process.env;
 if(!AI_API_KEY||!AI_BASE_URL||!AI_MODEL)return json(500,{error:"AI is not configured. Set AI_API_KEY, AI_BASE_URL and AI_MODEL in Netlify."});
 if(text.trim().split(/\s+/).length<100)return json(400,{error:"Need at least 100 words."});
 const gt=await gate.begin(e,{kind:"check",parts:[text,keyword]});if(gt.stop)return gt.stop;
 const wc=text.trim().split(/\s+/).length,{body:t,note}=prepare(text,wc),all=Object.keys(K),cats={};let verdict="";
 try{
  const o=await ask(prompt(all,t,keyword,note),left);verdict=String((o&&o.verdict)||"");normalise(o,cats);
  const missing=all.filter(k=>!cats[k]||cats[k].score===null);
  if(missing.length&&left()>8000){try{normalise(await ask(prompt(missing,t,keyword,note),left),cats)}catch{}}
  if(!Object.keys(cats).length)throw new Error("The model returned no usable scores. Try a larger model.");
  const result={categories:cats,verdict},quota=await gt.commit(result);
  return json(200,{...result,quota})
 }catch(err){return fail(err,"AI analysis failed: ")}};
