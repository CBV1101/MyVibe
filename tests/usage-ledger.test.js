const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {openUsageLedger}=require("../server/usage-ledger.js");
const {createUsageBudget}=require("../server/usage-budget.js");
test("daily quota survives restart and rolls over without retaining draft text",()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mv-usage-")),file=path.join(dir,"usage");
 let now=86400000;
 const open=()=>createUsageBudget({clock:()=>now,limit:2,ledger:openUsageLedger(file)});
 try{
  let budget=open();budget.reserve("did:plc:owner").release();
  budget=open();const second=budget.reserve("did:plc:owner");assert.equal(second.remaining,0);second.release();
  assert.equal(open().reserve("did:plc:owner").allowed,false);
  assert.equal(open().reserve("did:plc:other").allowed,true);
  assert.equal(fs.readFileSync(file,"utf8").includes("did:plc:owner"),false);
  now+=86400000;assert.equal(open().reserve("did:plc:owner").remaining,1);
  now-=86400000;assert.throws(()=>open().reserve("did:plc:owner"));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
