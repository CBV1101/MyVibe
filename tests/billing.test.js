const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createBilling}=require("../server/billing.js");
const config={secret:"sk_test_example",monthly:"price_month",annual:"price_year",origin:"https://myvibe.example"};
test("checkout uses server-selected subscription price and account",async()=>{
 let request;
 const billing=createBilling({...config,fetcher:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({livemode:false,url:"https://checkout.stripe.com/c/pay/test"})};}});
 const id="12345678-1234-1234-1234-123456789abc";
 assert.equal((await billing.checkout(id,"annual")).url,"https://checkout.stripe.com/c/pay/test");
 assert.equal(request.options.body.get("line_items[0][price]"),"price_year");
 assert.equal(request.options.body.get("subscription_data[metadata][account_id]"),id);
 await assert.rejects(billing.checkout(id,"price_attacker"));
 assert.throws(()=>createBilling({...config,secret:"sk_live_example"}));
});
test("rejects live or foreign checkout responses",async()=>{
 for(const data of [{livemode:true,url:"https://checkout.stripe.com/test"},{livemode:false,url:"https://evil.example/"}]){
 const b=createBilling({...config,fetcher:async()=>({ok:true,json:async()=>data})});
 await assert.rejects(b.checkout("12345678-1234-1234-1234-123456789abc","monthly"));
 }
});
