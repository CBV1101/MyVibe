const {test}=require("node:test");
const assert=require("node:assert/strict");
const http=require("node:http");
const {createHostedAPI}=require("../server/hosted-api.js");
test("checkout trusts authenticated account and requires consent",async()=>{
 const calls=[];
 const server=createHostedAPI({origin:"https://myvibe.example",repository:{},sessions:{authenticate:async(c,s)=>c==="owner"&&s==="valid"?{accountId:"owner-id"}:null},billing:{checkout:async(...args)=>{calls.push(args);return {url:"https://checkout.stripe.com/test"};}}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 function request(body,headers={}){
  return new Promise((resolve,reject)=>{
   const data=JSON.stringify(body);
   const req=http.request({hostname:"127.0.0.1",port:server.address().port,path:"/v1/billing/checkout",method:"POST",headers:{host:"myvibe.example",origin:"https://myvibe.example",cookie:"owner","x-myvibe-csrf":"valid","content-type":"application/json","content-length":Buffer.byteLength(data),...headers}},res=>{let raw="";res.on("data",c=>raw+=c);res.on("end",()=>resolve({status:res.statusCode,body:JSON.parse(raw)}));});
   req.on("error",reject);req.end(data);
  });
 }
 try{
  const body={plan:"annual",consent:true};
  assert.equal((await request(body,{origin:"https://foreign.example"})).status,403);
  assert.equal((await request(body,{"x-myvibe-csrf":"wrong"})).status,401);
  assert.equal((await request({...body,consent:false})).status,400);
  assert.equal((await request({...body,accountId:"other"})).status,400);
  assert.equal((await request({...body,plan:"price_fake"})).status,400);
  assert.equal(calls.length,0);
  assert.equal((await request(body)).status,200);
  assert.deepEqual(calls,[["owner-id","annual"]]);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
