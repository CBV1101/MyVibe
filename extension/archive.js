/* Local opt-in archive insights. No network, persistence, account verification or payments. */
(function(root){
 "use strict";
 const LIMIT=5000,MAX_TEXT=4000;
 function csvRows(input){
  // RFC-style CSV state machine: reject stray quotes, unterminated quoted fields,
  // and characters after closing quotes instead of silently changing the message.
  const rows=[];let row=[],field="",state="start";
  const text=String(input).replace(/^\uFEFF/,"");
  function finishField(){row.push(field);field="";state="start";}
  function finishRow(){finishField();if(row.some(x=>x.trim()!==""))rows.push(row);row=[];if(rows.length>LIMIT+1)throw new Error("CSV exceeds 5,000 messages");}
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(state==="quoted"){
    if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else state="closed";}
    else field+=c;
   }else if(state==="closed"){
    if(c===",")finishField();
    else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;finishRow();}
    else throw new Error("Malformed CSV: unexpected text after closing quote");
   }else if(c===",")finishField();
   else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;finishRow();}
   else if(c==='"'){
    if(state!=="start")throw new Error("Malformed CSV: unexpected quote");
    state="quoted";
   }else{field+=c;state="plain";}
  }
  if(state==="quoted")throw new Error("Malformed CSV: unmatched quote");
  finishRow();
  return rows;
 }
 function parseArchive(raw,filename){
  if(typeof raw!=="string"||raw.length>8*1024*1024)throw new Error("Archive must be a text file under 8 MB");
  let records=[];
  if(/\.csv$/i.test(filename)){
   const rows=csvRows(raw);
   if(!rows.length)throw new Error("CSV is empty");
   const headers=rows.shift().map(s=>s.trim().toLowerCase());
   if(new Set(headers).size!==headers.length)throw new Error("CSV has duplicate column names");
   if(rows.some(r=>r.length!==headers.length))throw new Error("CSV row has a different number of columns");
   const textIndex=headers.findIndex(s=>["text","content","message","post"].includes(s));
   const dateIndex=headers.findIndex(s=>["date","created_at","timestamp","time"].includes(s));
   if(textIndex<0)throw new Error('CSV needs a "text", "content", "message" or "post" column');
   records=rows.map((r,i)=>({text:r[textIndex],date:dateIndex>=0?r[dateIndex]:null,position:i}));
  }else if(/\.(?:json|js)$/i.test(filename)){
   // X archive assignments are data only. Never evaluate imported JavaScript.
   let json=raw.replace(/^\uFEFF/,"").trim();
   const assignment=/^window\.YTD\.tweets\.part\d+\s*=\s*/.exec(json);
   if(/\.js$/i.test(filename)&&!assignment)throw Error("Unsupported archive script");
   if(assignment)json=json.slice(assignment[0].length).replace(/;\s*$/,"");
   const payload=JSON.parse(json);
   if(!payload||typeof payload!=="object")throw new Error("JSON must contain messages");
   const values=Array.isArray(payload)?payload:Array.isArray(payload.posts)?payload.posts:Array.isArray(payload.messages)?payload.messages:null;
   if(values?.length>LIMIT)throw Error("Import a maximum of 5,000 messages per session");
   if(!values)throw new Error('JSON must be an array, {"posts":[...]}, or {"messages":[...]}');
   if(assignment||values.some(item=>item&&typeof item==="object"&&Object.hasOwn(item,"tweet"))){
    if(!values.every(item=>item?.tweet&&typeof item.tweet.full_text==="string"))throw Error("Mixed or invalid X tweet archive");
    records=values.filter(item=>!/^RT @/i.test(item.tweet.full_text)&&!item.tweet.retweeted_status).map((item,i)=>({text:item.tweet.full_text,date:item.tweet.created_at,position:i,source:"x_archive"}));
   }else{
    records=values.map((item,i)=>typeof item==="string"?{text:item,position:i}:{text:item?.text??item?.content??item?.message??item?.post,date:item?.date??item?.created_at??item?.timestamp,position:i});
   }
  }else throw new Error("Use a .csv or .json file");
  if(records.length>LIMIT)throw new Error("Import a maximum of 5,000 messages per session");
  const normalized=records.map((item)=>{
   if(typeof item.text!=="string"||!item.text.trim()||item.text.length>MAX_TEXT)return null;
   let date=null;
   if(item.date!==undefined&&item.date!==null&&String(item.date).trim()){
    const dateObj=new Date(item.date);
    if(!Number.isNaN(dateObj.getTime()))date=dateObj.toISOString();
   }
   return {text:item.text.trim(),date,position:item.position,...(item.source?{source:item.source}:{})};
  }).filter(Boolean);
  if(!normalized.length)throw new Error("No usable messages found");
  // Mixing chronological comparisons with source-order comparisons creates a
  // non-transitive comparator (A < B < C but C < A), making rolling scores
  // depend on the JavaScript engine. Preserve source order for partial dates.
  if(normalized.every(item=>item.date)){
   normalized.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||a.position-b.position);
  }
  return normalized;
 }
 function analyzeArchive(records,tone,history){
  if(!Array.isArray(records)||!tone||!history)throw new TypeError("Missing records or scoring engine");
  let overall=50;
  const categories=new Map();
  let positive=0,negative=0,neutral=0;
  const timeline=records.filter(item=>!/^MyVibe verification [a-f0-9]{48}$/.test(item.text)).map((item,i)=>{
   const result=tone.analyze(item.text);
   if(result.score===null)return null;
   const before=overall;
   overall=history.nextScore(before,result.score);
   const delta=overall-before;
   if(result.score>50)positive++;else if(result.score<50)negative++;else neutral++;
   for(const f of result.flags||[])if(f.weight>0)categories.set(f.id,(categories.get(f.id)||0)+1);
   for(const p of result.positives||[])categories.set(p.id,(categories.get(p.id)||0)+1);
   return {index:i+1,date:item.date,text:item.text,uri:typeof item.uri==="string"?item.uri:null,source:typeof item.source==="string"?item.source:null,score:result.score,previous:Number(before.toFixed(2)),after:Number(overall.toFixed(2)),delta:Number(delta.toFixed(2)),reasons:[
     ...(result.flags||[]).filter(f=>f.weight>0).map(f=>({id:f.id,label:f.label,type:"negative",confidence:f.confidence})),
     ...(result.positives||[]).map(p=>({id:p.id,label:p.label,type:"positive",confidence:"heuristic"}))
   ]};
  }).filter(Boolean);
  return {score:Number(overall.toFixed(1)),count:timeline.length,positive,negative,neutral,categories:[...categories].map(([id,count])=>({id,count})).sort((a,b)=>b.count-a.count),timeline};
 }
 root.MyVibeArchive={parseArchive,analyzeArchive,csvRows};
 if(typeof module!=="undefined"&&module.exports)module.exports={parseArchive,analyzeArchive,csvRows};
})(typeof globalThis!=="undefined"?globalThis:this);
