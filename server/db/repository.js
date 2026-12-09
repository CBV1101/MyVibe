"use strict";
// Accepts a PostgreSQL-compatible query client. No network or driver at import.
const {randomUUID,createHash}=require("node:crypto");
const hash=value=>createHash("sha256").update(value).digest();
function createRepository(db){
 if(typeof db?.query!=="function")throw TypeError("Database client required");
 return {
  async account(did){
   if(typeof did!=="string"||!/^did:[a-z0-9]+:[^\s]+$/.test(did)||did.length>256)throw TypeError("Invalid DID");
   const result=await db.query("INSERT INTO mv_accounts(id,did) VALUES($1,$2) ON CONFLICT(did) DO UPDATE SET did=EXCLUDED.did RETURNING id,did",[randomUUID(),did]);
   return result.rows[0];
  },
  async createSession(account,token,csrf,expires){
   if(typeof token!=="string"||token.length<32||typeof csrf!=="string"||csrf.length<32||!Number.isFinite(expires))throw TypeError("Invalid session");
   await db.query("INSERT INTO mv_sessions(token_hash,account_id,csrf_hash,expires_at) VALUES($1,$2,$3,$4)",[hash(token),account,hash(csrf),new Date(expires)]);
  },
  async session(token){
   if(typeof token!=="string"||token.length<32||token.length>256)return null;
   const result=await db.query("SELECT s.account_id,s.csrf_hash,s.expires_at,a.did FROM mv_sessions s JOIN mv_accounts a ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>now()",[hash(token)]);
   return result.rows[0]||null;
  },
  async disconnect(account){await db.query("DELETE FROM mv_sessions WHERE account_id=$1",[account]);},
  async entitlement(account){
   const result=await db.query("SELECT plan,status,expires_at FROM mv_entitlements WHERE account_id=$1",[account]);
   const row=result.rows[0];
   return require("../entitlements.js").resolveEntitlements(row?{plan:row.plan,status:row.status,expiresAt:new Date(row.expires_at).getTime()}:null);
  },
  async consumePlan(account,freeLimit,proLimit){
   if(![freeLimit,proLimit].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1000000)||proLimit<freeLimit)throw TypeError("Invalid plan limits");
   const result=await db.query("WITH allowance AS (SELECT CASE WHEN EXISTS(SELECT 1 FROM mv_entitlements WHERE account_id=$1 AND plan='pro' AND status='active' AND expires_at>now()) THEN $3::integer ELSE $2::integer END AS cap) SELECT cap,mv_consume_usage($1,(now() AT TIME ZONE 'UTC')::date,cap) AS used FROM allowance",[account,freeLimit,proLimit]);
   const {cap,used}=result.rows[0];
   if(used==null)return {allowed:false};
   if(![freeLimit,proLimit].includes(cap)||!Number.isInteger(used)||used<1||used>cap)throw Error("Invalid quota result");
   return {allowed:true,remaining:cap-used};
  },
  async consume(account,limit){
   if(!Number.isSafeInteger(limit)||limit<1||limit>1000000)throw TypeError("Invalid limit");
   const result=await db.query("SELECT mv_consume_usage($1,(now() AT TIME ZONE 'UTC')::date,$2) AS used",[account,limit]);
   const used=result.rows[0]?.used;
   if(used==null)return {allowed:false};
   if(!Number.isInteger(used)||used<1||used>limit)throw Error("Invalid quota result");
   return {allowed:true,remaining:limit-used};
  }
 };
}
module.exports={createRepository};
