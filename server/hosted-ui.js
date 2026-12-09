"use strict";
const el=id=>document.getElementById(id);
let csrf=null,revision=0,rewrite=null;
function reset(){revision++;el("consent").checked=false;el("result").hidden=true;el("use").hidden=true;rewrite=null;for(const id of ["interpretation","reason","rewrite"])el(id).textContent="";}
let pairRevision=0,pairTimer;
function clearPair(){pairRevision++;clearTimeout(pairTimer);el("pair-code").value="";el("pair-consent").checked=false;el("pair-status").textContent="";}
function clear(){el("billing").hidden=true;el("billing-consent").checked=false;el("billing-status").textContent="";clearPair();el("pair-challenge").value="";el("draft").value="";el("context").value="";reset();}
async function refresh(){
 csrf=null;clear();el("connected").hidden=true;el("login").hidden=true;
 try{
  const res=await fetch("/v1/account",{cache:"no-store"});
  if(res.status===401){el("login").hidden=false;el("status").textContent="Not connected";return;}
  if(!res.ok)throw Error();
  const data=await res.json();
  if(!data.linked||typeof data.csrf!=="string")throw Error();
  csrf=data.csrf;el("identity").textContent=data.did;el("connected").hidden=false;el("coach").hidden=!data.aiAvailable;el("status").textContent="Connected privately";
  el("billing").hidden=data.billingAvailable!==true;el("billing-plan").textContent=data.plan==="pro"?"Current plan: Pro":"Current plan: Free";el("billing-form").hidden=data.plan==="pro";if(Number.isSafeInteger(data.dailyAllowance))el("billing-plan").textContent+=" · "+data.dailyAllowance+" AI analyses/day";
 }catch{el("status").textContent="Account service unavailable";}
}
async function post(path,body,credential){return fetch(path,{method:"POST",headers:{"Content-Type":"application/json","x-myvibe-csrf":credential},body:JSON.stringify(body)});}
for(const id of ["draft","context"])el(id).addEventListener("input",reset);
el("clear").addEventListener("click",clear);
el("use").addEventListener("click",()=>{if(rewrite){el("draft").value=rewrite;reset();}});
el("coach").addEventListener("submit",async e=>{
 e.preventDefault();if(!csrf||!el("consent").checked)return;
 const credential=csrf,body={text:el("draft").value,context:el("context").value,consent:true};
 reset();const current=revision;el("analyze").disabled=true;
 try{
  const res=await post("/v1/analyze",body,credential);
  if(current!==revision||credential!==csrf)return;
  if(!res.ok)throw Error();
  const {analysis}=await res.json();
  if(current!==revision||credential!==csrf)return;
  el("interpretation").textContent=analysis.interpretation||"";el("reason").textContent=analysis.reason||"";
  if(analysis.confidence!=="low"&&analysis.label!=="uncertain"&&typeof analysis.rewrite==="string"&&analysis.rewrite){rewrite=analysis.rewrite;el("rewrite").textContent=rewrite;el("use").hidden=false;}
  el("result").hidden=false;
 }catch{if(current===revision)el("status").textContent="Analysis unavailable; try again with consent.";}
 finally{el("analyze").disabled=false;}
});
el("logout").addEventListener("click",async()=>{
 const credential=csrf;csrf=null;clear();el("connected").hidden=true;
 try{const res=await post("/v1/disconnect",{},credential);if(!res.ok)throw Error();await refresh();}
 catch{el("status").textContent="Disconnect not confirmed. Reload to check account status.";}
});
refresh();

el("pair-challenge").addEventListener("input",clearPair);
el("pair").addEventListener("submit",async e=>{
 e.preventDefault();if(!csrf||!el("pair-consent").checked)return;
 const credential=csrf,challenge=el("pair-challenge").value;
 clearPair();const current=pairRevision;el("pair-submit").disabled=true;
 try{
  const res=await post("/v1/pair",{challenge,consent:true},credential);
  if(!res.ok)throw Error();
  const data=await res.json();
  if(current!==pairRevision||credential!==csrf)return;
  if(!/^[A-Za-z0-9_-]{43}$/.test(data.code)||data.expiresIn!==120)throw Error();
  el("pair-code").value=data.code;el("pair-status").textContent="Copy this code into your extension within two minutes.";
  pairTimer=setTimeout(()=>{clearPair();el("pair-status").textContent="Pairing code expired.";},120000);
 }catch{if(current===pairRevision)el("pair-status").textContent="Pairing unavailable. Try again with consent.";}
 finally{el("pair-submit").disabled=false;}
});

el("billing-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!csrf||!el("billing-consent").checked||el("billing-submit").disabled)return;
 const credential=csrf,plan=el("billing-interval").value;
 el("billing-consent").checked=false;el("billing-submit").disabled=true;
 try{
  const res=await post("/v1/billing/checkout",{plan,consent:true},credential);
  if(!res.ok)throw Error();
  const data=await res.json(),url=new URL(data.url);
  if(credential!==csrf)return;
  if(url.origin!=="https://checkout.stripe.com"||url.username||url.password)throw Error();
  location.assign(url.href);
 }catch{if(credential===csrf)el("billing-status").textContent="Checkout unavailable. No payment confirmed.";}
 finally{el("billing-submit").disabled=false;}
});

el("billing-manage").addEventListener("click",async()=>{
 if(!csrf||el("billing-manage").disabled)return;
 const credential=csrf;el("billing-manage").disabled=true;
 try{
  const res=await post("/v1/billing/portal",{consent:true},credential);
  if(!res.ok)throw Error();
  const data=await res.json(),url=new URL(data.url);
  if(credential!==csrf)return;
  if(url.origin!=="https://billing.stripe.com"||url.username||url.password)throw Error();
  location.assign(url.href);
 }catch{if(credential===csrf)el("billing-status").textContent="Billing portal unavailable; an existing billing account is required.";}
 finally{el("billing-manage").disabled=false;}
});
