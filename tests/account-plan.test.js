const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createAccountServer}=require("../server/account-oauth.js");
test("account plan is derived from session identity and expires",async()=>{
 let now=100;
 const {server,sessions}=createAccountServer({oauth:{authorize:async()=>{},callback:async()=>{}},clock:()=>now,subscriptions:{get:did=>did==="did:plc:a"?{plan:"pro",status:"active",expiresAt:200}:null}});
 for(const id of ["a","b"])sessions.set(id,{did:"did:plc:"+id,linkedAt:100,csrf:id});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/account?plan=pro";
 const get=async id=>(await fetch(url,{headers:{cookie:"mv_session="+id}})).json();
 try{
  assert.equal((await get("a")).entitlements.plan,"pro");
  assert.equal((await get("b")).entitlements.plan,"free");
  assert.equal((await get("unknown")).linked,false);
  now=200;assert.equal((await get("a")).entitlements.plan,"free");
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
