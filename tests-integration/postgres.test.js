const {test}=require("node:test");
const assert=require("node:assert/strict");
const {Pool}=require("pg");
const {randomBytes}=require("node:crypto");
const {createRepository}=require("../server/db/repository.js");
test("real database repository supports isolated accounts, sessions and concurrent quotas",async()=>{
 const pool=new Pool({max:12});
 const repo=createRepository(pool);
 const token=()=>randomBytes(32).toString("base64url");
 const ids=[];
 try{
  const a=await repo.account("did:plc:"+token()),b=await repo.account("did:plc:"+token());
  ids.push(a.id,b.id);
  assert.equal((await repo.account(a.did)).id,a.id);
  const ta=token(),tb=token(),expired=token();
  await repo.createSession(a.id,ta,token(),Date.now()+60000);
  await repo.createSession(b.id,tb,token(),Date.now()+60000);
  await repo.createSession(a.id,expired,token(),Date.now()-1000);
  assert.equal((await repo.session(ta)).did,a.did);
  assert.equal(await repo.session(expired),null);
  const results=await Promise.all(Array.from({length:24},()=>repo.consume(a.id,5)));
  assert.equal(results.filter(x=>x.allowed).length,5);
  assert.deepEqual(await repo.consume(b.id,5),{allowed:true,remaining:4});
  await repo.disconnect(a.id);
  assert.equal(await repo.session(ta),null);
  assert.equal((await repo.session(tb)).did,b.did);
 }finally{
  try{for(const id of ids)await pool.query("DELETE FROM mv_accounts WHERE id=$1",[id]);}
  finally{await pool.end();}
 }
});
