"use strict";
const {randomBytes,timingSafeEqual}=require("node:crypto");
const {cleanHandle,isDid}=require("../extension/bluesky.js");
const token=()=>randomBytes(32).toString("base64url");
const equal=(a,b)=>typeof a==="string"&&typeof b==="string"&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
function createHostedOAuth({oauth,sessions,clock=Date.now,maxPending=100}){
 const pending=new Map(),ttl=600000;
 const cookie="__Host-mv_oauth";
 const clear=cookie+"=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0";
 return async(req,res)=>{
  const url=new URL(req.url,"https://placeholder.invalid");
  if(!["/oauth/start","/oauth/callback"].includes(url.pathname))return false;
  const send=(code,body)=>{res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(body));return true;};
  for(const [k,v] of pending)if(clock()-v.created>=ttl)pending.delete(k);
  if(url.pathname==="/oauth/start"){
   if(req.headers["sec-fetch-site"]&&!["same-origin","none"].includes(req.headers["sec-fetch-site"]))return send(403,{error:"Foreign login initiation"});
   if(pending.size>=maxPending)return send(429,{error:"Too many pending logins"});
   const browser=token(),state=token();
   try{
    const handle=cleanHandle(url.searchParams.get("handle"));
    pending.set(browser,{state,created:clock()});
    const dest=new URL(String(await oauth.authorize(handle,{state})));
    if(dest.protocol!=="https:"||dest.username||dest.password)throw Error("Invalid redirect");
    res.writeHead(302,{Location:dest.toString(),"Set-Cookie":cookie+"="+browser+"; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600"});res.end();return true;
   }catch{pending.delete(browser);return send(400,{error:"Unable to initiate login"});}
  }
  res.setHeader("Set-Cookie",clear);
  const matches=String(req.headers.cookie||"").split(";").map(x=>x.trim()).filter(x=>x.startsWith(cookie+"="));
  const browser=matches.length===1?matches[0].slice(cookie.length+1):null;
  const entry=pending.get(browser);
  if(!entry)return send(403,{error:"Login expired"});
  pending.delete(browser);
  // The SDK validates protocol state (including PAR); its returned application state binds this browser.
  if(url.searchParams.getAll("state").length!==1||!url.searchParams.get("state"))return send(403,{error:"Invalid login state"});
  try{
   const {session,state}=await oauth.callback(url.searchParams);
   if(!equal(entry.state,state)||!isDid(session?.did))return send(403,{error:"Identity verification failed"});
   const issued=await sessions.issue(session.did);
   res.setHeader("Set-Cookie",[clear,issued.cookie]);
   res.writeHead(303,{Location:"/"});res.end();return true;
  }catch{return send(400,{error:"Login could not be completed"});}
 };
}
module.exports={createHostedOAuth};
