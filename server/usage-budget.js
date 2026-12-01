"use strict";
// Development-only in-memory quota. Identity and entitlement must be supplied
// by trusted server authentication, never by request body or browser settings.
function createUsageBudget({clock=Date.now,limit=20,maxAccounts=1000,maxConcurrent=2,ledger=null}={}){
 for(const n of [limit,maxAccounts,maxConcurrent])if(!Number.isSafeInteger(n)||n<1)throw new TypeError("Invalid budget");
 const accounts=new Map();
 function reserve(account){
  if(typeof account!=="string"||!account.trim()||account.length>256)throw new TypeError("Invalid account");
  const day=Math.floor(clock()/86400000);
  for(const [key,value] of accounts)if(value.day<day&&value.active===0)accounts.delete(key);
  let entry=accounts.get(account);
  if(!entry){
   if(accounts.size>=maxAccounts)return {allowed:false,reason:"capacity"};
   entry={day,used:0,active:0};accounts.set(account,entry);
  }
  if(entry.day<day){entry.day=day;entry.used=0;}
  if(entry.active>=maxConcurrent)return {allowed:false,reason:"busy"};
  if(entry.used>=limit)return {allowed:false,reason:"quota"};
  if(ledger){
   const persisted=ledger.consume(account,day,limit);
   if(!persisted.allowed)return persisted;
   entry.used=limit-persisted.remaining;
  }else entry.used++;
  entry.active++;
  let released=false;
  return {allowed:true,remaining:limit-entry.used,release(){if(!released){released=true;entry.active--;}}};
 }
 return {reserve};
}
module.exports={createUsageBudget};
