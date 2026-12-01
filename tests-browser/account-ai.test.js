const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const {createAccountServer}=require("../server/account-oauth.js");
test("account AI preview requires consent and clears feedback on rewrite",async()=>{
 let calls=0;
 const {server,sessions}=createAccountServer({oauth:{authorize:async()=>{},callback:async()=>{}},analyze:async()=>{
  calls++;return {score:17,confidence:"high",label:"negative",interpretation:"May sound dismissive",reason:"Personal wording",rewrite:"I disagree with that claim",categories:[]};
 }});
 sessions.set("synthetic",{did:"did:plc:synthetic",linkedAt:Date.now(),csrf:"test-csrf"});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext();
  const url="http://127.0.0.1:"+server.address().port;
  await context.addCookies([{name:"mv_session",value:"synthetic",url}]);
  const page=await context.newPage();
  await page.goto(url);
  await page.locator("#ai-preview").waitFor({state:"visible"});
  await page.locator("#ai-draft").fill("Synthetic insult");
  await page.locator("#ai-submit").click();
  assert.equal(calls,0);
  await page.locator("#ai-consent").check();
  await page.locator("#ai-submit").click();
  await page.locator("#ai-output").waitFor({state:"visible"});
  assert.equal(await page.locator("#ai-interpretation").textContent(),"May sound dismissive");
  assert.ok(!(await page.locator("#ai-output").innerText()).includes("17"));
  assert.equal(calls,1);
  await page.locator("#ai-use-rewrite").click();
  assert.equal(await page.locator("#ai-draft").inputValue(),"I disagree with that claim");
  assert.equal(await page.locator("#ai-consent").isChecked(),false);
  assert.equal(await page.locator("#ai-output").isVisible(),false);
  await page.locator("#ai-clear").click();
  assert.equal(await page.locator("#ai-draft").inputValue(),"");
  await page.locator("#disconnect").click();
  await page.locator("#connected-section").waitFor({state:"hidden"});
  assert.equal(sessions.size,0);
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
