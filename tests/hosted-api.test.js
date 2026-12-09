const {test}=require("node:test");
const http=require("node:http");
const assert=require("node:assert/strict");
const {createHostedAPI}=require("../server/hosted-api.js");
test("hosted API gates AI by origin, session, consent and trusted quota identity",async()=>{
 let calls=0,used=0;
 const server=createHostedAPI({origin:"https://myvibe.example",sessions:{authenticate:async(c,t,o)=>c==="session"&&(!o.mutation||t==="csrf")?{accountId:"trusted",did:"did:plc:owner"}:null},repository:{consume:async(id)=>{assert.equal(id,"trusted");return {allowed:++used===1,remaining:0};}},analyze:async()=>{calls++;return {label:"neutral"};}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/v1/analyze";
 const send=(body,headers={})=>new Promise((resolve,reject)=>{
  const payload=JSON.stringify(body);
  const req=http.request(url,{method:"POST",headers:{host:"myvibe.example",origin:"https://myvibe.example",cookie:"session","x-myvibe-csrf":"csrf","content-type":"application/json","content-length":Buffer.byteLength(payload),...headers}},res=>{res.resume();res.on("end",()=>resolve({status:res.statusCode}));});
  req.on("error",reject);req.end(payload);
 });
 try{
  assert.equal((await send({text:"test",consent:true},{origin:"https://foreign.example"})).status,403);
  assert.equal((await send({text:"test",consent:true},{cookie:"invalid"})).status,401);
  assert.equal((await send({text:"test"})).status,400);
  assert.equal((await send({text:"test",consent:true},{host:"foreign.example"})).status,421);
  assert.equal(used,0);
  assert.equal((await send({text:"test",consent:true,accountId:"forged"})).status,200);
  assert.equal((await send({text:"test",consent:true})).status,429);
  assert.equal(calls,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
