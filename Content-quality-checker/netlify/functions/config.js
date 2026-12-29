const{json}=require("../lib/util");
// Public settings for the page. The client ID, API key and project number are meant to be public (Google restricts them by website address).
exports.handler=async()=>{
 const e=k=>String(process.env[k]||"").trim(),n=(k,d)=>{const v=parseInt(e(k),10);return Number.isFinite(v)?v:d};
 return json(200,{googleClientId:e("GOOGLE_CLIENT_ID"),googleApiKey:e("GOOGLE_API_KEY"),googleAppId:e("GOOGLE_APP_ID"),
  limits:{checks:n("DAILY_CHECKS",6),fixes:n("DAILY_FIXES",25)}})};
