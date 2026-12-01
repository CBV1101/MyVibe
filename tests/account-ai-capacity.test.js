const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createAccountServer}=require("../server/account-oauth.js");
test("global AI capacity applies across accounts and recovers after failure",async()=>{
 let started,release;
 const entered=new Promise(r=>started=r),held=new Promise(r=>release=r);
 let calls=0;
 const {server,sessions}=createAccountServer({oauth:{authorize:async()=>{},callback:async()=>{}},maxAIConcurrent:1,analyze:async()=>{if(++calls===1){started();await held;throw Error("provider failure");}return {label:"neutral"};}});
 for(const id of ["a","b"])sessions.set(id,{did:"did:plc:"+id,linkedAt:Date.now(),csrf:id});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/account/analyze";
 const send=id=>fetch(url,{method:"POST",headers:{cookie:"mv_session="+id,"x-myvibe-csrf":id,"content-type":"application/json"},body:JSON.stringify({consent:true,text:"Synthetic draft"})});
 try{
  const first=send("a");await entered;
  assert.equal((await send("b")).status,429);assert.equal(calls,1);
  release();assert.equal((await first).status,502);
  assert.equal((await send("b")).status,200);assert.equal(calls,2);
 }finally{release();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
