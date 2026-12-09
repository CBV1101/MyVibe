"use strict";
const {randomUUID}=require("node:crypto");
function guardCheckout({db,billing}){
 return {...billing,async checkout(account,plan){
  const c=await db.connect();
  try{
   await c.query("BEGIN");
   await c.query("SELECT id FROM mv_accounts WHERE id=$1 FOR UPDATE",[account]);
   const existing=await c.query("SELECT 1 FROM mv_billing_subscriptions WHERE account_id=$1 AND status NOT IN ('canceled','incomplete_expired')",[account]);
   if(existing.rowCount)throw Error("Existing subscription");
   const pending=await c.query("SELECT attempt_id,plan FROM mv_checkout_attempts WHERE account_id=$1",[account]);
   let attempt=pending.rows[0];
   if(!attempt){
    attempt={attempt_id:randomUUID(),plan};
    await c.query("INSERT INTO mv_checkout_attempts(account_id,attempt_id,plan) VALUES($1,$2,$3)",[account,attempt.attempt_id,plan]);
   }
   if(attempt.plan!==plan)throw Error("Existing checkout attempt");
   await c.query("COMMIT");
   return await billing.checkout(account,plan,attempt.attempt_id);
  }catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
 }};
}
module.exports={guardCheckout};
