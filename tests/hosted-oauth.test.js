const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHostedOAuth}=require("../server/hosted-oauth.js");
test("hosted OAuth binds callback to initiating browser and consumes state once",async()=>{
 let state,calls=0,issued=0;
 const flow=createHostedOAuth({oauth:{authorize:async(h,o)=>{state=o.state;return "https://provider.example/auth";},callback:async params=>{calls++;assert.equal(params.get("state"),"provider-state");return {state,session:{did:"did:plc:abcdefghijklmnopqrstuvwx"}};}},sessions:{issue:async did=>{assert.equal(did,"did:plc:abcdefghijklmnopqrstuvwx");issued++;return {cookie:"session=synthetic"};}}});
 async function request(url,cookie){
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,h){this.status=status;Object.assign(this.headers,h);},end(){}};
  await flow({url,headers:{cookie}},res);return res;
 }
 const start=await request("/oauth/start?handle=example.bsky.social");
 assert.equal(start.status,302);
 const cookie=start.headers["Set-Cookie"].split(";")[0];
 const callback="/oauth/callback?state=provider-state";
 assert.equal((await request(callback)).status,403);
 assert.equal((await request(callback,cookie)).status,303);
 assert.equal((await request(callback,cookie)).status,403);
 assert.equal(calls,1);assert.equal(issued,1);
});

test("hosted OAuth rejects mismatched SDK application state and consumes browser attempt",async()=>{
 let issued=0,calls=0;
 const flow=createHostedOAuth({oauth:{authorize:async()=> "https://provider.example/auth",callback:async()=>{calls++;return {state:"wrong-browser",session:{did:"did:plc:abcdefghijklmnopqrstuvwx"}};}},sessions:{issue:async()=>{issued++;}}});
 async function request(url,cookie){const res={headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(status,h){this.status=status;Object.assign(this.headers,h);},end(){}};await flow({url,headers:{cookie}},res);return res;}
 const start=await request("/oauth/start?handle=example.bsky.social");
 const cookie=start.headers["Set-Cookie"].split(";")[0];
 assert.equal((await request("/oauth/callback?state=provider-state",cookie)).status,403);
 assert.equal((await request("/oauth/callback?state=provider-state",cookie)).status,403);
 assert.equal(calls,1);assert.equal(issued,0);
});
