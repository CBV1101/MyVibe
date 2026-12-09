const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const {createAccountServer}=require("../server/account-oauth.js");
test("account refresh hides Pro review after expiry and clears draft on session replacement",async()=>{
 let pro=true;
 const {server,sessions}=createAccountServer({oauth:{authorize:async()=>{},callback:async()=>{}},enforcePro:true,subscriptions:{get:()=>pro?{plan:"pro",status:"active",expiresAt:Date.now()+60000}:null},analyze:async()=>({})});
 sessions.set("test",{did:"did:plc:owner",linkedAt:Date.now(),csrf:"first"});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext(),url="http://127.0.0.1:"+server.address().port;
  await context.addCookies([{name:"mv_session",value:"test",url}]);
  const page=await context.newPage();await page.goto(url);
  await page.locator("#review-posts").waitFor({state:"visible"});
  await page.locator("#ai-draft").fill("Private synthetic draft");
  pro=false;
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await page.locator("#review-posts").waitFor({state:"hidden"});
  assert.equal(await page.locator("#ai-draft").inputValue(),"Private synthetic draft");
  assert.equal(await page.locator("#review-summary").isVisible(),false);
  sessions.get("test").csrf="second";
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await page.locator("#review-posts").waitFor({state:"hidden"});
  await page.waitForFunction(()=>document.getElementById("ai-draft").value==="");
  assert.equal(await page.locator("#ai-draft").inputValue(),"");
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
