"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const {execFileSync}=require("node:child_process");

test("standalone beta ships complete local page and manifest dependencies",()=>{
 const root=path.resolve(__dirname,"..");
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"myvibe-beta-"));
 try {
  fs.cpSync(path.join(root,"extension"),path.join(temp,"extension"),{recursive:true});
  fs.mkdirSync(path.join(temp,"scripts"));
  for(const name of ["build-beta.js","package-beta.py"])fs.copyFileSync(path.join(root,"scripts",name),path.join(temp,"scripts",name));
  fs.writeFileSync(path.join(temp,"extension","private-dev-canary.js"),"throw new Error('must not ship');");
  execFileSync(process.execPath,[path.join(temp,"scripts","build-beta.js")]);
  const stage=path.join(temp,"dist","beta");
  const names=fs.readdirSync(stage);
  const manifest=JSON.parse(fs.readFileSync(path.join(stage,"manifest.json"),"utf8"));
  function local(ref){
   assert.equal(typeof ref,"string");
   assert.ok(!ref.includes("/")&&!ref.includes("\\")&&!ref.includes(":")&&names.includes(ref),"Missing or nonlocal dependency: "+ref);
   assert.ok(fs.statSync(path.join(stage,ref)).isFile());
  }
  local(manifest.action.default_popup);
  local(manifest.options_page);
  for(const script of manifest.content_scripts)for(const ref of [...script.js,...(script.css||[])])local(ref);
  for(const name of names.filter(n=>n.endsWith(".html"))){
   const html=fs.readFileSync(path.join(stage,name),"utf8");
   for(const match of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)\s*=\s*["']([^"']+)["']/gi))local(match[1]);
  }
  for(const name of ["private-dev-canary.js","background.js","ai-settings.html","ai-settings.js"])assert.ok(!names.includes(name),name);
  assert.deepEqual(manifest.permissions,["storage"]);
  assert.deepEqual(manifest.host_permissions,["https://public.api.bsky.app/*"]);
  assert.equal(manifest.background,undefined);
  for(const name of names.filter(n=>n.endsWith(".js")))execFileSync(process.execPath,["--check",path.join(stage,name)]);
 } finally {fs.rmSync(temp,{recursive:true,force:true});}
});
