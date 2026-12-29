const{json,body,timeout,blocked}=require("../lib/util");
const dec=s=>s.replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#0?39;|&rsquo;|&lsquo;/g,"'").replace(/&#x([0-9a-f]+);/gi,(m,n)=>String.fromCharCode(parseInt(n,16))).replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(n));
const words=t=>String(t).toLowerCase().match(/[a-z0-9]{3,}/g)||[];
// Typical site-wide footer headings (checked only after the FAQ section or after half of the page)
const FOOT=/^(#{1,6} )?(previous (article|post|blog|story)|next (article|post|blog|story)|older posts|newer posts|leave a (comment|reply)|back to (the )?(blog|top)|quick links|our services|get free consultancy|check (ai|your paper)|got stuck|need help with|latest (posts|blogs?|articles|news)|place your order|useful links|important links|follow us|contact us|get in touch|subscribe to|newsletter|related (posts|articles|blogs?|reads?)|you (may|might) also like|recommended (reads|posts|articles)|latest (posts|blogs?|articles)|share (this|on)|©|copyright|all rights reserved|privacy policy|terms (of|and) (service|use|conditions))/i;
const NOISE=/^(share( this)?( post| article)?:?|was this (article|post) helpful\??|follow:?|table of contents|\W*yes\W*no\W*)\W*$/i;
const nwords=l=>l.split(/\s+/).filter(Boolean).length;
const linkish=l=>!l||/^\[.*\]\(.*\)$/.test(l)||nwords(l)<7;
function tidy(text,title){
 let lines=text.split("\n").map(l=>l.trim()).map(l=>{
  if(/^#{1,6} /.test(l))return l.replace(/\s*[+\u2212\u2013\u25BE\u25B8\u203A\u00BB]+$/,"");
  // accordion or contents titles ending in a +/- icon (for example "Wrap Up+") are section headings
  if(!l.startsWith("[")&&nwords(l)>=2&&nwords(l)<=14&&/[+\u2212]$/.test(l)&&!/\d\+$/.test(l)&&!/[.!]\s*[+\u2212]$/.test(l))return "## "+l.slice(0,-1).trim();
  return l}).filter(l=>!NOISE.test(l.replace(/^#{1,6} /,"")));
 // Start at the article's own title: the H1 that matches the page title. This drops site-wide hero banners above it.
 const tw=new Set(words(title));let start=-1,top=0;
 lines.forEach((l,i)=>{const m=l.match(/^# (.+)/);if(!m)return;const w=words(m[1]);if(w.length<3)return;const sc=w.filter(x=>tw.has(x)).length/w.length;if(sc>top&&sc>=0.6){top=sc;start=i}});
 if(start>0)lines=lines.slice(start);
 // End before site-wide footer blocks (latest posts, calls to action, link lists, copyright). FAQ content is kept.
 let faq=-1;lines.forEach((l,i)=>{if(/^#{1,6} .*(faq|frequently asked)/i.test(l))faq=i});
 const total=nwords(lines.join(" "));let before=0;
 for(let i=0;i<lines.length;i++){
  const pl=lines[i].replace(/\[([^\]]*)\]\([^)]*\)/g,"$1");
  if(i>faq&&before>=120&&nwords(pl)<=8&&FOOT.test(pl)){
   const rest=lines.slice(i),ne=rest.filter(Boolean);
   if(nwords(rest.join(" "))<=Math.max(80,0.25*total)||(ne.length>=4&&ne.filter(linkish).length/ne.length>=0.7)){lines=lines.slice(0,i);break}}
  before+=nwords(lines[i])}
 return lines.join("\n").replace(/\n{3,}/g,"\n\n").trim()}
const wc=t=>(String(t).match(/\S+/g)||[]).length;
const clean=h=>h.replace(/<head[\s\S]*?<\/head>/i,"").replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe)[\s\S]*?<\/\1>/gi,"");
// HTML fragment to plain text. Links stay as [text](url) and headings keep their level as # marks.
function toText(h,cur){
 h=h.replace(/<a\s[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,(m,href,inner)=>{
  const t=inner.replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();let u2;
  try{u2=new URL(href.replace(/&amp;/g,"&"),cur).href}catch{return t}
  return t&&/^https?:/.test(u2)?"["+t+"]("+u2+")":t});
 h=h.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi,(m,l,inner)=>"\n\n"+"#".repeat(+l)+" "+inner.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()+"\n\n");
 h=h.replace(/<\/?(p|div|li|tr|section|blockquote|ul|ol|table|button|summary|details|article|header|footer|figure|figcaption|form|label|dt|dd|nav|aside|main|br)\b[^>]*>/gi,"\n");
 return dec(h.replace(/<[^>]+>/g,"")).replace(/[ \t]+/g," ").replace(/\n\s*\n+/g,"\n\n").trim()}
// Pages that load their text with JavaScript often still carry the article inside embedded JSON
function embedded(raw){
 let best=null;
 const walk=(v,key)=>{
  if(typeof v==="string"){
   if(key==="articleBody"&&v.length>400&&(!best||v.length>best.v.length))best={v,html:false};
   else if(v.length>800&&/<(p|h[1-6]|li)\b/i.test(v)&&(!best||v.length>best.v.length))best={v,html:true}}
  else if(v&&typeof v==="object")for(const k in v)walk(v[k],k)};
 for(const m of raw.matchAll(/<script[^>]*(?:application\/ld\+json|__NEXT_DATA__|application\/json)[^>]*>([\s\S]*?)<\/script>/gi)){try{walk(JSON.parse(m[1]))}catch{}}
 return best}
exports.handler=async e=>{
 const gt=await require("../lib/gate").begin(e,{kind:"free"});if(gt.stop)return gt.stop;
 const{url}=body(e);let u;
 try{u=new URL(url);if(!/^https?:$/.test(u.protocol)||blocked(u.hostname))throw 0}catch{return json(400,{error:"Enter a valid public http(s) URL."})}
 try{
  let r,cur=u;
  for(let i=0;i<4;i++){
   r=await fetch(cur,{redirect:"manual",signal:timeout(8000),headers:{"User-Agent":"Mozilla/5.0 (compatible; ContentQualityChecker/1.0)",Accept:"text/html,*/*"}});
   const loc=r.headers.get("location");
   if(r.status>=300&&r.status<400&&loc){cur=new URL(loc,cur);if(blocked(cur.hostname))return json(400,{error:"Redirect to a blocked address."});continue}
   break}
  if(!r.ok)return json(502,{error:"The page returned status "+r.status+(r.status===403||r.status===401?" (it may block automated readers)":"")+". Paste the text instead.",retryable:false});
  const raw=(await r.text()).slice(0,3e6);
  const title=dec((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||["",""])[1]).trim();
  const base=clean(raw);
  // Try several ways of finding the article and use the first one that gives enough text
  const best=[...base.matchAll(/<(article|main)[\s\S]*?<\/\1>/gi)].map(m=>m[0]).sort((a,b)=>b.length-a.length)[0];
  const page=tidy(toText(base,cur),title);
  const art=best&&best.replace(/<[^>]+>/g,"").length>800?tidy(toText(best,cur),title):"";
  let text="",source="";
  if(wc(art)>=100&&(wc(art)>=0.5*wc(page)||wc(page)<300)){text=art;source="article"}
  else if(wc(page)>=100){text=page;source="page"}
  else{
   const whole=toText(base,cur);
   const emb=embedded(raw),embText=emb?tidy(emb.html?toText(emb.v,cur):emb.v,title):"";
   if(wc(embText)>=100){text=embText;source="embedded data"}
   else if(wc(whole)>=100){text=whole;source="whole page"}
   else{text=[art,page,whole,embText].sort((a,b)=>wc(b)-wc(a))[0]||"";source="too little text"}}
  return json(200,{title,text:text.slice(0,60000),source,words:wc(text)})
 }catch(err){return json(502,{error:"Could not fetch the page ("+(err.name==="AbortError"?"timed out":err.message)+"). Paste the text instead.",retryable:err.name==="AbortError"})}};
