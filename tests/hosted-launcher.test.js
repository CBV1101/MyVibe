const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),cp=require("node:child_process");
test("standalone beta excludes hosted staging launcher and configuration",()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"mv-hosted-"));
 try{
  for(const name of ["extension","scripts"])fs.cpSync(path.join(__dirname,"..",name),path.join(root,name),{recursive:true});
  cp.execFileSync(process.execPath,[path.join(root,"scripts/build-beta.js")]);
  const out=path.join(root,"dist/beta");
  assert.equal(fs.existsSync(path.join(out,"hosted-config.js")),false);
  assert.doesNotMatch(fs.readFileSync(path.join(out,"popup.html"),"utf8"),/hosted-staging|hosted-config/);
  assert.doesNotMatch(fs.readFileSync(path.join(out,"popup.js"),"utf8"),/MyVibeHostedOrigin|hosted-open/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
