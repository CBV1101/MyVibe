"use strict";
const {randomBytes,createHash,timingSafeEqual}=require("node:crypto");
const token=()=>randomBytes(32).toString("base64url");
const valid=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{43}$/.test(v);
const hash=v=>createHash("sha256").update(v).digest();
function createExtensionGrants({clock=Date.now,maxPending=100,ttl=120000}={}){
 if(!Number.isSafeInteger(maxPending)||maxPending<1||!Number.isSafeInteger(ttl)||ttl<1000||ttl>300000)throw Error("Invalid grant limits");
 const pending=new Map();
 function prune(){for(const [code,g] of pending)if(g.expires<=clock())pending.delete(code);}
 return {
  issue(accountId,challenge){
   prune();
   if(typeof accountId!=="string"||!accountId||!valid(challenge)||pending.size>=maxPending)return null;
   const code=token();
   pending.set(code,{accountId,challenge:Buffer.from(challenge,"base64url"),expires:clock()+ttl});
   return code;
  },
  redeem(code,verifier){
   prune();
   if(!valid(code)||!valid(verifier))return null;
   const grant=pending.get(code);
   if(!grant||grant.challenge.length!==32||!timingSafeEqual(grant.challenge,hash(verifier)))return null;
   pending.delete(code);
   return grant.accountId;
  },
  revoke(accountId){for(const [code,g] of pending)if(g.accountId===accountId)pending.delete(code);}
 };
}
module.exports={createExtensionGrants};
