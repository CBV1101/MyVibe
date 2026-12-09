"use strict";
function createBilling({secret,monthly,annual,origin,fetcher=globalThis.fetch}){
 if(!/^sk_test_[A-Za-z0-9_]+$/.test(secret||""))throw Error("Test Stripe key required");
 if(![monthly,annual].every(v=>/^price_[A-Za-z0-9]+$/.test(v||""))||monthly===annual)throw Error("Distinct configured prices required");
 const u=new URL(origin);if(u.protocol!=="https:"||u.origin!==origin)throw Error("HTTPS origin required");
 return {async expiredCheckout(session,account){
  if(!/^cs_test_[A-Za-z0-9]+$/.test(session||""))throw Error("Invalid checkout session");
  const res=await fetcher("https://api.stripe.com/v1/checkout/sessions/"+session,{headers:{Authorization:"Bearer "+secret},redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error("Checkout lookup unavailable");
  const data=await res.json();
  if(data.id!==session||data.livemode!==false||data.client_reference_id!==account||data.mode!=="subscription")throw Error("Checkout ownership mismatch");
  return data.status==="expired"&&data.subscription===null;
 },async portal(customer){
  if(!/^cus_[A-Za-z0-9]+$/.test(customer||""))throw Error("Invalid customer");
  const body=new URLSearchParams({customer,return_url:origin+"/"});
  const res=await fetcher("https://api.stripe.com/v1/billing_portal/sessions",{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/x-www-form-urlencoded"},body,redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error("Portal unavailable");
  const data=await res.json(),url=new URL(data.url);
  if(data.livemode!==false||url.origin!=="https://billing.stripe.com"||url.username||url.password)throw Error("Invalid portal response");
  return {url:url.href};
 },async checkout(accountId,plan,attemptId,customer){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId)||!["monthly","annual"].includes(plan))throw Error("Invalid checkout");
  if(attemptId!==undefined&&!/^[0-9a-f-]{36}$/i.test(attemptId))throw Error("Invalid attempt");
  if(customer!==undefined&&!/^cus_[A-Za-z0-9]+$/.test(customer))throw Error("Invalid customer");
  const body=new URLSearchParams({...(customer?{customer}:{}),mode:"subscription","line_items[0][price]":plan==="monthly"?monthly:annual,"line_items[0][quantity]":"1",client_reference_id:accountId,"subscription_data[metadata][account_id]":accountId,success_url:origin+"/",cancel_url:origin+"/"});
  const res=await fetcher("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{...(attemptId?{"Idempotency-Key":attemptId}:{}),Authorization:"Bearer "+secret,"Content-Type":"application/x-www-form-urlencoded"},body,redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error("Checkout unavailable");
  const data=await res.json(),url=new URL(data.url);
  if(data.livemode!==false||url.origin!=="https://checkout.stripe.com"||url.username||url.password)throw Error("Invalid checkout response");
  return {url:url.href,sessionId:data.id};
 }};
}
module.exports={createBilling};
