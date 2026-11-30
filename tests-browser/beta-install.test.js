"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{execFileSync}=require("node:child_process"),{chromium}=require("playwright");
test("standalone beta installs in Chromium and opens its real dashboard",async t=>{
 const root=path.resolve(__dirname,".."),extension=path.join(root,"dist","beta");
 execFileSync(process.execPath,[path.join(root,"scripts/build-beta.js")]);
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"myvibe-beta-"));
 let context;
 try{
  context=await chromium.launchPersistentContext(profile,{channel:"chromium",headless:true,args:["--disable-extensions-except="+extension,"--load-extension="+extension]});
  // No service worker exists in the standalone build, so obtain the ID from Chromium's extension registry.
  const registry=await context.newPage();
  await registry.goto("chrome://extensions/");
  const id=await registry.waitForFunction(()=>{
   const manager=document.querySelector("extensions-manager");
   const list=manager?.shadowRoot?.querySelector("extensions-item-list");
   const items=list?.shadowRoot?.querySelectorAll("extensions-item")||[];
   return Array.from(items).find(item=>item.data?.name==="MyVibe")?.data?.id||null;
  },null,{timeout:15000}).then(h=>h.jsonValue());
  assert.match(id,/^[a-p]{32}$/);
  const page=await context.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("chrome-extension://"+id+"/popup.html?dashboard=1");
  await page.locator("#profile-form").waitFor();
  assert.equal(await page.locator("#ai-settings").isVisible(),false);
  assert.equal(await page.locator("#profile-score").isVisible(),false);
  const manifest=await page.evaluate(()=>chrome.runtime.getManifest());
  assert.deepEqual(manifest.host_permissions,["https://public.api.bsky.app/*"]);
  assert.equal(manifest.background,undefined);
  await page.locator("#coach-enabled").uncheck();
  await page.waitForFunction(async()=>{const d=await chrome.storage.local.get("myvibeCoachSettings");return d.myvibeCoachSettings?.enabled===false;});
  await page.reload();
  await page.waitForFunction(()=>!document.querySelector("#coach-enabled").checked);
  assert.equal(await page.evaluate(async()=> (await chrome.storage.local.get("myvibeCoachSettings")).myvibeCoachSettings.enabled),false);
  await page.locator("#coach-enabled").check();
  await page.waitForFunction(async()=>{const d=await chrome.storage.local.get("myvibeCoachSettings");return d.myvibeCoachSettings?.enabled===true;});
  // Simulate retained settings from an older development installation.
  await page.evaluate(()=>chrome.storage.local.set({aiEnabled:true,aiToken:"synthetic-old-token"}));
  await page.reload();
  assert.equal(await page.locator("#ai-settings").isVisible(),false);
  for(const host of ["x.com","twitter.com","www.reddit.com","www.threads.net","bsky.app"]){
   const social=await context.newPage();
   social.on("pageerror",error=>errors.push(error.message));
   await social.route("https://"+host+"/**",route=>route.fulfill({status:200,contentType:"text/html",body:'<!doctype html><html><body><main><div id="draft" contenteditable="true" role="textbox" aria-label="Write a post"></div></main></body></html>'}));
   const unexpected=[];
   social.on("request",request=>{if(request.url().startsWith("http")&&!request.isNavigationRequest())unexpected.push(request.url());});
   await social.goto("https://"+host+"/");
   await social.locator("#draft").fill("You are an idiot.");
   await social.locator("#myvibe-tone-panel").waitFor({state:"visible"});
   assert.match(await social.locator("[data-flags]").textContent(),/Consider:/);
   assert.equal(await social.locator("[data-options]").isVisible(),false);
   assert.equal(await social.locator("[data-flags]").getAttribute("aria-live"),"polite");
   await social.locator("[data-close]").click();
   await social.locator("#myvibe-tone-panel").waitFor({state:"hidden"});
   assert.equal(await social.evaluate(()=>document.activeElement.id),"draft");
   await social.locator("#draft").fill("I disagree with your argument.");
   await social.locator("#myvibe-tone-panel").waitFor({state:"hidden"});
   assert.deepEqual(unexpected,[],"Unexpected network request while composing on "+host);
   await social.close();
  }
  const stored=await page.evaluate(()=>chrome.storage.local.get(null));
  assert.equal((stored.myvibeHistory||[]).length,0);
  const other=await context.newPage();
  other.on("pageerror",error=>errors.push(error.message));
  await other.goto("chrome-extension://"+id+"/popup.html?dashboard=1");
  const did="did:plc:"+"a".repeat(24);
  await page.evaluate(async did=>{
   const now=Date.now();
   await chrome.storage.local.set({myvibeRememberedAccount:{did,handle:"example.bsky.social",kind:"local_control_observation",publicEligible:false},myvibeSavedTrends:{version:1,did,consent:true,rows:[{at:now,score:60,count:5,model:MyVibeSnapshots.MODEL},{at:now-91*86400000,score:10,count:5,model:MyVibeSnapshots.MODEL}]}});
  },did);
  await other.locator("#restore-trends").click();
  await other.waitForFunction(()=>document.querySelectorAll("#trend-list li").length===1);
  assert.equal(await page.evaluate(async()=> (await chrome.storage.local.get("myvibeSavedTrends")).myvibeSavedTrends.rows.length),1);
  await page.locator("#restore-trends").click();
  await page.waitForFunction(()=>document.querySelectorAll("#trend-list li").length===1);
  // Hold the real origin-scoped lock to prove deletion cannot bypass it.
  await page.evaluate(()=>{window.lockEntered=false;navigator.locks.request("myvibe-checkpoints",()=>new Promise(resolve=>{window.releaseTestLock=resolve;window.lockEntered=true;}));});
  await page.waitForFunction(()=>window.lockEntered);
  await other.locator("#delete-trends").click();
  await other.waitForFunction(async()=> (await navigator.locks.query()).pending.some(x=>x.name==="myvibe-checkpoints"));
  assert.ok(await page.evaluate(async()=> (await chrome.storage.local.get("myvibeSavedTrends")).myvibeSavedTrends));
  await page.evaluate(()=>window.releaseTestLock());
  await page.waitForFunction(async()=> !(await chrome.storage.local.get("myvibeSavedTrends")).myvibeSavedTrends);
  await page.waitForFunction(()=>document.querySelectorAll("#trend-list li").length===0);
  // Switch accounts through the actual proof UI using a synthetic public API.
  const nextDid="did:plc:"+"b".repeat(24);
  let token="";
  await other.route("https://public.api.bsky.app/**",async route=>{
   const url=new URL(route.request().url());
   const body=url.pathname.endsWith("getProfile")?{did:nextDid,handle:"second.bsky.social"}:{feed:[{post:{author:{did:nextDid},uri:"at://"+nextDid+"/app.bsky.feed.post/test1",record:{$type:"app.bsky.feed.post",text:token||"Thanks for sharing.",createdAt:new Date().toISOString()}}}]};
   await route.fulfill({json:body});
  });
  await other.locator("#profile-form input").first().fill("second.bsky.social");
  await other.locator("#profile-fetch").click();
  await other.locator("#proof-start").click();
  token=await other.locator("#proof-token").inputValue();
  await other.locator("#proof-check").click();
  await other.locator("#remember-account").waitFor({state:"visible"});
  await other.waitForFunction(()=>!document.querySelector("#remember-account").disabled);
  await page.evaluate(did=>chrome.storage.local.set({myvibeSavedTrends:{version:1,did,consent:true,rows:[{at:Date.now(),score:60,count:5,model:MyVibeSnapshots.MODEL}]}}),did);
  await other.locator("#remember-account").click();
  await page.waitForFunction(async did=>(await chrome.storage.local.get("myvibeRememberedAccount")).myvibeRememberedAccount?.did===did,nextDid);
  await other.evaluate(()=>navigator.locks.request("myvibe-checkpoints",()=>{}));
  await page.waitForFunction(async()=> !(await chrome.storage.local.get("myvibeSavedTrends")).myvibeSavedTrends,null,{timeout:5000});
  assert.equal(await page.evaluate(async()=> (await chrome.storage.local.get("myvibeSavedTrends")).myvibeSavedTrends),undefined);
  // Two real extension data pages must serialize backup imports.
  const dataA=await context.newPage(),dataB=await context.newPage();
  for(const tab of [dataA,dataB]){
   tab.on("pageerror",error=>errors.push(error.message));
   await tab.goto("chrome-extension://"+id+"/data.html");
  }
  for(const [index,tab] of [dataA,dataB].entries()){
   const backup=await tab.evaluate(index=>({format:MyVibeBackup.FORMAT,history:[MyVibeEvidence.createDraftSample({result:{score:50+index},platform:"x.com",at:1700000000000+index})]}),index);
   await tab.locator("#import-file").setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
  }
  await page.evaluate(()=>{window.lockEntered=false;navigator.locks.request("myvibe-checkpoints",()=>new Promise(resolve=>{window.releaseTestLock=resolve;window.lockEntered=true;}));});
  await page.waitForFunction(()=>window.lockEntered);
  await Promise.all([dataA.locator("#import").click(),dataB.locator("#import").click()]);
  await page.waitForFunction(async()=> (await navigator.locks.query()).pending.filter(x=>x.name==="myvibe-checkpoints").length===2);
  assert.equal(await page.evaluate(async()=> ((await chrome.storage.local.get("myvibeHistory")).myvibeHistory||[]).length),0);
  await page.evaluate(()=>window.releaseTestLock());
  for(const tab of [dataA,dataB])await tab.waitForFunction(()=>document.querySelector("#import-status").textContent.startsWith("Restored "));
  assert.deepEqual(await page.evaluate(async()=> (await chrome.storage.local.get("myvibeHistory")).myvibeHistory.map(x=>x.score)),[50,51]);
  dataA.once("dialog",dialog=>dialog.accept());
  await dataA.locator("#delete").click();
  await page.waitForFunction(async()=> !(await chrome.storage.local.get("myvibeHistory")).myvibeHistory);
  await dataA.close();await dataB.close();
  await other.close();
  assert.deepEqual(errors,[]);
 }finally{if(context)await context.close();fs.rmSync(profile,{recursive:true,force:true});}
});
