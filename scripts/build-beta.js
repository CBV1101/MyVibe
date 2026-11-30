"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),src=path.join(root,"extension"),out=path.join(root,"dist","beta");
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const entry of fs.readdirSync(src,{withFileTypes:true})){
 if(entry.isFile()&&/\.(js|html|css|json|png|svg|ico)$/.test(entry.name))fs.copyFileSync(path.join(src,entry.name),path.join(out,entry.name));
}
function edit(name,fn){const file=path.join(out,name);fs.writeFileSync(file,fn(fs.readFileSync(file,"utf8")));}
edit("manifest.json",raw=>{const m=JSON.parse(raw);m.host_permissions=m.host_permissions.filter(x=>!x.includes("127.0.0.1"));delete m.background;m.description="Private writing tone coach and sampled Bluesky score beta";return JSON.stringify(m,null,2)+"\n";});
edit("popup.html",s=>s.replace('id="ai-settings"','id="ai-settings" hidden style="display:none"').replace("Private prototype","Private beta").replace("No post text or score is retained.","Post text is not retained. Aggregate scores can be saved on request.").replace("Nothing is saved after closing this tab.","Session history is cleared on close unless explicitly saved."));
edit("data.html",s=>s.replace("<section><h2>Connect Bluesky (development)","<section hidden style=\"display:none\"><h2>Connect Bluesky (development)"));
edit("content.js",s=>s.replace("panel.innerHTML=","panel.innerHTML=").replace("<details data-options>","<details data-options hidden style=\"display:none\">"));
console.log("Standalone beta staged at "+out);
