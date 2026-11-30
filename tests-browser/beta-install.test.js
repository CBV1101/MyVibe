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
  assert.deepEqual(errors,[]);
 }finally{if(context)await context.close();fs.rmSync(profile,{recursive:true,force:true});}
});
