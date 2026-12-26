// Tolerant JSON reader for AI replies: fixes unescaped quotes, raw line breaks, trailing commas and cut-off output
function repair(s){
 let out="",inStr=false,esc=false;const stack=[];
 for(let i=0;i<s.length;i++){const c=s[i];
  if(inStr){
   if(esc){out+=c;esc=false;continue}
   if(c==="\\"){out+=c;esc=true;continue}
   if(c==='"'){
    let j=i+1;while(j<s.length&&/\s/.test(s[j]))j++;
    let close=j>=s.length||s[j]==="}"||s[j]==="]"||s[j]===":";
    if(!close&&s[j]===","){let k=j+1;while(k<s.length&&/\s/.test(s[k]))k++;close=k>=s.length||'"{[]}'.includes(s[k])}
    if(close){inStr=false;out+=c}else out+='\\"';
    continue}
   if(c==="\n"){out+="\\n";continue}
   if(c==="\r")continue;
   if(c==="\t"){out+="\\t";continue}
   out+=c;continue}
  if(c==='"'){inStr=true;out+=c;continue}
  if(c==="{")stack.push("}");else if(c==="[")stack.push("]");else if(c==="}"||c==="]")stack.pop();
  out+=c}
 if(inStr)out+='"';
 out=out.replace(/,\s*$/,"");
 while(stack.length)out+=stack.pop();
 return out.replace(/,\s*([}\]])/g,"$1")}
exports.parseLoose=raw=>{
 let s=String(raw||"");const a=s.indexOf("{");
 if(a<0)throw new Error("The model did not return JSON");
 s=s.slice(a);const b=s.lastIndexOf("}");
 try{if(b>=0)return JSON.parse(s.slice(0,b+1))}catch{}
 try{return JSON.parse(repair(s))}catch{}
 throw new Error("The model returned malformed JSON")};
