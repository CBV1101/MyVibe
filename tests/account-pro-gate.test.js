const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createAccountServer}=require("../server/account-oauth.js");
test("Pro enforcement rejects free users before fetching and expired plans before returning posts",async()=>{
 let now=100,calls=0;
 const {server,sessions}=createAccountServer({oauth:{authorize:async()=>{},callback:async()=>{}},clock:()=>now,enforcePro:true,subscriptions:{get:did=>did==="did:plc:a"?{plan:"pro",status:"active",expiresAt:200}:null},fetchPosts:async did=>{calls++;now=200;return {did,posts:[],hasMore:false};}});
 for(const id of ["a","b"])sessions.set(id,{did:"did:plc:"+id,linkedAt:100,csrf:id});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/account/posts";
 const get=id=>fetch(url,{headers:{cookie:"mv_session="+id,"x-myvibe-csrf":id}});
 try{
  assert.equal((await get("b")).status,403);assert.equal(calls,0);
  assert.equal((await get("a")).status,403);assert.equal(calls,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
