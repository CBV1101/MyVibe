"use strict";
const http=require("node:http");
function createHostedAPI({origin,sessions,repository,analyze=null,oauthFlow=null,billing=null,webhook=null,limit=20,proLimit=100,maxConcurrent=4}){
 const parsed=new URL(origin);
 if(parsed.protocol!=="https:"||parsed.origin!==origin||parsed.username||parsed.password)throw Error("Exact HTTPS origin required");
 if(!Number.isSafeInteger(limit)||limit<1||!Number.isSafeInteger(proLimit)||proLimit<limit||proLimit>1000000||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1)throw Error("Invalid limits");
 const grants=require("./extension-grants.js").createExtensionGrants();
 const credentials=require("./extension-credentials.js").createExtensionCredentials();
 const allowance=account=>billing?repository.consumePlan(account,limit,proLimit):repository.consume(account,limit);
 let active=0;
 return http.createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'");
  res.setHeader("Referrer-Policy","no-referrer");
  const send=(status,body)=>{res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(body));};
  try{
   if(req.headers.host!==parsed.host)return send(421,{error:"Invalid host"});
   if(req.method==="POST"&&req.url==="/v1/billing/webhook"){
    if(!webhook)return send(404,{error:"Not found"});
    if(req.headers.cookie||!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))return send(400,{error:"Invalid webhook request"});
    if(active>=maxConcurrent)return send(503,{error:"Service busy"});
    active++;try{
     let size=0;const chunks=[];
     for await(const chunk of req){size+=chunk.length;if(size>262144){res.writeHead(413,{"Connection":"close"});res.end();return;}chunks.push(chunk);}
     let event;try{event=webhook.verify(Buffer.concat(chunks),req.headers["stripe-signature"]);}catch{return send(400,{error:"Invalid signature or event"});}
     await webhook.reconcile(event);
     return send(200,{received:true});
    }finally{active--;}
   }
   if(req.method==="GET"&&req.url==="/oauth/client.json")return send(200,require("./hosted-metadata.js").metadata(origin));
   if(req.url==="/health"&&req.method==="GET")return send(200,{ok:true,publicBadges:false});
   if(req.method==="GET"&&["/","/hosted-ui.js","/archive.js","/tone.js","/history.js","/trends.js"].includes(req.url)){
    const js=req.url.endsWith(".js");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    res.writeHead(200,{"Content-Type":js?"text/javascript; charset=utf-8":"text/html; charset=utf-8"});
    return res.end(require("node:fs").readFileSync(require("node:path").join(__dirname,js?(req.url==="/hosted-ui.js"?"hosted-ui.js":"../extension/"+req.url.slice(1)):"hosted.html")));
   }
   if(oauthFlow&&req.method==="GET"&&await oauthFlow(req,res))return;
   const exchange=req.method==="POST"&&req.url==="/v1/extension/exchange";
   const extensionAI=req.method==="POST"&&req.url==="/v1/extension/analyze";
   if(exchange||extensionAI){
    if(req.headers.cookie||!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))return send(403,{error:"Cookie-free JSON required"});
    if(req.headers.origin&&!/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin))return send(403,{error:"Unsupported origin"});
    let size=0;const chunks=[];
    for await(const chunk of req){size+=chunk.length;if(size>20000){res.writeHead(413,{"Connection":"close"});res.end();return;}chunks.push(chunk);}
    let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return send(400,{error:"Invalid JSON"});}
    if(exchange){const accountId=grants.redeem(body?.code,body?.verifier);if(!accountId)return send(401,{error:"Invalid pairing"});const credential=credentials.issue(accountId);return credential?send(200,{credential,expiresIn:900}):send(429,{error:"Credential capacity reached"});}
    const bearer=String(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    const accountId=credentials.authenticate(bearer);
    if(!accountId)return send(401,{error:"Authentication required"});
    if(!analyze)return send(503,{error:"AI unavailable"});
    if(body?.consent!==true||typeof body.text!=="string"||!body.text.trim()||body.text.length>3000||typeof(body.context??"")!=="string"||(body.context??"").length>1500)return send(400,{error:"Explicit consent and valid draft required"});
    if(active>=maxConcurrent)return send(429,{error:"AI service busy"});
    active++;try{
     const quota=await allowance(accountId);
     if(!quota.allowed)return send(429,{error:"Daily allowance reached"});
     if(credentials.authenticate(bearer)!==accountId)return send(401,{error:"Session ended"});
     const result=await analyze(body.text,body.context??"");
     if(credentials.authenticate(bearer)!==accountId)return send(401,{error:"Session ended"});
     return send(200,{analysis:result,remaining:quota.remaining});
    }finally{active--;}
   }
   const read=req.method==="GET"&&req.url==="/v1/account";
   const write=req.method==="POST"&&["/v1/analyze","/v1/disconnect","/v1/pair","/v1/billing/checkout","/v1/billing/portal"].includes(req.url);
   if(!read&&!write)return send(404,{error:"Not found"});
   if((write&&req.headers.origin!==origin)||(req.headers.origin&&req.headers.origin!==origin)||(req.headers["sec-fetch-site"]&&!["same-origin","none"].includes(req.headers["sec-fetch-site"])))return send(403,{error:"Foreign request"});
   const cookie=req.headers.cookie,csrf=req.headers["x-myvibe-csrf"];
   const account=await sessions.authenticate(cookie,csrf,{mutation:write});
   if(!account)return send(401,{error:"Authentication required"});
   if(read){
    const plan=billing? (await repository.entitlement(account.accountId)).plan:"free";
    return send(200,{linked:true,did:account.did,csrf:account.csrf,publicScore:null,billingAvailable:!!billing,plan,dailyAllowance:plan==="pro"?proLimit:limit,aiAvailable:typeof analyze==="function"});
   }
   if(req.url==="/v1/disconnect"){
    const cleared=await sessions.disconnect(cookie,csrf);
    if(!cleared)return send(401,{error:"Session ended"});
    grants.revoke(account.accountId);
    credentials.revoke(account.accountId);
    res.setHeader("Set-Cookie",cleared);
    return send(200,{linked:false,publicScore:null});
   }
   if(req.url==="/v1/analyze"&&!analyze)return send(503,{error:"AI unavailable"});
   if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||""))return send(415,{error:"JSON required"});
   let size=0,chunks=[];
   for await(const chunk of req){size+=chunk.length;if(size>20000){chunks=null;break;}chunks.push(chunk);}
   if(!chunks){if(!res.destroyed)return send(413,{error:"Request too large"});return;}
   let body;
   try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return send(400,{error:"Invalid JSON"});}
   if(req.url==="/v1/billing/portal"){
    if(!billing||typeof billing.portal!=="function")return send(503,{error:"Billing unavailable"});
    if(body?.consent!==true||Object.keys(body).length!==1)return send(400,{error:"Confirm billing portal"});
    if(active>=maxConcurrent)return send(429,{error:"Service busy"});
    active++;try{
     const portal=await billing.portal(account.accountId);
     const still=await sessions.authenticate(cookie,csrf,{mutation:true});
     if(!still||still.accountId!==account.accountId)return send(401,{error:"Session ended"});
     return send(200,portal);
    }finally{active--;}
   }
   if(req.url==="/v1/billing/checkout"){
    if(!billing)return send(503,{error:"Billing unavailable"});
    if(!body||!["monthly","annual"].includes(body.plan)||body.consent!==true||Object.keys(body).some(k=>!["plan","consent"].includes(k)))return send(400,{error:"Select a plan and confirm checkout"});
    const current=await sessions.authenticate(cookie,csrf,{mutation:true});
    if(!current||current.accountId!==account.accountId)return send(401,{error:"Session ended"});
    if(active>=maxConcurrent)return send(429,{error:"Service busy"});
    active++;try{
     const checkout=await billing.checkout(account.accountId,body.plan);
     const still=await sessions.authenticate(cookie,csrf,{mutation:true});
     if(!still||still.accountId!==account.accountId)return send(401,{error:"Session ended"});
     return send(200,checkout);
    }finally{active--;}
   }
   if(req.url==="/v1/pair"){
    if(body?.consent!==true||typeof body.challenge!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(body.challenge))return send(400,{error:"Explicit pairing consent and challenge required"});
    const current=await sessions.authenticate(cookie,csrf,{mutation:true});
    if(!current||current.accountId!==account.accountId)return send(401,{error:"Session ended"});
    const code=grants.issue(account.accountId,body.challenge);
    return code?send(200,{code,expiresIn:120}):send(429,{error:"Pairing capacity reached"});
   }
   if(body?.consent!==true||typeof body.text!=="string"||!body.text.trim()||body.text.length>3000||typeof(body.context??"")!=="string"||(body.context??"").length>1500)return send(400,{error:"Explicit consent and valid draft required"});
   if(active>=maxConcurrent)return send(429,{error:"AI service busy"});
   active++;
   try{
    if(!(await sessions.authenticate(cookie,csrf,{mutation:true})))return send(401,{error:"Session ended"});
    const quota=await allowance(account.accountId);
    if(!quota.allowed)return send(429,{error:"Daily allowance reached"});
    const result=await analyze(body.text,body.context??"");
    if(!(await sessions.authenticate(cookie,csrf,{mutation:true})))return send(401,{error:"Session ended"});
    return send(200,{analysis:result,remaining:quota.remaining});
   }finally{active--;}
  }catch{if(!res.headersSent&&!res.destroyed)return send(503,{error:"Service unavailable"});if(!res.writableEnded)res.end();}
 });
}
module.exports={createHostedAPI};
