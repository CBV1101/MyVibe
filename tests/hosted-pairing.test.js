const {test}=require("node:test");
const assert=require("node:assert/strict");
const http=require("node:http");
const {createHostedAPI}=require("../server/hosted-api.js");
test("pairing approval requires same origin, authenticated CSRF and consent",async()=>{
 const server=createHostedAPI({origin:"https://myvibe.example",repository:{},sessions:{authenticate:async(cookie,csrf)=>cookie==="session=owner"&&csrf==="valid"?{accountId:"owner"}:null}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 function request(body,headers={}){
  return new Promise((resolve,reject)=>{
   const data=JSON.stringify(body);
   const req=http.request({hostname:"127.0.0.1",port:server.address().port,path:"/v1/pair",method:"POST",headers:{host:"myvibe.example",origin:"https://myvibe.example",cookie:"session=owner","x-myvibe-csrf":"valid","content-type":"application/json","content-length":Buffer.byteLength(data),...headers}},res=>{let raw="";res.on("data",c=>raw+=c);res.on("end",()=>resolve({status:res.statusCode,body:JSON.parse(raw)}));});
   req.on("error",reject);req.end(data);
  });
 }
 try{
  const body={consent:true,challenge:require("node:crypto").randomBytes(32).toString("base64url")};
  assert.equal((await request(body,{origin:"https://foreign.example"})).status,403);
  assert.equal((await request(body,{"x-myvibe-csrf":"wrong"})).status,401);
  assert.equal((await request({...body,consent:false})).status,400);
  assert.equal((await request({...body,challenge:"invalid"})).status,400);
  const approved=await request(body);
  assert.equal(approved.status,200);
  assert.match(approved.body.code,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(approved.body.expiresIn,120);
  assert.equal(approved.body.accountId,undefined);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
