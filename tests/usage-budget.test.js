const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createUsageBudget}=require("../server/usage-budget.js");
test("quota is isolated by authenticated account and release is idempotent",()=>{
 let now=0;
 const budget=createUsageBudget({clock:()=>now,limit:2,maxConcurrent:1,maxAccounts:2});
 const a=budget.reserve("a");assert.equal(a.allowed,true);
 assert.equal(budget.reserve("a").reason,"busy");
 const b=budget.reserve("b");assert.equal(b.allowed,true);
 assert.equal(budget.reserve("c").reason,"capacity");
 a.release();a.release();
 const second=budget.reserve("a");assert.equal(second.remaining,0);second.release();
 assert.equal(budget.reserve("a").reason,"quota");
 now=86400000;
 const next=budget.reserve("a");assert.equal(next.remaining,1);
 assert.equal(budget.reserve("b").reason,"busy");
 b.release();next.release();
 assert.throws(()=>budget.reserve(""),/Invalid account/);
});
