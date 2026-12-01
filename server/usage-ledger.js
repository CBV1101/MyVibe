"use strict";
const fs=require("node:fs"),path=require("node:path");
const {randomBytes,createHash}=require("node:crypto");
function openUsageLedger(filename){
 const file=path.resolve(filename);
 let state={day:-1,counts:{}};
 try{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>2000000||(stat.mode&0o077)!==0)throw Error("Unsafe usage ledger");
  state=JSON.parse(fs.readFileSync(file,"utf8"));
  if(!Number.isSafeInteger(state.day)||state.day<0||!state.counts||Array.isArray(state.counts)||typeof state.counts!=="object"||Object.keys(state.counts).length>10000||Object.entries(state.counts).some(([k,v])=>!/^[a-f0-9]{64}$/.test(k)||!Number.isSafeInteger(v)||v<1))throw Error("Invalid usage ledger");
 }catch(e){if(e.code!=="ENOENT")throw e;}
 return {consume(account,day,limit){
  if(typeof account!=="string"||!account||!Number.isSafeInteger(day)||day<0||!Number.isSafeInteger(limit)||limit<1)throw TypeError("Invalid usage reservation");
  if(day<state.day)throw Error("Clock moved backwards");
  const counts=day===state.day?{...state.counts}:{};
  const key=createHash("sha256").update(account).digest("hex"),used=counts[key]||0;
  if(used>=limit)return {allowed:false,reason:"quota"};
  if(!used&&Object.keys(counts).length>=10000)return {allowed:false,reason:"capacity"};
  counts[key]=used+1;
  const next={day,counts},temp=file+"."+randomBytes(12).toString("hex")+".tmp";
  let fd;
  try{fd=fs.openSync(temp,"wx",0o600);fs.writeFileSync(fd,JSON.stringify(next));fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);state=next;}
  finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp)}catch(e){if(e.code!=="ENOENT")throw e;}}
  return {allowed:true,remaining:limit-used-1};
 }};
}
module.exports={openUsageLedger};
