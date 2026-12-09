const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHmac}=require("node:crypto");
const {createEventVerifier}=require("../server/billing-events.js");
test("webhook verifier authenticates exact bytes and rejects stale or live events",()=>{
 const secret="whsec_example",now=1700000000000;
 const verify=createEventVerifier({secret,clock:()=>now});
 const raw=Buffer.from(JSON.stringify({id:"evt_123",type:"invoice.paid",livemode:false}));
 const sign=(body,t=now/1000)=>"t="+t+",v1="+createHmac("sha256",secret).update(t+".").update(body).digest("hex");
 assert.equal(verify(raw,sign(raw)).id,"evt_123");
 assert.throws(()=>verify(Buffer.concat([raw,Buffer.from(" ")]),sign(raw)));
 assert.throws(()=>verify(raw,sign(raw,now/1000-301)));
 assert.throws(()=>verify(raw,sign(raw)+",t="+now/1000));
 const live=Buffer.from(JSON.stringify({id:"evt_123",type:"invoice.paid",livemode:true}));
 assert.throws(()=>verify(live,sign(live)));
});
