"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),src=path.join(root,"extension"),out=path.join(root,"dist","beta");
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
// Explicit distribution inventory: new development files are never shipped by default.
const files=["manifest.json","popup.html","popup.css","popup.js","insights.html","insights.css","insights.js","data.html","data.css","data.js","welcome.html","content.js","tone.js","review.js","evidence.js","history.js","gauge.js","sharing.js","archive.js","bluesky.js","account-proof.js","snapshots.js","trend-chart.js","trace.js","trends.js","backup.js","icon.png"];
for(const name of files){
 const source=path.join(src,name);
 if(name==="icon.png"&&!fs.existsSync(source))continue;
 if(!fs.statSync(source).isFile())throw new Error("Invalid distribution file: "+name);
 fs.copyFileSync(source,path.join(out,name));
}
function edit(name,fn){const file=path.join(out,name);fs.writeFileSync(file,fn(fs.readFileSync(file,"utf8")));}
edit("manifest.json",raw=>{const m=JSON.parse(raw);m.host_permissions=m.host_permissions.filter(x=>!x.includes("127.0.0.1"));delete m.background;m.description="Private writing tone coach and sampled Bluesky score beta";return JSON.stringify(m,null,2)+"\n";});
edit("popup.html",s=>s.replace(/<section id="hosted-staging">[\s\S]*?<\/section><script src="hosted-config\.js"><\/script>/,"").replace('id="ai-settings"','id="ai-settings" hidden style="display:none"').replace("Private prototype","Private beta").replace("No post text or score is retained.","Post text is not retained. Aggregate scores can be saved on request.").replace("Nothing is saved after closing this tab.","Session history is cleared on close unless explicitly saved."));
edit("data.html",s=>s.replace("<section><h2>Connect Bluesky (development)","<section hidden style=\"display:none\"><h2>Connect Bluesky (development)"));
edit("content.js",s=>s.replace("panel.innerHTML=","panel.innerHTML=").replace("<details data-options>","<details data-options hidden style=\"display:none\">"));
// Hidden controls are not a security boundary: disable their handlers and remove developer pages.
edit("popup.js",s=>s.split("// Development-only launcher.")[0].replace(/document\.getElementById\("ai-settings"\)\.addEventListener\([^\n]+/,'document.getElementById("ai-settings").disabled=true;'));
edit("data.js",s=>s.replace(/ \$\("open-oauth"\)\.addEventListener\("click",\(\)=>\{[\s\S]*?\n \}\);/,' $("open-oauth").disabled=true;'));
edit("content.js",s=>s.replace('chrome.runtime.sendMessage({type:"MYVIBE_AI_ANALYZE",text:requestedText,context},(response)=>{','((message,callback)=>callback({error:"AI is unavailable in this beta."}))({type:"MYVIBE_AI_ANALYZE",text:requestedText,context},(response)=>{'));
for(const name of ["background.js","ai-settings.html","ai-settings.js"])fs.rmSync(path.join(out,name),{force:true});
for(const name of ["popup.js","data.js","content.js"]){
 const code=fs.readFileSync(path.join(out,name),"utf8");
 if(/127\.0\.0\.1|chrome\.runtime\.sendMessage|ai-settings\.html/.test(code))throw new Error("Developer route remains in "+name);
}
// Fail closed if future development expands the beta's browser access.
const manifest=JSON.parse(fs.readFileSync(path.join(out,"manifest.json"),"utf8"));
const assert=require("node:assert/strict");
assert.deepEqual(manifest.permissions,["storage"]);
assert.deepEqual(manifest.host_permissions,["https://public.api.bsky.app/*"]);
assert.equal(manifest.content_scripts.length,1);
assert.deepEqual(manifest.content_scripts[0].matches,["https://x.com/*","https://twitter.com/*","https://www.reddit.com/*","https://www.threads.net/*","https://bsky.app/*","https://www.facebook.com/*","https://www.instagram.com/*","https://www.linkedin.com/*","https://www.youtube.com/*","https://www.tiktok.com/*"]);
for(const key of ["background","optional_permissions","optional_host_permissions","externally_connectable","web_accessible_resources","oauth2","sandbox"])assert.equal(manifest[key],undefined,"Unexpected beta manifest capability: "+key);
for(const entry of fs.readdirSync(out,{withFileTypes:true})){
 assert.ok(entry.isFile(),"Unexpected directory in beta package");
 if(entry.name.endsWith(".js")||entry.name.endsWith(".html")){
  const code=fs.readFileSync(path.join(out,entry.name),"utf8");
  assert.doesNotMatch(code,/https?:[/][/](?:localhost|127[.]0[.]0[.]1)(?=[:/])/i,"Local development endpoint in "+entry.name);
 }
}
console.log("Standalone beta staged at "+out);
