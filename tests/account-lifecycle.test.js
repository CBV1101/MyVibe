const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createAccountServer}=require("../server/account-oauth.js");
test("failed OAuth authorization releases pending browser state",async()=>{
 const {server,pending}=createAccountServer({oauth:{authorize:async()=>{throw Error("synthetic failure")},callback:async()=>{throw Error("unused")}}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 try{
  const response=await fetch("http://127.0.0.1:"+server.address().port+"/oauth/start?handle=example.bsky.social");
  assert.equal(response.status,400);
  assert.equal(pending.size,0);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
