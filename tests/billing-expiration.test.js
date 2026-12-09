const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createBilling}=require("../server/billing.js");
test("expiration lookup rejects completed, foreign and subscribed sessions",async()=>{
 const data={id:"cs_test_abc",livemode:false,client_reference_id:"owner",mode:"subscription",status:"expired",subscription:null};
 const billing=createBilling({secret:"sk_test_example",monthly:"price_month",annual:"price_year",origin:"https://myvibe.example",fetcher:async()=>({ok:true,json:async()=>data})});
 assert.equal(await billing.expiredCheckout(data.id,"owner"),true);
 data.status="complete";assert.equal(await billing.expiredCheckout(data.id,"owner"),false);
 data.status="expired";data.subscription="sub_test";assert.equal(await billing.expiredCheckout(data.id,"owner"),false);
 await assert.rejects(billing.expiredCheckout(data.id,"other"));
});
