"use strict";
const path=require("node:path"),fs=require("node:fs");
function validateRuntimeConfig(env){
 if(env.NODE_ENV==="production")throw Error("Local account server cannot run in production");
 for(const name of ["MYVIBE_ACCOUNT_AI","MYVIBE_ENFORCE_PRO"])if(env[name]!==undefined&&!["0","1"].includes(env[name]))throw Error("Invalid feature flag");
 if(env.MYVIBE_ACCOUNT_AI==="1"&&(!env.OPENAI_API_KEY?.trim()||!env.MYVIBE_MODEL?.trim()))throw Error("AI credentials and model required");
 if(env.MYVIBE_ENFORCE_PRO==="1"&&!env.MYVIBE_SUBSCRIPTION_FILE)throw Error("Subscription store required");
 if(Boolean(env.MYVIBE_OAUTH_SESSION_FILE)!==Boolean(env.MYVIBE_OAUTH_SESSION_KEY))throw Error("Incomplete OAuth persistence configuration");
 if(env.MYVIBE_OAUTH_SESSION_KEY&&!/^[a-fA-F0-9]{64}$/.test(env.MYVIBE_OAUTH_SESSION_KEY))throw Error("Invalid encryption key");
 const seen=new Set();
 for(const name of ["MYVIBE_OAUTH_SESSION_FILE","MYVIBE_SUBSCRIPTION_FILE","MYVIBE_USAGE_FILE"]){
  if(!env[name])continue;
  const file=path.resolve(env[name]),parent=fs.realpathSync(path.dirname(file)),resolved=path.join(parent,path.basename(file));
  if(seen.has(resolved))throw Error("Storage paths must be distinct");
  seen.add(resolved);
  const stat=fs.statSync(parent);
  if(!stat.isDirectory()||(stat.mode&0o022)!==0)throw Error("Storage directory must not be writable by other users");
 }
}
module.exports={validateRuntimeConfig};
