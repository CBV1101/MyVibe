const {test}=require("node:test");
const assert=require("node:assert/strict");
const {parseArchive}=require("../extension/archive.js");
test("native X tweet archive imports authored text and excludes retweets",()=>{
 const raw="window.YTD.tweets.part0 = "+JSON.stringify([{tweet:{full_text:"Thank you!",created_at:"Wed Jan 01 12:00:00 +0000 2025"}},{tweet:{full_text:"RT @other: copied"}},{tweet:{full_text:"Earlier",created_at:"Tue Dec 31 12:00:00 +0000 2024"}}])+";";
 const rows=parseArchive(raw,"tweets.js");
 assert.equal(rows.length,2);assert.equal(rows[0].text,"Earlier");assert.equal(rows[1].source,"x_archive");
});
test("archive scripts are never executed and mixed tweet records fail",()=>{
 assert.throws(()=>parseArchive("alert(1)","tweets.js"));
 assert.throws(()=>parseArchive("window.YTD.tweets.part0 = []; alert(1)","tweets.js"));
 assert.throws(()=>parseArchive(JSON.stringify([{tweet:{full_text:"hello"}},{text:"mixed"}]),"tweets.json"));
});
