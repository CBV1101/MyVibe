const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const fs=require("node:fs");
const path=require("node:path");
test("hosted archive stays local, requires Pro and clears derived results",async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage();let plan="pro",linked=true,unexpected=[];
 await page.route("**/*",async route=>{
 const req=route.request(),url=new URL(req.url());
 if(url.origin!=="https://myvibe.example"){unexpected.push(url.origin);return route.abort();}
 if(url.pathname==="/v1/account")return route.fulfill({status:linked?200:401,json:linked?{linked:true,did:"did:plc:owner",csrf:"synthetic",plan,aiAvailable:false}:{}});
 if(url.pathname==="/v1/disconnect"){linked=false;return route.fulfill({json:{linked:false}});}
 const file=url.pathname==="/"? "server/hosted.html":url.pathname==="/hosted-ui.js"?"server/hosted-ui.js":["/tone.js","/history.js","/archive.js","/trends.js"].includes(url.pathname)?"extension"+url.pathname:null;
 if(file)return route.fulfill({contentType:file.endsWith(".js")?"text/javascript":"text/html",body:fs.readFileSync(path.resolve(file),"utf8")});
 unexpected.push(url.pathname);return route.abort();
 });
 await page.goto("https://myvibe.example");
 await page.locator("#archive-panel").waitFor({state:"visible"});
 assert.equal(await page.locator("#archive-file").isDisabled(),true);
 const file={name:"sample.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify([{text:"Thank you!",date:"2026-01-01"},{text:"You are an idiot.",date:"2026-02-01"}]))};
 await page.locator("#archive-consent").check();
 await page.locator("#archive-file").setInputFiles(file);
 await page.waitForFunction(()=>document.querySelectorAll("#archive-trends tr").length===2);
 assert.match(await page.locator("#archive-status").textContent(),/2 messages/);
 assert.equal(await page.locator("#archive-details li").count(),2);
 await page.locator("#archive-clear").click();
 assert.equal(await page.locator("#archive-trends tr").count(),0);
 assert.equal(await page.locator("#archive-details li").count(),0);
 await page.locator("#archive-consent").check();plan="free";
 await page.locator("#archive-file").setInputFiles(file);
 await page.locator("#archive-panel").waitFor({state:"hidden"});
 assert.equal(await page.locator("#archive-details li").count(),0);
 assert.deepEqual(unexpected,[]);
 }finally{await browser.close();}
});
