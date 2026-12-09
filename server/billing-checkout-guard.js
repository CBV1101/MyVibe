"use strict";
const {randomUUID}=require("node:crypto");
function guardCheckout({db,billing}){
 return {...billing,async portal(account){
  const result=await db.query("SELECT stripe_customer_id FROM mv_billing_customers WHERE account_id=$1",[account]);
  if(!result.rows[0])throw Error("No billing customer");
  return billing.portal(result.rows[0].stripe_customer_id);
 },async checkout(account,plan){
  const c=await db.connect();
  try{
   await c.query("BEGIN");
   await c.query("SELECT id FROM mv_accounts WHERE id=$1 FOR UPDATE",[account]);
   const existing=await c.query("SELECT 1 FROM mv_billing_subscriptions WHERE account_id=$1 AND status NOT IN ('canceled','incomplete_expired')",[account]);
   if(existing.rowCount)throw Error("Existing subscription");
   const pending=await c.query("SELECT attempt_id,plan,created_at,stripe_session_id,stripe_customer_id FROM mv_checkout_attempts WHERE account_id=$1",[account]);
   let attempt=pending.rows[0];
   if(attempt?.stripe_session_id&&await billing.expiredCheckout(attempt.stripe_session_id,account)){
    await c.query("DELETE FROM mv_checkout_attempts WHERE account_id=$1 AND attempt_id=$2",[account,attempt.attempt_id]);
    attempt=null;
   }
   if(!attempt){
    const mapped=await c.query("SELECT stripe_customer_id FROM mv_billing_customers WHERE account_id=$1",[account]);
    attempt={attempt_id:randomUUID(),plan,stripe_customer_id:mapped.rows?.[0]?.stripe_customer_id??null};
    await c.query("INSERT INTO mv_checkout_attempts(account_id,attempt_id,plan,stripe_customer_id) VALUES($1,$2,$3,$4)",[account,attempt.attempt_id,plan,attempt.stripe_customer_id]);
   }
   if(attempt.created_at&&Date.now()-new Date(attempt.created_at).getTime()>=23*3600000)throw Error("Checkout requires reconciliation");
   if(attempt.plan!==plan)throw Error("Existing checkout attempt");
   await c.query("COMMIT");
   const result=await billing.checkout(account,plan,attempt.attempt_id,attempt.stripe_customer_id??undefined);
   if(result.sessionId){
    if(!/^cs_test_[A-Za-z0-9]+$/.test(result.sessionId))throw Error("Invalid checkout session");
    await c.query("UPDATE mv_checkout_attempts SET stripe_session_id=$3 WHERE account_id=$1 AND attempt_id=$2 AND (stripe_session_id IS NULL OR stripe_session_id=$3)",[account,attempt.attempt_id,result.sessionId]);
   }
   return {url:result.url};
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }};
}
module.exports={guardCheckout};
