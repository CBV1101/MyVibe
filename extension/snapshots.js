/* Aggregate-only local history; never evidence of public reputation. */
(function(root){
 "use strict";
 const MAX=90,DAY=86400000,MODEL="heuristic-v0.7";
 function valid(s){return !!s&&Number.isSafeInteger(s.at)&&s.at>0&&Number.isFinite(s.score)&&s.score>=0&&s.score<=100&&Number.isSafeInteger(s.count)&&s.count>0&&s.count<=5000&&s.model===MODEL;}
 function append(history,report,at=Date.now()){
  const next={at,score:report.score,count:report.count,model:MODEL};
  if(!valid(next))throw new Error("Invalid score snapshot");
  const clean=(Array.isArray(history)?history:[]).filter(s=>valid(s)&&s.at<=at&&s.at>=at-90*DAY&&Math.floor(s.at/DAY)!==Math.floor(at/DAY)).map(s=>({at:s.at,score:s.score,count:s.count,model:s.model}));
  return [...clean,next].sort((a,b)=>a.at-b.at).slice(-MAX);
 }
 function summarize(history){const rows=(Array.isArray(history)?history:[]).filter(valid).sort((a,b)=>a.at-b.at);return {count:rows.length,delta:rows.length>1?Number((rows.at(-1).score-rows[0].score).toFixed(1)):null};}
 function retained(history,now=Date.now()){
  const days=new Map();
  for(const s of (Array.isArray(history)?history:[]).filter(valid).sort((a,b)=>a.at-b.at)){
   if(s.at>now||s.at<now-90*DAY)continue;
   days.set(Math.floor(s.at/DAY),{at:s.at,score:s.score,count:s.count,model:s.model});
  }
  return [...days.values()].slice(-MAX);
 }
 function readAccount(value,did,now=Date.now()){
  if(!value||value.version!==1||value.did!==did||value.consent!==true)return null;
  return {version:1,did,consent:true,rows:retained(value.rows,now)};
 }
 root.MyVibeSnapshots={append,summarize,valid,retained,readAccount,MODEL};
 if(typeof module!=="undefined"&&module.exports)module.exports=root.MyVibeSnapshots;
})(typeof globalThis!=="undefined"?globalThis:this);
