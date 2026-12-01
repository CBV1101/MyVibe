"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {randomBytes}=require("node:crypto");
// Single-process development store. No OAuth tokens, drafts or payment data.
function openSubscriptionStore(filename){
 const file=path.resolve(filename);
 let records=new Map();
 function valid(did,r){return typeof did==="string"&&/^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(did)&&did.length<=256&&r&&["free","pro"].includes(r.plan)&&["active","cancelled"].includes(r.status)&&Number.isSafeInteger(r.expiresAt)&&r.expiresAt>=0;}
 try{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>2000000||(stat.mode&0o077)!==0)throw Error("Unsafe subscription store");
  const parsed=JSON.parse(fs.readFileSync(file,"utf8"));
  if(parsed.version!==1||!Array.isArray(parsed.records)||parsed.records.length>10000)throw Error("Invalid subscription store");
  for(const entry of parsed.records){if(!Array.isArray(entry)||entry.length!==2||!valid(...entry)||records.has(entry[0]))throw Error("Invalid subscription record");records.set(entry[0],entry[1]);}
 }catch(e){if(e.code!=="ENOENT")throw e;}
 function set(did,record){
  if(!valid(did,record))throw TypeError("Invalid subscription record");
  const next=new Map(records);
  next.set(did,{plan:record.plan,status:record.status,expiresAt:record.expiresAt});
  if(next.size>10000)throw Error("Store capacity reached");
  const payload=JSON.stringify({version:1,records:[...next]});
  if(Buffer.byteLength(payload)>2000000)throw Error("Store capacity reached");
  const temp=file+"."+randomBytes(12).toString("hex")+".tmp";
  let fd;
  try{
   fd=fs.openSync(temp,"wx",0o600);fs.writeFileSync(fd,payload);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
   fs.renameSync(temp,file);records=next;
  }finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp)}catch(e){if(e.code!=="ENOENT")throw e;}}
 }
 return {get(did){const record=records.get(did);return record?{...record}:null;},set};
}
module.exports={openSubscriptionStore};
