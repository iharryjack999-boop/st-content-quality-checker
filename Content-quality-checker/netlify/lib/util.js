const net=require("net");
exports.json=(c,o)=>({statusCode:c,headers:{"Content-Type":"application/json"},body:JSON.stringify(o)});
exports.body=e=>{try{return JSON.parse(e.body||"{}")}catch{return{}}};
exports.timeout=ms=>{const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal};
// Blocks localhost and private network addresses (basic SSRF protection)
exports.blocked=h=>{h=h.toLowerCase().replace(/^\[|\]$/g,"");
 if(h==="localhost"||h.endsWith(".local")||h.endsWith(".internal"))return true;
 if(net.isIPv4(h)){const[a,b]=h.split(".").map(Number);return a===0||a===10||a===127||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)}
 return net.isIPv6(h)};

// Time budget for a function call (stays safely under Netlify's limit)
exports.deadline=()=>{const end=Date.now()+(+process.env.FN_BUDGET_MS||24000);return()=>end-Date.now()};
// Error reply that tells the page whether (and when) to retry automatically
exports.fail=(err,prefix)=>{
 const msg=String((err&&err.message)||err),timedOut=err&&err.name==="AbortError";
 const config=/api key|invalid_api_key|incorrect|does not exist|not have access|permission|not configured/i.test(msg);
 const m=/try again in\s+(?:(\d+(?:\.\d+)?)\s*m(?!s))?\s*(?:(\d+(?:\.\d+)?)\s*(ms|s))?/i.exec(msg);let ra=0;
 if(m)ra=(m[1]?parseFloat(m[1])*60:0)+(m[2]?(String(m[3]).toLowerCase()==="ms"?parseFloat(m[2])/1000:parseFloat(m[2])):0);
 return exports.json(502,{error:prefix+(timedOut?"the AI took too long to answer.":msg),retryable:!config&&ra<=30,retryAfter:Math.min(10,ra)})};
