const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createExtensionCredentials}=require("../server/extension-credentials.js");
test("extension credentials expire and revoke by account",()=>{
 let now=0;const c=createExtensionCredentials({clock:()=>now,max:2,ttl:1000});
 const a=c.issue("a"),b=c.issue("b");
 assert.equal(c.authenticate(a),"a");assert.equal(c.issue("c"),null);
 c.revoke("a");assert.equal(c.authenticate(a),null);assert.equal(c.authenticate(b),"b");
 now=1000;assert.equal(c.authenticate(b),null);assert.ok(c.issue("c"));
});
