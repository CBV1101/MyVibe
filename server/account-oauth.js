"use strict";
/* Local OAuth proof-of-ownership development server; never serves a public score.
 * OAuth protocol (PKCE, PAR, DPoP) delegated to @atproto/oauth-client-node.
 */
const http=require("node:http");
const fs=require("node:fs");
const pathModule=require("node:path");
const {randomBytes,timingSafeEqual}=require("node:crypto");
const {cleanHandle,isDid}=require("../extension/bluesky.js");
const {getOwnedPosts}=require("./owned-posts.js");
const {createUsageBudget}=require("./usage-budget.js");
const {resolveEntitlements}=require("./entitlements.js");
const MAX_PENDING=100,MAX_SESSIONS=100,TTL=10*60*1000,SESSION_TTL=60*60*1000;
const LOCAL_REDIRECT_URI="http://127.0.0.1:4318/oauth/callback";
const LOCAL_CLIENT_ID="http://localhost?redirect_uri="+encodeURIComponent(LOCAL_REDIRECT_URI)+"&scope=atproto";
function resolveClientId(value){
 const proposed=String(value||"").trim();
 if(!proposed||proposed==="localhost")return LOCAL_CLIENT_ID;
 const parsed=new URL(proposed);
 if(parsed.protocol!=="https:"||!parsed.hostname||parsed.username||parsed.password||parsed.hash)
  throw new Error("MYVIBE_ATPROTO_CLIENT_ID must be a public HTTPS metadata URL or 'localhost'");
 return parsed.toString();
}
const STATIC={"/":"account.html","/account-ui.js":"account-ui.js","/account.css":"account.css","/tone.js":"../extension/tone.js","/history.js":"../extension/history.js","/archive.js":"../extension/archive.js","/trace.js":"../extension/trace.js","/owner-review.js":"owner-review.js"};
const token=()=>randomBytes(32).toString("base64url");
function equal(a,b){if(typeof a!=="string"||typeof b!=="string")return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&x.length>0&&timingSafeEqual(x,y);}
function cookies(req){return Object.fromEntries(String(req.headers.cookie||"").split(";").map(x=>x.trim().split("=")).filter(x=>x.length===2));}
function path(url){return new URL(url,"http://127.0.0.1");}
function createAccountServer({oauth,clock=Date.now,fetchPosts=getOwnedPosts,analyze=null,budget=createUsageBudget({clock}),subscriptions=null,enforcePro=false,maxAIConcurrent=4}){
 if(!oauth||typeof oauth.authorize!=="function"||typeof oauth.callback!=="function")throw new TypeError("OAuth client required");
 if(!Number.isSafeInteger(maxAIConcurrent)||maxAIConcurrent<1)throw TypeError("Invalid AI concurrency limit");
 let activeAI=0;
 const pending=new Map(),sessions=new Map();
 const server=http.createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","no-referrer");
  res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  const send=(code,message)=>{res.writeHead(code,{"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(message));};
  let url;
  try{url=path(req.url)}catch{return send(400,{error:"Invalid request"})}
  // Explicit host check blocks browser DNS-rebinding tricks against loopback.
  const expectedHost="127.0.0.1:"+server.address()?.port;
  if(req.headers.host!==expectedHost)return send(403,{error:"Host not permitted"});
  if(req.method==="GET"&&Object.hasOwn(STATIC,url.pathname)){
   const file=STATIC[url.pathname];
   const type=file.endsWith(".js")?"text/javascript; charset=utf-8":file.endsWith(".css")?"text/css; charset=utf-8":"text/html; charset=utf-8";
   res.writeHead(200,{"Content-Type":type});
   return res.end(fs.readFileSync(pathModule.join(__dirname,file)));
  }
  const c=cookies(req);
  for(const [id,entry] of sessions)if(clock()-entry.linkedAt>=SESSION_TTL)sessions.delete(id);
  if(req.method==="GET"&&url.pathname==="/health")return send(200,{status:"ok",publicScores:false});
  if(req.method==="GET"&&url.pathname==="/oauth/start"){
   try{
    const handle=cleanHandle(url.searchParams.get("handle"));
    for(const [k,v] of pending)if(clock()-v.created>TTL)pending.delete(k);
    if(pending.size>=MAX_PENDING)return send(429,{error:"Too many pending logins"});
    const browser=token(),state=token();
    pending.set(browser,{state,created:clock()});
    let destination;
    let parsed;
    try{destination=await oauth.authorize(handle,{state});parsed=new URL(String(destination));if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw Error("Unsafe authorization URL");}catch(error){pending.delete(browser);throw error;}
    // Only an AT Protocol SDK-produced URL is accepted; not a user-supplied redirect.
    res.writeHead(302,{"Location":parsed.toString(),"Set-Cookie":"mv_oauth="+browser+"; HttpOnly; SameSite=Lax; Path=/oauth; Max-Age=600"});
    return res.end();
   }catch(_err){return send(400,{error:"Unable to start account linking"})}
  }
  if(req.method==="GET"&&url.pathname==="/oauth/callback"){
   const browser=c.mv_oauth,p=browser&&pending.get(browser);
   res.setHeader("Set-Cookie","mv_oauth=; HttpOnly; SameSite=Lax; Path=/oauth; Max-Age=0");
   // Must have initiated this flow in the same browser, and not expired.
   if(!p||clock()-p.created>TTL)return send(403,{error:"Login session expired or not initiated here"});
   pending.delete(browser); // one use even if provider rejects callback
   try{
    const {session,state}=await oauth.callback(url.searchParams);
    if(!equal(p.state,state)||!isDid(session?.did)){
     // SDK may have created a session; revoke it if possible, never associate with browser.
     if(typeof session?.signOut==="function")try{await session.signOut()}catch{}
     return send(403,{error:"Account link verification failed"});
    }
    const previous=c.mv_session;
    if(previous)sessions.delete(previous);
    if(sessions.size>=MAX_SESSIONS)return send(429,{error:"Too many active sessions"});
    const sid=token();
    sessions.set(sid,{did:session.did,linkedAt:clock(),csrf:token(),signOut:typeof session.signOut==="function"?()=>session.signOut():null});
    res.setHeader("Set-Cookie",["mv_session="+sid+"; HttpOnly; SameSite=Lax; Path=/; Max-Age=3600","mv_oauth=; HttpOnly; SameSite=Lax; Path=/oauth; Max-Age=0"]);
    return send(200,{linked:true,did:session.did,notice:"Local development connection only. Public badge disabled."});
   }catch(_err){return send(400,{error:"OAuth callback could not be verified"})}
  }
  const sid=c.mv_session,connected=sid&&sessions.get(sid);
  if(req.method==="GET"&&url.pathname==="/account"){
   if(!connected)return send(200,{linked:false,publicScore:null,publicBadgeEnabled:false});
   let entitlements;
   try{entitlements=resolveEntitlements(subscriptions?.get(connected.did),clock());}catch{return send(503,{error:"Subscription status unavailable"});}
   return send(200,{entitlements,enforcePro,linked:true,did:connected.did,linkedAt:connected.linkedAt,publicScore:null,publicBadgeEnabled:false,aiAvailable:typeof analyze==="function",csrf:connected.csrf});
  }
  if(req.method==="GET"&&url.pathname==="/account/posts"){
   if(!connected)return send(401,{error:"Authentication required"});
   const canReview=()=>!enforcePro||resolveEntitlements(subscriptions?.get(connected.did),clock()).archiveDetails;
   try{if(!canReview())return send(403,{error:"Pro archive review required"});}catch{return send(503,{error:"Subscription status unavailable"});}
   // A website must not be able to query the owner's session via localhost.
   const site=req.headers["sec-fetch-site"],origin=req.headers.origin;
   if(site&&site!=="same-origin"&&site!=="none")return send(403,{error:"Cross-site request denied"});
   if(origin&&origin!=="http://"+expectedHost)return send(403,{error:"Foreign origin"});
   // Same-origin page must demonstrate a per-session CSRF token even for read requests.
   if(!equal(req.headers["x-myvibe-csrf"],connected.csrf))return send(403,{error:"Session validation required"});
   // Do not accept actor, handle or DID query parameters from the caller.
   if([...url.searchParams].length)return send(400,{error:"Account selection is not supported"});
   const now=clock();
   if(Number.isFinite(connected.lastPostRead)&&now-connected.lastPostRead<15000)return send(429,{error:"Retry after 15 seconds"});
   connected.lastPostRead=now;
   try{
    const result=await fetchPosts(connected.did);
    // Revalidate even when the data supplier is swapped during tests or upgrades.
    if(result?.did!==connected.did||!Array.isArray(result?.posts)||
       result.posts.length>300||result.posts.some(p=>p.authorDid!==connected.did||typeof p.text!=="string"||p.text.length>4000||!p.text.trim()||typeof p.uri!=="string"||!p.uri.startsWith("at://"+connected.did+"/app.bsky.feed.post/")))
      throw new Error("Post source attribution mismatch");
    if(sessions.get(sid)!==connected||clock()-connected.linkedAt>=SESSION_TTL)return send(401,{error:"Session ended"});
    if(!canReview())return send(403,{error:"Pro archive review required"});
    return send(200,{source:"bluesky_public_appview",did:connected.did,posts:result.posts,complete:false,warning:"This feed is incomplete and scores are private heuristic estimates.",hasMore:Boolean(result.hasMore),verifiedAccountSession:true,publicScore:null,publicBadgeEnabled:false});
   }catch(_error){return send(502,{error:"Could not retrieve account posts"})}
  }
  if(req.method==="POST"&&url.pathname==="/account/analyze"){
   if(!connected)return send(401,{error:"Authentication required"});
   if(typeof analyze!=="function")return send(503,{error:"AI unavailable"});
   const origin=req.headers.origin,site=req.headers["sec-fetch-site"];
   if((origin&&origin!=="http://"+expectedHost)||(site&&site!=="same-origin"&&site!=="none")||!equal(req.headers["x-myvibe-csrf"],connected.csrf))return send(403,{error:"Session validation required"});
   if(req.headers["content-type"]?.split(";")[0]!=="application/json")return send(415,{error:"JSON required"});
   let value;
   try{
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>20000)return send(413,{error:"Request too large"});chunks.push(chunk);}
    value=JSON.parse(Buffer.concat(chunks).toString("utf8"));
   }catch{return send(400,{error:"Invalid JSON"});}
   if(value?.consent!==true||typeof value.text!=="string"||!value.text.trim()||value.text.length>3000||typeof (value.context??"")!=="string"||(value.context??"").length>1500)return send(400,{error:"Explicit consent and valid draft required"});
   if(sessions.get(sid)!==connected||clock()-connected.linkedAt>=SESSION_TTL)return send(401,{error:"Session ended"});
   if(activeAI>=maxAIConcurrent)return send(429,{error:"AI service busy"});
   let reservation;
   try{reservation=budget.reserve(connected.did);}catch{return send(503,{error:"AI usage accounting unavailable"});}
   if(!reservation.allowed)return send(429,{error:"AI usage limit reached"});
   activeAI++;
   try{
    const result=await analyze(value.text,value.context??"");
    if(sessions.get(sid)!==connected||clock()-connected.linkedAt>=SESSION_TTL)return send(401,{error:"Session ended"});
    return send(200,{analysis:result,remaining:reservation.remaining});
   }catch{return send(502,{error:"Analysis unavailable"});}
   finally{activeAI--;reservation.release();}
  }
  if(req.method==="POST"&&url.pathname==="/disconnect"){
   // Require no cross-origin browser requests and enforce Fetch Metadata when supplied.
   const origin=req.headers.origin;
   const site=req.headers["sec-fetch-site"];
   if(origin&&origin!=="http://"+expectedHost)return send(403,{error:"Foreign origin"});
   if(site&&site!=="same-origin"&&site!=="none")return send(403,{error:"Foreign request"});
   if(!connected)return send(401,{error:"Not connected"});
   // Double submit token is required, supplied by a same-origin account page later.
   if(!equal(req.headers["x-myvibe-csrf"],connected.csrf))return send(403,{error:"CSRF validation required"});
   for(const [id,entry] of sessions)if(entry.did===connected.did)sessions.delete(id);
   let providerRevoked=false;
   try{if(connected.signOut){await connected.signOut();providerRevoked=true;}else if(typeof oauth.revoke==="function"){await oauth.revoke(connected.did);providerRevoked=true;}}catch(_err){/* local sessions still revoked */}
   res.setHeader("Set-Cookie","mv_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
   return send(200,{linked:false,publicScore:null,providerRevoked});
  }
  return send(404,{error:"Not found"});
 });
 return {server,pending,sessions};
}
function createStore(){const m=new Map();return {set:async(k,v)=>{m.set(k,v)},get:async k=>m.get(k),del:async k=>{m.delete(k)}};}
function configureOAuthStores(env){
 const file=env.MYVIBE_OAUTH_SESSION_FILE,key=env.MYVIBE_OAUTH_SESSION_KEY;
 if(!file&&!key)return {};
 if(!file||typeof key!=="string"||!/^[a-fA-F0-9]{64}$/.test(key))throw Error("OAuth persistence requires a session file and 64 hex character key");
 return {sessionStore:require("./encrypted-store.js").openEncryptedStore(file,Buffer.from(key,"hex"))};
}
async function makeOAuthClient(clientId,{stateStore=createStore(),sessionStore=createStore()}={}){
 const resolved=resolveClientId(clientId);
 const {NodeOAuthClient}=await import("@atproto/oauth-client-node");
 return NodeOAuthClient.fromClientId({clientId:resolved,stateStore,sessionStore});
}
if(require.main===module)(async()=>{
 try{
  // This service MUST NOT be Internet exposed. Production needs persistent encrypted
  // session stores, TLS, account identities, vetted metadata and CSRF handling.
  require("./runtime-config.js").validateRuntimeConfig(process.env);
  const stores=configureOAuthStores(process.env);
  const client=await makeOAuthClient(process.env.MYVIBE_ATPROTO_CLIENT_ID||"",stores);
  const analyze=process.env.MYVIBE_ACCOUNT_AI==="1"?require("./ai.js").makeClient({apiKey:process.env.OPENAI_API_KEY,model:process.env.MYVIBE_MODEL}):null;
  const subscriptions=process.env.MYVIBE_SUBSCRIPTION_FILE?require("./subscription-store.js").openSubscriptionStore(process.env.MYVIBE_SUBSCRIPTION_FILE):null;
  const ledger=process.env.MYVIBE_USAGE_FILE?require("./usage-ledger.js").openUsageLedger(process.env.MYVIBE_USAGE_FILE):null;
  const budget=createUsageBudget({ledger});
  const {server}=createAccountServer({oauth:client,analyze,subscriptions,budget,enforcePro:process.env.MYVIBE_ENFORCE_PRO==="1"});
  server.listen(4318,"127.0.0.1",()=>process.stdout.write("MyVibe OAuth development server on 127.0.0.1:4318\n"));
 }catch(e){process.stderr.write("OAuth setup failed. Check local configuration and storage permissions.\n");process.exitCode=1}
})();
module.exports={configureOAuthStores,createAccountServer,makeOAuthClient,createStore,equal,resolveClientId,LOCAL_CLIENT_ID,LOCAL_REDIRECT_URI};
