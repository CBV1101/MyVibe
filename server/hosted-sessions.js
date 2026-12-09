"use strict";
const {randomBytes,createHash,timingSafeEqual}=require("node:crypto");
const token=()=>randomBytes(32).toString("base64url");
const valid=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{43}$/.test(value);
const hash=value=>createHash("sha256").update(value).digest();
function createHostedSessions(repository,{clock=Date.now,ttl=3600000,csrfKey=null}={}){
 if(!Number.isSafeInteger(ttl)||ttl<60000||ttl>86400000)throw TypeError("Invalid session lifetime");
 if(csrfKey!==null&&(!Buffer.isBuffer(csrfKey)||csrfKey.length!==32))throw TypeError("Invalid CSRF key");
 const key=csrfKey&&Buffer.from(csrfKey);
 const derive=value=>require("node:crypto").createHmac("sha256",key).update("myvibe-csrf-v1:"+value).digest("base64url");
 return {
  // Call only after server-side OAuth identity verification.
  async issue(verifiedDid){
   const account=await repository.account(verifiedDid);
   const sessionToken=token(),csrf=key?derive(sessionToken):token(),expires=clock()+ttl;
   await repository.createSession(account.id,sessionToken,csrf,expires);
   return {csrf,expires,cookie:"__Host-mv_session="+sessionToken+"; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age="+Math.floor(ttl/1000)};
  },
  async authenticate(cookieHeader,csrf,{mutation=false}={}){
   if(typeof cookieHeader!=="string"||cookieHeader.length>8192)return null;
   const matches=cookieHeader.split(";").map(x=>x.trim()).filter(x=>x.startsWith("__Host-mv_session="));
   if(matches.length!==1)return null;
   const value=matches[0].slice("__Host-mv_session=".length);
   if(!valid(value))return null;
   const session=await repository.session(value);
   if(!session||!Number.isFinite(new Date(session.expires_at).getTime())||new Date(session.expires_at).getTime()<=clock())return null;
   if(mutation&&(!valid(csrf)||!Buffer.isBuffer(session.csrf_hash)||session.csrf_hash.length!==32||!timingSafeEqual(hash(csrf),session.csrf_hash)))return null;
   return {accountId:session.account_id,did:session.did,...(key?{csrf:derive(value)}:{})};
  },
  async disconnect(cookieHeader,csrf){
   const session=await this.authenticate(cookieHeader,csrf,{mutation:true});
   if(!session)return null;
   await repository.disconnect(session.accountId);
   return "__Host-mv_session=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0";
  }
 };
}
module.exports={createHostedSessions};
