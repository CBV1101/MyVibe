const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createAccountServer}=require("../server/account-oauth.js");
const {createUsageBudget}=require("../server/usage-budget.js");
test("account AI requires session, CSRF, explicit consent and server-side quota",async()=>{
 let calls=0;
 const {server,sessions}=createAccountServer({oauth:{authorize:async()=>{},callback:async()=>{}},budget:createUsageBudget({limit:1}),analyze:async()=>{calls++;return {advisory:true};}});
 sessions.set("synthetic",{did:"did:plc:synthetic",linkedAt:Date.now(),csrf:"secret"});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/account/analyze";
 const send=(body,headers={})=>fetch(url,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
 const auth={cookie:"mv_session=synthetic","x-myvibe-csrf":"secret"};
 try{
  assert.equal((await send({text:"hello",consent:true})).status,401);
  assert.equal((await send({text:"hello",consent:true},{cookie:auth.cookie})).status,403);
  assert.equal((await send({text:"hello"},auth)).status,400);
  assert.equal(calls,0);
  assert.equal((await send({text:"hello",consent:true},auth)).status,200);
  assert.equal((await send({text:"hello",consent:true,account:"different"},auth)).status,429);
  assert.equal(calls,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
