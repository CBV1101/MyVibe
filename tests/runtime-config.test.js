const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {validateRuntimeConfig:validate}=require("../server/runtime-config.js");
test("runtime validation rejects unsafe configuration before startup",()=>{
 assert.doesNotThrow(()=>validate({}));
 for(const env of [{NODE_ENV:"production"},{MYVIBE_ACCOUNT_AI:"yes"},{MYVIBE_ACCOUNT_AI:"1"},{MYVIBE_ENFORCE_PRO:"1"},{MYVIBE_OAUTH_SESSION_FILE:"x"}])assert.throws(()=>validate(env));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mv-config-"));
 try{
  const file=path.join(dir,"data");
  assert.doesNotThrow(()=>validate({MYVIBE_USAGE_FILE:file}));
  assert.throws(()=>validate({MYVIBE_USAGE_FILE:file,MYVIBE_SUBSCRIPTION_FILE:file}));
  fs.chmodSync(dir,0o777);
  assert.throws(()=>validate({MYVIBE_USAGE_FILE:file}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
