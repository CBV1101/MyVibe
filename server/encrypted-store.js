"use strict";
const fs=require("node:fs"),path=require("node:path");
const {randomBytes,createCipheriv,createDecipheriv}=require("node:crypto");
// Single-process local adapter; use a transactional shared database in production.
function openEncryptedStore(filename,key){
 if(!Buffer.isBuffer(key)||key.length!==32)throw TypeError("32-byte encryption key required");
 key=Buffer.from(key);
 const file=path.resolve(filename),aad=Buffer.from("myvibe-oauth-store-v1");
 let records=new Map();
 try{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>4000000||(stat.mode&0o077)!==0)throw Error("Unsafe encrypted store");
  const raw=fs.readFileSync(file);
  if(raw.length<28)throw Error("Invalid encrypted store");
  const decipher=createDecipheriv("aes-256-gcm",key,raw.subarray(0,12));
  decipher.setAAD(aad);decipher.setAuthTag(raw.subarray(12,28));
  const entries=JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]).toString("utf8"));
  if(!Array.isArray(entries)||entries.length>1000||entries.some(e=>!Array.isArray(e)||e.length!==2||typeof e[0]!=="string"))throw Error("Invalid encrypted records");
  records=new Map(entries);
 }catch(e){if(e.code!=="ENOENT")throw e;}
 function commit(next){
  const payload=Buffer.from(JSON.stringify([...next]));
  if(next.size>1000||payload.length>3900000)throw Error("Encrypted store capacity reached");
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(aad);
  const ciphertext=Buffer.concat([cipher.update(payload),cipher.final()]);
  const raw=Buffer.concat([iv,cipher.getAuthTag(),ciphertext]);
  const temp=file+"."+randomBytes(12).toString("hex")+".tmp";
  let fd;
  try{fd=fs.openSync(temp,"wx",0o600);fs.writeFileSync(fd,raw);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);records=next;}
  finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp)}catch(e){if(e.code!=="ENOENT")throw e;}}
 }
 return {
  async get(id){const value=records.get(id);return value===undefined?undefined:structuredClone(value);},
  async set(id,value){if(typeof id!=="string"||!id||id.length>2048||value===undefined)throw TypeError("Invalid store entry");const next=new Map(records);next.set(id,JSON.parse(JSON.stringify(value)));commit(next);},
  async del(id){if(records.has(id)){const next=new Map(records);next.delete(id);commit(next);}}
 };
}
module.exports={openEncryptedStore};
