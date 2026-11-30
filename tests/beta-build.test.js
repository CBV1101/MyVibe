"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{execFileSync}=require("node:child_process");
test("standalone beta builds with local resources and no AI network permissions",()=>{
 const root=path.resolve(__dirname,".."),out=path.join(root,"dist","beta");
 execFileSync(process.execPath,[path.join(root,"scripts/build-beta.js")]);
 const read=name=>fs.readFileSync(path.join(out,name),"utf8");
 const manifest=JSON.parse(read("manifest.json"));
 assert.equal(manifest.manifest_version,3);
 assert.deepEqual(manifest.host_permissions,["https://public.api.bsky.app/*"]);
 assert.equal(manifest.background,undefined);
 assert.deepEqual(manifest.permissions,["storage"]);
 const exists=name=>assert.ok(fs.existsSync(path.join(out,name)),"Missing packaged resource: "+name);
 exists(manifest.action.default_popup);exists(manifest.options_page);
 for(const script of manifest.content_scripts)for(const name of script.js)exists(name);
 for(const name of fs.readdirSync(out).filter(n=>n.endsWith(".html"))){
  for(const match of read(name).matchAll(/(?:src|href)="([^"#]+)"/g)){
   if(!/^[a-z]+:/i.test(match[1]))exists(match[1].split("?")[0]);
  }
 }
 for(const name of ["background.js","ai-settings.html","ai-settings.js"])assert.equal(fs.existsSync(path.join(out,name)),false);
 for(const name of ["popup.js","data.js","content.js"])assert.doesNotMatch(read(name),/127\.0\.0\.1|chrome\.runtime\.sendMessage|ai-settings\.html/);
 assert.doesNotMatch(read("welcome.html"),/Add to my vibe history|Analyze with AI|current page session/);
 assert.match(read("welcome.html"),/limited sample of published posts/);
 assert.match(read("popup.html"),/id="ai-settings" hidden/);
 assert.match(read("content.js"),/data-options hidden/);
 assert.match(read("data.html"),/section hidden[^>]*><h2>Connect Bluesky/);
});
