const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createAccountServer}=require("../server/account-oauth.js");
test("unsafe redirect clears pending state and disconnect invalidates matching sessions",async()=>{
 let revoked=0;
 const {server,pending,sessions}=createAccountServer({oauth:{authorize:async()=>"http://example.invalid",callback:async()=>{}}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port;
 try{
  assert.equal((await fetch(url+"/oauth/start?handle=example.bsky.social")).status,400);
  assert.equal(pending.size,0);
  for(const id of ["a","b","c"])sessions.set(id,{did:"did:plc:"+(id==="c"?"other":"owner"),linkedAt:Date.now(),csrf:id,signOut:async()=>{revoked++;}});
  const response=await fetch(url+"/disconnect",{method:"POST",headers:{cookie:"mv_session=a","x-myvibe-csrf":"a"}});
  assert.equal(response.status,200);assert.equal((await response.json()).providerRevoked,true);
  assert.equal(revoked,1);assert.deepEqual([...sessions.keys()],["c"]);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
