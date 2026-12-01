const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {configureOAuthStores}=require("../server/account-oauth.js");
test("OAuth storage is opt-in and incomplete configuration fails closed",async()=>{
 assert.deepEqual(configureOAuthStores({}),{});
 assert.throws(()=>configureOAuthStores({MYVIBE_OAUTH_SESSION_FILE:"test"}));
 assert.throws(()=>configureOAuthStores({MYVIBE_OAUTH_SESSION_KEY:"a".repeat(64)}));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mv-oauth-"));
 try{
  const env={MYVIBE_OAUTH_SESSION_FILE:path.join(dir,"sessions"),MYVIBE_OAUTH_SESSION_KEY:"a".repeat(64)};
  const stores=configureOAuthStores(env);
  assert.equal(stores.stateStore,undefined);
  await stores.sessionStore.set("synthetic",{token:"test"});
  assert.deepEqual(await configureOAuthStores(env).sessionStore.get("synthetic"),{token:"test"});
  assert.throws(()=>configureOAuthStores({...env,MYVIBE_OAUTH_SESSION_KEY:"b".repeat(64)}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
