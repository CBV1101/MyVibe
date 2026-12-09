"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {execFileSync}=require("node:child_process");

test("packaged MV3 extension injects local coach with real Chrome APIs", {timeout:60000}, async()=>{
 const root=path.resolve(__dirname,"..");
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"myvibe-chrome-"));
 let context;
 try{
  fs.cpSync(path.join(root,"extension"),path.join(temp,"extension"),{recursive:true});
  fs.mkdirSync(path.join(temp,"scripts"));
  fs.copyFileSync(path.join(root,"scripts","build-beta.js"),path.join(temp,"scripts","build-beta.js"));
  execFileSync(process.execPath,[path.join(temp,"scripts","build-beta.js")]);
  const stage=path.join(temp,"dist","beta");
  context=await chromium.launchPersistentContext(path.join(temp,"profile"),{
   channel:"chromium",headless:true,
   args:["--disable-extensions-except="+stage,"--load-extension="+stage]
  });
  const requests=[];
  await context.route("**/*",route=>{
   const url=route.request().url();
   if(url.startsWith("https:")||url.startsWith("http:"))requests.push(url);
   else return route.continue();
   if(/^https:\/\/(?:bsky\.app|x\.com|twitter\.com|www\.reddit\.com|www\.threads\.net|www\.facebook\.com|www\.instagram\.com|example\.invalid)\/myvibe-test$/.test(url))return route.fulfill({contentType:"text/html",body:'<!doctype html><html><body><textarea id="draft" aria-label="Post"></textarea><textarea id="private" aria-label="Direct message"></textarea><textarea id="search" placeholder="Search"></textarea><div id="rich" contenteditable="true" role="textbox" aria-label="Write a comment"></div></body></html>'});
   return route.abort();
  });
  const page=await context.newPage();
  await page.goto("https://bsky.app/myvibe-test");
  await page.locator("#draft").fill("I disagree with your argument.");
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#myvibe-tone-panel").isVisible(),false);
  await page.locator("#draft").fill("You are dumb.");
  await page.locator("#myvibe-tone-panel").waitFor({state:"visible",timeout:10000});
  assert.ok((await page.locator("[data-flags]").textContent()).includes("Consider:"));
  assert.equal(await page.locator("[data-options]").isVisible(),false);
  assert.equal(await page.locator("#draft").inputValue(),"You are dumb.");
  assert.equal(await page.locator("[data-record]").count(),0);
  await page.locator("[data-close]").click();
  await page.locator("#myvibe-tone-panel").waitFor({state:"hidden"});
  for(const site of ["x.com","twitter.com","www.reddit.com","www.threads.net","bsky.app","www.facebook.com","www.instagram.com"]){
   await page.goto("https://"+site+"/myvibe-test");
   await page.locator("#rich").fill("You are dumb.");
   await page.locator("#myvibe-tone-panel").waitFor({state:"visible",timeout:10000});
   assert.equal(await page.locator("#rich").textContent(),"You are dumb.");
   await page.locator("#rich").fill("I disagree with your argument.");
   await page.locator("#myvibe-tone-panel").waitFor({state:"hidden"});
  }
  for(const site of ["www.facebook.com","www.instagram.com"]){
   await page.goto("https://"+site+"/myvibe-test");
   for(const field of ["#private","#search","#draft"]){await page.locator(field).fill("You are dumb.");await page.waitForTimeout(500);assert.equal(await page.locator("#myvibe-tone-panel").isVisible(),false);}
  }
  // Discover the unpacked extension ID from Chromium itself (no mocked APIs).
  const manager=await context.newPage();
  await manager.goto("chrome://extensions/");
  const item=manager.locator("extensions-item").filter({hasText:"MyVibe"});
  await item.waitFor({state:"visible",timeout:10000});
  const extensionId=await item.getAttribute("id");
  assert.match(extensionId,/^[a-p]{32}$/);
  await manager.close();
  const dashboard=await context.newPage();
  await dashboard.goto("chrome-extension://"+extensionId+"/popup.html?dashboard=1");
  await dashboard.locator("#coach-enabled").uncheck();
  await dashboard.waitForFunction(()=>document.querySelector("#coach-status").textContent==="Settings saved locally.");
  await page.goto("https://bsky.app/myvibe-test");
  await page.locator("#draft").fill("You are dumb.");
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#myvibe-tone-panel").isVisible(),false);
  await dashboard.reload();
  assert.equal(await dashboard.locator("#coach-enabled").isChecked(),false);
  await dashboard.locator("#coach-enabled").check();
  await dashboard.waitForFunction(()=>document.querySelector("#coach-status").textContent==="Settings saved locally.");
  await page.locator("#myvibe-tone-panel").waitFor({state:"visible"});
  const stored=await dashboard.evaluate(()=>chrome.storage.local.get(null));
  assert.equal(JSON.stringify(stored).includes("You are dumb."),false);
  assert.equal(await dashboard.locator("#ai-settings").isVisible(),false);
  // Seed synthetic records only, then exercise the actual data deletion UI.
  const keys=["myvibeHistory","aiEnabled","aiToken","sharingPreference","myvibeCoachSettings","myvibeRememberedAccount","myvibeSavedTrends"];
  await dashboard.evaluate(keys=>chrome.storage.local.set(Object.fromEntries(keys.map(key=>[key,"synthetic-erasure-canary"]))),keys);
  const dataPage=await context.newPage();
  await dataPage.goto("chrome-extension://"+extensionId+"/data.html");
  dataPage.once("dialog",dialog=>dialog.dismiss());
  await dataPage.locator("#delete").click();
  assert.equal(await dashboard.evaluate(()=>chrome.storage.local.get("aiToken").then(d=>d.aiToken)),"synthetic-erasure-canary");
  dataPage.once("dialog",dialog=>dialog.accept());
  await dataPage.locator("#delete").click();
  await dataPage.waitForFunction(()=>document.querySelector("#delete-status").textContent.includes("deleted."));
  const remaining=await dashboard.evaluate(keys=>chrome.storage.local.get(keys),keys);
  assert.deepEqual(remaining,{});
  await dataPage.close();
  await dashboard.close();
  await page.goto("https://bsky.app/myvibe-test");
  for(const field of ["#private","#search"]){
   await page.locator(field).fill("You are dumb.");
   await page.waitForTimeout(500);
   assert.equal(await page.locator("#myvibe-tone-panel").isVisible(),false);
  }
  await page.locator("#draft").fill("You are dumb.");
  await page.locator("#myvibe-tone-panel").waitFor({state:"visible"});
  await page.locator("#myvibe-ai-context").evaluate(node=>{node.value="synthetic context canary";});
  await page.locator("#draft").evaluate(node=>node.setAttribute("aria-label","Private message"));
  await page.locator("#myvibe-tone-panel").waitFor({state:"hidden"});
  assert.equal(await page.locator("#myvibe-ai-context").inputValue(),"");
  await page.locator("#draft").evaluate(node=>node.setAttribute("aria-label","Post"));
  await page.evaluate(()=>history.pushState(null,"","/messages"));
  await page.locator("#draft").fill("You are dumb.");
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#myvibe-tone-panel").isVisible(),false);
  await page.goto("https://example.invalid/myvibe-test");
  await page.locator("#draft").fill("You are dumb.");
  await page.waitForTimeout(500);
  assert.equal(await page.locator("#myvibe-tone-panel").count(),0);
  assert.ok(requests.every(url=>/^https:\/\/(?:bsky\.app|x\.com|twitter\.com|www\.reddit\.com|www\.threads\.net|www\.facebook\.com|www\.instagram\.com|example\.invalid)\/(?:myvibe-test|favicon\.ico)$/.test(url)),"Unexpected page request: "+requests.join(", "));
 }finally{
  await context?.close();
  fs.rmSync(temp,{recursive:true,force:true});
 }
});
