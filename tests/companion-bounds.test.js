const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createServer}=require("../server/server.js");
test("companion bounds concurrent analysis and rejects malformed JSON",async()=>{
 const token="test-token-abcdefghijklmnopqrstuvwxyz";
 let release;const gate=new Promise(r=>release=r);
 let entered=0;
 const server=createServer({token,analyze:async(text)=>{entered++;await gate;return {text};}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url="http://127.0.0.1:"+server.address().port+"/analyze";
 const send=body=>fetch(url,{method:"POST",headers:{authorization:"Bearer "+token},body});
 try{
  assert.equal((await send("{")).status,400);
  const a=send(JSON.stringify({text:"Hej 👋"})),b=send(JSON.stringify({text:"Hello"}));
  for(let i=0;i<100&&entered<2;i++)await new Promise(r=>setTimeout(r,10));
  assert.equal(entered,2);
  assert.equal((await send(JSON.stringify({text:"Third"}))).status,429);
  release();
  assert.deepEqual(await (await a).json(),{text:"Hej 👋"});
  assert.equal((await b).status,200);
  assert.equal((await send(JSON.stringify({text:"Fourth"}))).status,200);
 }finally{release();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
