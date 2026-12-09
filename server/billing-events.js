"use strict";
const {createHmac,timingSafeEqual}=require("node:crypto");
function createEventVerifier({secret,clock=Date.now}){
 if(!/^whsec_[A-Za-z0-9_]+$/.test(secret||""))throw Error("Webhook secret required");
 return (raw,header)=>{
  if(!Buffer.isBuffer(raw)||raw.length>262144||typeof header!=="string"||header.length>4096)throw Error("Invalid webhook");
  const parts=header.split(",").map(x=>x.split("="));
  const times=parts.filter(x=>x[0]==="t");
  if(times.length!==1||!/^\d{1,12}$/.test(times[0][1]||""))throw Error("Invalid timestamp");
  const timestamp=times[0][1];
  if(Math.abs(Math.floor(clock()/1000)-Number(timestamp))>300)throw Error("Expired signature");
  const expected=createHmac("sha256",secret).update(timestamp+".").update(raw).digest();
  if(!parts.some(([k,v])=>k==="v1"&&/^[a-f0-9]{64}$/i.test(v||"")&&timingSafeEqual(expected,Buffer.from(v,"hex"))))throw Error("Invalid signature");
  const event=JSON.parse(raw.toString("utf8"));
  if(event?.livemode!==false||!/^evt_[A-Za-z0-9]+$/.test(event.id||"")||typeof event.type!=="string")throw Error("Invalid test event");
  return event;
 };
}
module.exports={createEventVerifier};
