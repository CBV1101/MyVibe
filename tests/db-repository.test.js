const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createRepository}=require("../server/db/repository.js");
test("repository hashes credentials and uses parameterized atomic quota calls",async()=>{
 const calls=[];
 const repo=createRepository({query:async(sql,params)=>{calls.push({sql,params});return {rows:sql.includes("mv_consume_usage")?[{used:2}]:[]};}});
 const token="secret".repeat(8),csrf="csrf".repeat(10);
 await repo.createSession("account",token,csrf,Date.now()+1000);
 assert.equal(calls[0].params[0].length,32);
 assert.equal(calls[0].params[2].length,32);
 assert.equal(JSON.stringify(calls).includes(token),false);
 assert.equal(await repo.session(token),null);
 assert.deepEqual(await repo.consume("account",3),{allowed:true,remaining:1});
 assert.deepEqual(calls[2].params,["account",3]);
 await assert.rejects(repo.consume("account",0));
 await repo.disconnect("account");
 assert.deepEqual(calls[3].params,["account"]);
});
