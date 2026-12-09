const {test}=require("node:test");
const assert=require("node:assert/strict");
const {validate}=require("../server/hosted-start.js");
test("staging startup requires distinct secrets and local database",()=>{
 const env={MYVIBE_HOSTED_MODE:"staging",MYVIBE_ORIGIN:"https://myvibe.example",MYVIBE_ATPROTO_CLIENT_ID:"https://myvibe.example/oauth/client.json",MYVIBE_CSRF_KEY:"ab".repeat(32),MYVIBE_OAUTH_SESSION_KEY:"cd".repeat(32),MYVIBE_OAUTH_SESSION_FILE:"/private/session",DATABASE_URL:"postgres://user:pass@localhost/myvibe"};
 assert.equal(validate(env),4320);
 for(const patch of [{MYVIBE_HOSTED_MODE:"production"},{MYVIBE_CSRF_KEY:env.MYVIBE_OAUTH_SESSION_KEY},{DATABASE_URL:"postgres://remote.example/db"},{MYVIBE_ATPROTO_CLIENT_ID:"https://other.example/client.json"},{MYVIBE_ACCOUNT_AI:"1"},{MYVIBE_PORT:"0"}])assert.throws(()=>validate({...env,...patch}));
});
