const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const fs=require("node:fs");
const path=require("node:path");
test("hosted coach protects draft consent and discards stale feedback",async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  let calls=0,linked=true,release,entered;
  const waiting=new Promise(r=>entered=r),hold=new Promise(r=>release=r);
  const origin="https://myvibe.example";
  await page.route(origin+"/**",async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==="/"||url.pathname==="/hosted-ui.js"){
    const js=url.pathname.endsWith(".js");
    return route.fulfill({contentType:js?"text/javascript":"text/html",body:fs.readFileSync(path.join(__dirname,"../server",js?"hosted-ui.js":"hosted.html"),"utf8")});
   }
   if(url.pathname==="/v1/account")return route.fulfill({status:linked?200:401,json:linked?{linked:true,did:"did:plc:owner",csrf:"synthetic",aiAvailable:true}:{}});
   if(url.pathname==="/v1/disconnect"){linked=false;return route.fulfill({json:{linked:false}});}
   if(url.pathname==="/v1/analyze"){
    const body=route.request().postDataJSON();
    assert.equal(body.consent,true);
    assert.equal(route.request().headers()["x-myvibe-csrf"],"synthetic");
    if(++calls===1){entered();await hold;}
    return route.fulfill({json:{analysis:{score:17,confidence:"high",label:"negative",interpretation:"Consider the tone",reason:"Synthetic feedback",rewrite:"A calmer draft"}}});
   }
   return route.abort();
  });
  await page.goto(origin);
  await page.locator("#coach").waitFor({state:"visible"});
  await page.locator("#draft").fill("First synthetic draft");
  await page.locator("#analyze").click();
  assert.equal(calls,0);
  await page.locator("#consent").check();
  await page.locator("#analyze").click();
  await waiting;
  await page.locator("#draft").fill("Changed draft");
  release();
  await page.waitForFunction(()=>!document.getElementById("analyze").disabled);
  assert.equal(await page.locator("#result").isVisible(),false);
  assert.equal(await page.locator("#consent").isChecked(),false);
  await page.locator("#consent").check();
  await page.locator("#analyze").click();
  await page.locator("#result").waitFor({state:"visible"});
  assert.equal(await page.locator("#interpretation").textContent(),"Consider the tone");
  assert.equal((await page.locator("#result").textContent()).includes("17"),false);
  await page.locator("#use").click();
  assert.equal(await page.locator("#draft").inputValue(),"A calmer draft");
  assert.equal(await page.locator("#consent").isChecked(),false);
  await page.locator("#logout").click();
  await page.locator("#login").waitFor({state:"visible"});
  assert.equal(await page.locator("#draft").inputValue(),"");
  assert.equal(await page.locator("#context").inputValue(),"");
  assert.equal(calls,2);
 }finally{await browser.close();}
});
