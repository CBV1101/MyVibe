const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHash,randomBytes}=require("node:crypto");
const {createHostedSessions}=require("../server/hosted-sessions.js");
test("recover CSRF after restart without storing plaintext credentials",async()=>{
 const records=new Map(),key=randomBytes(32);
 const repository={account:async did=>({id:did}),createSession:async(id,t,c,e)=>records.set(t,{account_id:id,did:id,csrf_hash:createHash("sha256").update(c).digest(),expires_at:new Date(e)}),session:async t=>records.get(t)};
 const open=()=>createHostedSessions(repository,{csrfKey:key});
 const issued=await open().issue("did:plc:owner"),cookie=issued.cookie.split(";")[0];
 const recovered=await open().authenticate(cookie);
 assert.equal(recovered.csrf,issued.csrf);
 assert.equal((await open().authenticate(cookie,recovered.csrf,{mutation:true})).did,"did:plc:owner");
 const other=await open().issue("did:plc:owner");
 assert.notEqual(other.csrf,recovered.csrf);
 assert.equal(await open().authenticate(cookie,other.csrf,{mutation:true}),null);
 assert.throws(()=>createHostedSessions(repository,{csrfKey:Buffer.alloc(1)}));
});
