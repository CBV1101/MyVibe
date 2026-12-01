"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const crypto=require("node:crypto");
const {execFileSync}=require("node:child_process");

test("beta ZIP is reproducible and exactly matches the staged runtime",()=>{
 const root=path.resolve(__dirname,"..");
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),"myvibe-zip-"));
 try {
  fs.cpSync(path.join(root,"extension"),path.join(temp,"extension"),{recursive:true});
  fs.mkdirSync(path.join(temp,"scripts"));
  for(const name of ["build-beta.js","package-beta.py"])fs.copyFileSync(path.join(root,"scripts",name),path.join(temp,"scripts",name));
  const pack=()=>execFileSync("python3",[path.join(temp,"scripts","package-beta.py")]);
  pack();
  const dist=path.join(temp,"dist");
  const stage=path.join(dist,"beta");
  const version=JSON.parse(fs.readFileSync(path.join(stage,"manifest.json"),"utf8")).version;
  const name="myvibe-beta-"+version+".zip";
  const zip=path.join(dist,name);
  const first=fs.readFileSync(zip);
  const digest=crypto.createHash("sha256").update(first).digest("hex");
  assert.equal(fs.readFileSync(zip+".sha256","utf8"),digest+"  "+name+"\n");
  execFileSync("python3",["-c",[
   "import sys, zipfile, pathlib",
   "stage = pathlib.Path(sys.argv[1])",
   "with zipfile.ZipFile(sys.argv[2]) as z:",
   "    assert z.testzip() is None",
   "    expected = sorted(p.relative_to(stage).as_posix() for p in stage.rglob('*') if p.is_file())",
   "    assert sorted(z.namelist()) == expected",
   "    for name in expected:",
   "        assert z.read(name) == (stage / name).read_bytes()"
  ].join("\n"),stage,zip]);
  pack();
  assert.deepEqual(fs.readFileSync(zip),first);
  assert.equal(fs.readFileSync(zip+".sha256","utf8"),digest+"  "+name+"\n");
 } finally {fs.rmSync(temp,{recursive:true,force:true});}
});
