const {test}=require("node:test");
const assert=require("node:assert/strict");
const {makeClient,extractText}=require("../server/ai.js");
test("provider failures cannot become actionable suggestions",async()=>{
 const output=[{content:[{type:"output_text",text:"{}"}]}];
 for(const payload of [{status:"failed",output},{status:"incomplete",output},{status:"completed",output:[...output,{content:[{type:"refusal",refusal:"declined"}]}]}]){
  const analyze=makeClient({apiKey:"synthetic",model:"synthetic",fetcher:async()=>({ok:true,json:async()=>payload})});
  await assert.rejects(analyze("Synthetic draft"),/Unsuccessful AI response|AI declined analysis/);
 }
 assert.throws(()=>extractText({output:[{content:[{type:"output_text",text:"x".repeat(16001)}]}]}),/too large/);
});
