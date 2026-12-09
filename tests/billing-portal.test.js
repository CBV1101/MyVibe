const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createBilling}=require("../server/billing.js");
const {guardCheckout}=require("../server/billing-checkout-guard.js");
test("portal uses mapped customer and rejects foreign redirect",async()=>{
 let destination="https://billing.stripe.com/p/session/test",request;
 const adapter=createBilling({secret:"sk_test_example",monthly:"price_month",annual:"price_year",origin:"https://myvibe.example",fetcher:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({livemode:false,url:destination})};}});
 const billing=guardCheckout({db:{query:async(sql,args)=>({rows:args[0]==="owner"?[{stripe_customer_id:"cus_owner"}]:[]})},billing:adapter});
 assert.equal((await billing.portal("owner")).url,destination);
 assert.equal(request.options.body.get("customer"),"cus_owner");
 await assert.rejects(billing.portal("other"));
 destination="https://evil.example/";await assert.rejects(billing.portal("owner"));
});
