const {test}=require("node:test");
const assert=require("node:assert/strict");
const {metadata}=require("../server/hosted-metadata.js");
test("public staging OAuth metadata requests identity only",()=>{
 const m=metadata("https://myvibe.example");
 assert.equal(m.client_id,"https://myvibe.example/oauth/client.json");
 assert.deepEqual(m.redirect_uris,["https://myvibe.example/oauth/callback"]);
 assert.equal(m.scope,"atproto");
 assert.equal(m.token_endpoint_auth_method,"none");
 assert.equal(m.dpop_bound_access_tokens,true);
 assert.throws(()=>metadata("http://myvibe.example"));
 assert.throws(()=>metadata("https://myvibe.example/path"));
});
