const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {openSubscriptionStore}=require("../server/subscription-store.js");
const {resolveEntitlements}=require("../server/entitlements.js");
test("subscription records survive reopening without retaining unrelated fields",()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mv-sub-")),file=path.join(dir,"plans.json");
 try{
  const store=openSubscriptionStore(file),did="did:plc:synthetic";
  assert.equal(store.get(did),null);
  store.set(did,{plan:"pro",status:"active",expiresAt:200,draft:"private canary"});
  assert.equal(fs.readFileSync(file,"utf8").includes("private canary"),false);
  const reopened=openSubscriptionStore(file);
  assert.equal(resolveEntitlements(reopened.get(did),100).archiveDetails,true);
  assert.equal(resolveEntitlements(reopened.get(did),200).archiveDetails,false);
  assert.equal(reopened.get("did:plc:other"),null);
  assert.throws(()=>reopened.set(did,{plan:"admin"}));
  fs.writeFileSync(file,"broken");
  assert.throws(()=>openSubscriptionStore(file));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
