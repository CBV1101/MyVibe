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
   const pending=await c.query("SELECT attempt_id,plan,created_at FROM mv_checkout_attempts WHERE account_id=$1",[account]);
   let attempt=pending.rows[0];
   if(!attempt){
    attempt={attempt_id:randomUUID(),plan};
    await c.query("INSERT INTO mv_checkout_attempts(account_id,attempt_id,plan) VALUES($1,$2,$3)",[account,attempt.attempt_id,plan]);
   }
   if(attempt.created_at&&Date.now()-new Date(attempt.created_at).getTime()>=23*3600000)throw Error("Checkout requires reconciliation");
   if(attempt.plan!==plan)throw Error("Existing checkout attempt");
   await c.query("COMMIT");
   return await billing.checkout(account,plan,attempt.attempt_id);
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }};
}
module.exports={guardCheckout};
