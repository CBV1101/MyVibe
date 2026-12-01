const {test}=require("node:test");
const assert=require("node:assert/strict");
const {resolveEntitlements}=require("../server/entitlements.js");
test("only active unexpired trusted Pro records enable archive details",()=>{
 for(const record of [null,{}, {plan:"pro",status:"active",expiresAt:100},{plan:"pro",status:"cancelled",expiresAt:200},{plan:"pro",status:"active",expiresAt:"200"}]){
  const result=resolveEntitlements(record,100);
  assert.equal(result.plan,"free");assert.equal(result.archiveDetails,false);
  assert.equal(result.localCoach,true);assert.equal(result.privateScore,true);assert.equal(result.publicBadge,false);
 }
 const result=resolveEntitlements({plan:"pro",status:"active",expiresAt:200},100);
 assert.equal(result.plan,"pro");assert.equal(result.archiveDetails,true);assert.equal(result.publicBadge,false);
});
