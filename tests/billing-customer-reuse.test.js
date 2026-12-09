const {test}=require("node:test");
const assert=require("node:assert/strict");
const {guardCheckout}=require("../server/billing-checkout-guard.js");
const {createBilling}=require("../server/billing.js");
test("checkout reuses existing customer and freezes it across retries",async()=>{
 let row,customer="cus_original";const calls=[];
 const client={async query(sql,args){
 if(sql.includes("FROM mv_billing_subscriptions"))return {rowCount:0};
 if(sql.includes("FROM mv_checkout_attempts"))return {rows:row?[row]:[]};
 if(sql.includes("FROM mv_billing_customers"))return {rows:[{stripe_customer_id:customer}]};
 if(sql.startsWith("INSERT INTO mv_checkout_attempts"))row={attempt_id:args[1],plan:args[2],stripe_customer_id:args[3]};
 return {};
 },release(){}};
 const billing=guardCheckout({db:{connect:async()=>client},billing:{checkout:async(...args)=>{calls.push(args);return {url:"test"};}}});
 await billing.checkout("account","monthly");customer="cus_changed";await billing.checkout("account","monthly");
 assert.equal(calls[0][3],"cus_original");assert.deepEqual(calls[0],calls[1]);
});
test("provider checkout includes mapped customer",async()=>{
 let body;const billing=createBilling({secret:"sk_test_example",monthly:"price_month",annual:"price_year",origin:"https://myvibe.example",fetcher:async(url,options)=>{body=options.body;return {ok:true,json:async()=>({livemode:false,url:"https://checkout.stripe.com/test",id:"cs_test_abc"})};}});
 await billing.checkout("00000000-0000-0000-0000-000000000001","monthly",undefined,"cus_original");
 assert.equal(body.get("customer"),"cus_original");
 await assert.rejects(billing.checkout("00000000-0000-0000-0000-000000000001","monthly",undefined,"invalid"));
});
