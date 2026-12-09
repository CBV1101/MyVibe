const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {createHostedSessions}=require("../server/hosted-sessions.js");
test("hosted sessions require valid cookie and CSRF for mutations",async()=>{
 let now=1000000;
 const records=new Map();
 const repository={
  account:async did=>({id:did}),
  createSession:async(id,t,c,e)=>records.set(t,{account_id:id,did:id,csrf_hash:createHash("sha256").update(c).digest(),expires_at:new Date(e)}),
  session:async t=>records.get(t),
  disconnect:async id=>{for(const [t,s] of records)if(s.account_id===id)records.delete(t);}
 };
 const service=createHostedSessions(repository,{clock:()=>now,ttl:60000});
 const a=await service.issue("did:plc:a"),b=await service.issue("did:plc:b"),a2=await service.issue("did:plc:a");
 const cookie=x=>x.cookie.split(";")[0];
 assert.match(a.cookie,/Secure; HttpOnly; SameSite=Lax; Path=\//);
 assert.equal((await service.authenticate(cookie(a))).did,"did:plc:a");
 assert.equal(await service.authenticate(cookie(a),b.csrf,{mutation:true}),null);
 assert.equal(await service.authenticate(cookie(a)+"; "+cookie(b)),null);
 assert.equal(await service.disconnect(cookie(a),b.csrf),null);
 assert.match(await service.disconnect(cookie(a),a.csrf),/Max-Age=0/);
 assert.equal(await service.authenticate(cookie(a2)),null);
 assert.equal((await service.authenticate(cookie(b))).did,"did:plc:b");
 now+=60000;
 assert.equal(await service.authenticate(cookie(b)),null);
});
