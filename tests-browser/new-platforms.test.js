const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const path=require("node:path");
test("new platforms coach only positively identified public comments",async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 for(const [url,allowed] of [
 ["https://www.linkedin.com/feed/",true],
 ["https://www.linkedin.com/messaging/",false],
 ["https://www.youtube.com/watch?v=example",true],
 ["https://www.youtube.com/live_chat",false],
 ["https://www.tiktok.com/@example/video/123",true],
 ["https://www.tiktok.com/inbox",false]
 ]){
 const page=await browser.newPage();
 try{
 await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:'<textarea aria-label="Add a comment"></textarea><textarea aria-label="Private message"></textarea><textarea aria-label="Search"></textarea>'}));
 await page.goto(url);
 await page.evaluate(()=>{window.chrome={storage:{local:{get:(defaults,cb)=>cb(defaults)},onChanged:{addListener(){}}},runtime:{}};});
 for(const name of ["tone.js","review.js","content.js"])await page.addScriptTag({path:path.resolve("extension",name)});
 const panel=page.locator("#myvibe-tone-panel");
 await page.locator("textarea").first().fill("You are an idiot.");
 if(allowed)await panel.waitFor({state:"visible",timeout:3000});
 else{await page.waitForTimeout(350);assert.equal(await panel.isVisible(),false);}
 for(const label of ["Private message","Search"]){
 await page.locator('textarea[aria-label="'+label+'"]').fill("You are an idiot.");
 await page.waitForTimeout(350);assert.equal(await panel.isVisible(),false);
 }
 }finally{await page.close();}
 }
 }finally{await browser.close();}
});
