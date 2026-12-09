"use strict";
const {randomBytes,createHash}=require("node:crypto");
const hash=v=>createHash("sha256").update(v).digest("hex");
function createExtensionCredentials({clock=Date.now,max=100,ttl=900000}={}){
 const entries=new Map();
 function prune(){for(const [k,v] of entries)if(v.expires<=clock())entries.delete(k);}
 return {
  issue(accountId){prune();if(entries.size>=max||!accountId)return null;const token=randomBytes(32).toString("base64url");entries.set(hash(token),{accountId,expires:clock()+ttl});return token;},
  authenticate(token){prune();return typeof token==="string"&&/^[A-Za-z0-9_-]{43}$/.test(token)?entries.get(hash(token))?.accountId||null:null;},
  revoke(accountId){for(const [k,v] of entries)if(v.accountId===accountId)entries.delete(k);}
 };
}
module.exports={createExtensionCredentials};
