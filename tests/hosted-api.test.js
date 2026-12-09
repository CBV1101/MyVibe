const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHostedAPI}=require("../server/hosted-api.js");
test("hosted API gates AI by origin, session, consent and trusted quota identity",async()=>{
 let calls=0,used=0;
 const server=createHostedAPI({origin:"https://myvibe.example",sessions:{authenticate:async(c,t,o)=>c==="session"&&(!o.mutation||t==="csrf")?{accountId:"trusted",did:"did:plc:owner"}:null},repository:{consume:async(id)=>{assert.equal(id,"trusted");return {allowed:++used===1,remaining:0};}},analyze:async()=>{calls++;return {label:"neutral"};}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/v1/analyze";
 const send=(body,headers={})=>fetch(url,{method:"POST",headers:{host:"myvibe.example",origin:"https://myvibe.example",cookie:"session","x-myvibe-csrf":"csrf","content-type":"application/json",...headers},body:JSON.stringify(body)});
 try{
  assert.equal((await send({text:"test",consent:true},{origin:"https://foreign.example"})).status,403);
  assert.equal((await send({text:"test",consent:true},{cookie:"invalid"})).status,401);
  assert.equal((await send({text:"test"})).status,400);
  assert.equal(used,0);
  assert.equal((await send({text:"test",consent:true,accountId:"forged"})).status,200);
  assert.equal((await send({text:"test",consent:true})).status,429);
  assert.equal(calls,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
