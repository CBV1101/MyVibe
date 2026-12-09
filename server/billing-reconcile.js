"use strict";
function createReconciler({db,secret,monthly,annual,fetcher=globalThis.fetch}){
 if(!/^sk_test_[A-Za-z0-9_]+$/.test(secret||"")||![monthly,annual].every(x=>/^price_[A-Za-z0-9]+$/.test(x||"")))throw Error("Invalid test billing configuration");
 return async event=>{
  if(!["customer.subscription.created","customer.subscription.updated","customer.subscription.deleted"].includes(event.type))return false;
  const id=event.data?.object?.id;
  if(event.livemode!==false||!/^sub_[A-Za-z0-9]+$/.test(id||""))throw Error("Invalid subscription event");
  const client=await db.connect();
  try{
   await client.query("BEGIN");
   await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[id]);
   const seen=await client.query("SELECT 1 FROM mv_billing_events WHERE event_id=$1",[event.id]);
   if(seen.rowCount){await client.query("COMMIT");return false;}
   const response=await fetcher("https://api.stripe.com/v1/subscriptions/"+id,{headers:{Authorization:"Bearer "+secret,"Stripe-Version":"2024-06-20"},redirect:"error",signal:AbortSignal.timeout(8000)});
   if(!response.ok)throw Error("Provider unavailable");
   const sub=await response.json(),account=sub.metadata?.account_id,items=sub.items?.data;
   if(sub.id!==id||sub.livemode!==false||!/^cus_[A-Za-z0-9]+$/.test(sub.customer||"")||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(account||"")||!Array.isArray(items)||items.length!==1||sub.items.has_more!==false||items[0].quantity!==1||![monthly,annual].includes(items[0].price?.id)||!Number.isSafeInteger(sub.current_period_end)||sub.current_period_end<=0||sub.current_period_end>4102444800)throw Error("Invalid provider subscription");
   const result=await client.query("SELECT mv_reconcile_billing($1,$2,$3,$4,$5,$6,$7) AS applied",[event.id,account,sub.customer,id,items[0].price.id,sub.status,new Date(sub.current_period_end*1000)]);
   await client.query("COMMIT");return result.rows[0].applied;
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
 };
}
module.exports={createReconciler};
