// Rebuilds a report from scratch with only known fields and length limits (never stores raw input)
const KEYS=["value","relevance","originality","readiness","grammar","uniqueness","eeat","trust","info"];
const str=(v,n)=>String(v==null?"":v).slice(0,n);
const num=v=>{const n=Math.round(+v);return isNaN(n)?null:Math.max(0,Math.min(100,n))};
export function cleanReport(r){
 if(!r||typeof r!=="object"||!r.categories||typeof r.categories!=="object")return null;
 const c={};
 for(const k of KEYS){const x=r.categories[k];if(!x||typeof x!=="object")continue;
  c[k]={score:num(x.score),summary:str(x.summary,400),issues:(Array.isArray(x.issues)?x.issues:[]).slice(0,3).map(i=>({problem:str(i&&i.problem,200),excerpt:str(i&&i.excerpt,200),fix:str(i&&i.fix,400)}))}}
 if(!Object.keys(c).length)return null;
 return{o:num(r.o),categories:c,verdict:str(r.verdict,300),
  sources:(Array.isArray(r.sources)?r.sources:[]).slice(0,4).filter(s=>s&&/^https?:\/\//i.test(String(s.url))).map(s=>({url:str(s.url,300),title:str(s.title,100)})),
  date:new Date().toISOString().slice(0,10)}}
const ALPHA="abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newId=()=>{const a=new Uint8Array(10);crypto.getRandomValues(a);return Array.from(a,b=>ALPHA[b%ALPHA.length]).join("")};
export const validId=id=>/^[A-Za-z0-9]{8,16}$/.test(String(id||""));
