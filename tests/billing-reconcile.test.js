const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createReconciler}=require("../server/billing-reconcile.js");
test("reconciler uses current provider state, not event payload",async()=>{
 const queries=[];let replay=false,invalid=false,calls=0;
 const client={query:async(sql,args)=>{queries.push({sql,args});return {rowCount:sql.startsWith("SELECT 1")&&replay?1:0,rows:[{applied:true}]};},release(){}};
 const reconcile=createReconciler({db:{connect:async()=>client},secret:"sk_test_example",monthly:"price_month",annual:"price_year",fetcher:async()=>{calls++;return {ok:true,json:async()=>({id:"sub_test",livemode:false,customer:"cus_test",metadata:{account_id:"12345678-1234-1234-1234-123456789abc"},items:{has_more:false,data:[{quantity:1,price:{id:invalid?"price_wrong":"price_month"}}]},status:"canceled",current_period_end:1800000000})};}});
 const event={id:"evt_test",livemode:false,type:"customer.subscription.updated",data:{object:{id:"sub_test",status:"active"}}};
 assert.equal(await reconcile(event),true);
 assert.equal(queries.find(x=>x.sql.includes("mv_reconcile_billing")).args[5],"canceled");
 replay=true;assert.equal(await reconcile(event),false);assert.equal(calls,1);
 replay=false;invalid=true;await assert.rejects(reconcile(event));assert.equal(queries.at(-1).sql,"ROLLBACK");
});
