const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {randomBytes}=require("node:crypto");
const {openEncryptedStore}=require("../server/encrypted-store.js");
test("encrypted adapter survives restart and rejects tampering or wrong key",async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mv-enc-")),file=path.join(dir,"sessions"),key=randomBytes(32);
 try{
  const store=openEncryptedStore(file,key);
  await store.set("account",{token:"synthetic-secret-canary"});
  assert.equal(fs.readFileSync(file).includes(Buffer.from("synthetic-secret-canary")),false);
  assert.throws(()=>openEncryptedStore(file,randomBytes(32)));
  const reopened=openEncryptedStore(file,key);
  assert.deepEqual(await reopened.get("account"),{token:"synthetic-secret-canary"});
  await reopened.del("account");
  assert.equal(await openEncryptedStore(file,key).get("account"),undefined);
  const bytes=fs.readFileSync(file);bytes[bytes.length-1]^=1;fs.writeFileSync(file,bytes);
  assert.throws(()=>openEncryptedStore(file,key));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
