const {test}=require("node:test");
const assert=require("node:assert/strict");
const http=require("node:http");
const {createHostedRuntime}=require("../server/hosted-runtime.js");
test("composed staging runtime completes authenticated lifecycle",async()=>{
 const rows=new Map(),did="did:plc:abcdefghijklmnopqrstuvwx";
 let state,used=0;
 const db={query:async(sql,p)=>{
  if(sql.startsWith("INSERT INTO mv_accounts"))return {rows:[{id:"owner",did}]};
  if(sql.startsWith("INSERT INTO mv_sessions")){rows.set(p[0].toString("hex"),{account_id:p[1],csrf_hash:p[2],expires_at:p[3],did});return {rows:[]};}
  if(sql.startsWith("SELECT s.account_id"))return {rows:[rows.get(p[0].toString("hex"))].filter(Boolean)};
  if(sql.includes("mv_consume_usage"))return {rows:[{used:++used}]};
  if(sql.startsWith("DELETE FROM mv_sessions")){rows.clear();return {rows:[]};}
  throw Error("Unexpected query");
 }};
 const options={env:{MYVIBE_HOSTED_MODE:"staging",MYVIBE_ORIGIN:"https://myvibe.example",MYVIBE_CSRF_KEY:"ab".repeat(32)},db,oauth:{authorize:async(h,o)=>{state=o.state;return "https://provider.example/auth";},callback:async()=>({state,session:{did}})},analyze:async()=>({label:"neutral"})};
 assert.throws(()=>createHostedRuntime({...options,env:{...options.env,MYVIBE_HOSTED_MODE:"production"}}));
 const {server}=createHostedRuntime(options);
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 function request(path,{cookie,csrf,body}={}){
  return new Promise((resolve,reject)=>{
   const payload=body===undefined?null:JSON.stringify(body);
   const headers={host:"myvibe.example",...(cookie?{cookie}:{}),...(csrf?{"x-myvibe-csrf":csrf}:{}),...(payload?{origin:"https://myvibe.example","content-type":"application/json","content-length":Buffer.byteLength(payload)}:{})};
   const req=http.request({hostname:"127.0.0.1",port:server.address().port,path,method:payload?"POST":"GET",headers},res=>{let text="";res.on("data",c=>text+=c);res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,body:text?JSON.parse(text):null}));});
   req.on("error",reject);req.end(payload);
  });
 }
 try{
  const start=await request("/oauth/start?handle=example.bsky.social");
  assert.equal(start.status,302);
  const login=await request("/oauth/callback?state=provider-state",{cookie:start.headers["set-cookie"][0].split(";")[0]});
  assert.equal(login.status,303);
  const cookie=login.headers["set-cookie"][1].split(";")[0];
  const account=await request("/v1/account",{cookie});
  assert.equal(account.body.did,did);
  const csrf=account.body.csrf;
  assert.equal((await request("/v1/analyze",{cookie,csrf,body:{consent:true,text:"Synthetic draft"}})).status,200);
  assert.equal(used,1);
  assert.equal((await request("/v1/disconnect",{cookie,csrf,body:{}})).status,200);
  assert.equal((await request("/v1/account",{cookie})).status,401);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
