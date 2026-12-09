const {test}=require("node:test");
const assert=require("node:assert/strict");
const {guardCheckout}=require("../server/billing-checkout-guard.js");
test("checkout retries reuse the same attempt and reject plan changes",async()=>{
 let row,existing=false;const calls=[];
 const client={async query(sql,args){if(sql.includes("FROM mv_billing_subscriptions"))return {rowCount:existing?1:0};if(sql.includes("FROM mv_checkout_attempts"))return {rows:row?[row]:[]};if(sql.startsWith("INSERT INTO mv_checkout_attempts"))row={attempt_id:args[1],plan:args[2]};return {};},release(){}};
 const billing=guardCheckout({db:{connect:async()=>client},billing:{checkout:async(...args)=>{calls.push(args);return {url:"test"};}}});
 await billing.checkout("account","monthly");await billing.checkout("account","monthly");
 assert.equal(calls[0][2],calls[1][2]);
 await assert.rejects(billing.checkout("account","annual"));
 existing=true;await assert.rejects(billing.checkout("account","monthly"));
 assert.equal(calls.length,2);
});
