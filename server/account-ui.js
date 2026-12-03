(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 let csrf=null,reviewSerial=0,report=null,ownerDid=null,aiSerial=0,statusSerial=0;
 function clearAIOutput(){
  $("ai-output").hidden=true;
  $("ai-rewrite-section").hidden=true;
  for(const id of ["ai-interpretation","ai-reason","ai-confidence","ai-rewrite"])$(id).textContent="";
 }
 $("ai-use-rewrite").addEventListener("click",()=>{
  if($("ai-rewrite-section").hidden)return;
  $("ai-draft").value=$("ai-rewrite").textContent;
  $("ai-draft").dispatchEvent(new Event("input",{bubbles:true}));
  $("ai-draft").focus();
 });
 function clearAI(){
  aiSerial++;
  $("ai-form").reset();
  clearAIOutput();
  $("ai-status").textContent="";
  $("ai-submit").disabled=false;
 }
 $("ai-clear").addEventListener("click",clearAI);
 $("ai-form").addEventListener("input",event=>{if(event.target===$("ai-consent"))return;aiSerial++;$("ai-consent").checked=false;clearAIOutput();$("ai-status").textContent="";$("ai-submit").disabled=false;});
 $("ai-form").addEventListener("submit",async event=>{
  event.preventDefault();
  if(!csrf||!$("ai-consent").checked)return;
  const serial=++aiSerial,session=csrf;
  $("ai-consent").checked=false;
  $("ai-submit").disabled=true;
  clearAIOutput();
  $("ai-status").textContent="Analyzing…";
  try{
   const response=await fetch("/account/analyze",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-myvibe-csrf":session},body:JSON.stringify({text:$("ai-draft").value,context:$("ai-context").value,consent:true})});
   if(!response.ok)throw Error(response.status===429?"Usage limit reached.":"Analysis unavailable.");
   const data=await response.json();
   if(serial!==aiSerial||csrf!==session)return;
   const result=data.analysis;
   if(!result||typeof result.interpretation!=="string"||typeof result.reason!=="string")throw Error("Invalid analysis.");
   $("ai-interpretation").textContent=result.interpretation;
   $("ai-reason").textContent=result.reason;
   $("ai-confidence").textContent=result.confidence==="low"||result.label==="uncertain"?"Context is uncertain; this is only one possible reading.":"This is a possible reading, not a judgment of your intentions.";
   if(typeof result.rewrite==="string"&&result.rewrite.trim()&&result.rewrite.length<=2000&&result.confidence!=="low"&&result.label!=="uncertain"){
    $("ai-rewrite").textContent=result.rewrite;
    $("ai-rewrite-section").hidden=false;
   }
   $("ai-output").hidden=false;
   $("ai-status").textContent="Advisory only. Remaining development requests: "+data.remaining;
  }catch(error){if(serial===aiSerial)$("ai-status").textContent=error.message;}
  finally{if(serial===aiSerial)$("ai-submit").disabled=false;}
 });
 function clearReview(){
  reviewSerial++;
  report=null;
  $("review-posts").disabled=false;
  $("review-breakdown").textContent="";
  $("review-visible").textContent="";
  $("review-filter").value="all";
  $("review-summary").hidden=true;
  $("review-score").textContent="";
  $("review-entries").replaceChildren();
  $("review-coverage").textContent="";
  $("review-status").textContent="";
 }
 function renderTimeline(){
  $("review-entries").replaceChildren();
  if(!report)return;
  const list=MyVibeOwnerReview.filtered(report.timeline,$("review-filter").value);
  $("review-visible").textContent="Showing "+Math.min(list.length,100)+" of "+list.length+" matching messages; full sample has "+report.count+" messages.";
  for(const entry of list.slice(-100).reverse()){
   const article=document.createElement("article");article.className="review-entry";
   const paragraph=document.createElement("p");paragraph.textContent=entry.text;
   const metrics=document.createElement("small");metrics.textContent="Post "+entry.score+"/100 · Effect "+(entry.delta>0?"+":"")+entry.delta.toFixed(2)+" · "+(entry.reasons.map(r=>r.label).join(", ")||"Neutral");
   const url=MyVibeTrace.postLink(entry.uri);
   article.append(paragraph,metrics);
   if(url){const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="View source post";article.append(a)}
   $("review-entries").append(article);
  }
 }
 $("review-filter").addEventListener("change",renderTimeline);
 async function status(){
  const serial=++statusSerial;
  try{
   const response=await fetch("/account",{credentials:"same-origin",cache:"no-store"});
   if(!response.ok)throw new Error("Account endpoint unavailable");
   const account=await response.json();
   if(serial!==statusSerial)return;
   if(!account.linked||account.did!==ownerDid||csrf!==account.csrf){clearReview();ownerDid=account.linked?account.did:null;}
   if(csrf!==account.csrf||!account.linked||!account.aiAvailable)clearAI();
   csrf=account.linked?account.csrf:null;
   $("ai-preview").hidden=!account.linked||!account.aiAvailable;
   $("connect-section").hidden=!!account.linked;
   $("connected-section").hidden=!account.linked;
   $("status").textContent=account.linked?"Bluesky linked locally":"No connected account";
   $("did").textContent=account.linked?"Authenticated DID: "+account.did:"Connect using the official OAuth flow when your client metadata is configured.";
   $("plan-status").textContent=account.linked?"Development plan: "+(account.entitlements?.plan==="pro"?"Pro":"Free")+(account.enforcePro?". Detailed account archive review requires Pro.":". Beta features remain available during testing."):"";
   $("review-posts").hidden=!!account.enforcePro&&!account.entitlements?.archiveDetails;
   if($("review-posts").hidden){clearReview();$("review-status").textContent="Detailed archive review requires Pro. Basic local coaching and private scoring remain free.";}
   $("score-policy").textContent="Public MyVibes score and badge: unavailable; this login does not grant publication consent.";
  }catch(error){
   if(serial!==statusSerial)return;
   clearReview();clearAI();csrf=null;ownerDid=null;
   $("plan-status").textContent="";
   $("status").textContent="Cannot connect to the local account service.";
   $("connect-section").hidden=true;$("connected-section").hidden=true;
  }
 }
 $("review-posts").addEventListener("click",async()=>{
  if(!csrf)return;
  const serial=++reviewSerial,button=$("review-posts");
  button.disabled=true;
  $("review-summary").hidden=true;
  report=null;
  $("review-status").textContent="Requesting recent public posts for your authenticated account…";
  try{
   const requestCsrf=csrf,requestDid=ownerDid;
   const response=await fetch("/account/posts",{credentials:"same-origin",cache:"no-store",headers:{"x-myvibe-csrf":requestCsrf}});
   if(!response.ok)throw new Error(response.status===429?"Please retry in 15 seconds.":response.status===403?"Detailed archive review requires an active Pro plan.":"Post analysis unavailable.");
   const data=await response.json();
   if(serial!==reviewSerial||!csrf||csrf!==requestCsrf||ownerDid!==requestDid)return;
   const records=MyVibeOwnerReview.validatePayload(data,requestDid);
   report=records.length?MyVibeArchive.analyzeArchive(records,MyVibeTone,MyVibeHistory):null;
   $("review-summary").hidden=false;
   $("review-score").textContent=report?"Practice score from "+report.count+" posts: "+report.score+"/100":"No eligible public text posts in fetched pages";
   $("review-coverage").textContent=data.warning+" This is not a complete public reputation score or a judgment about the account owner.";
   const summary=report?MyVibeOwnerReview.summarize(report):null;
   $("review-breakdown").textContent=summary?summary.positive+" positive · "+summary.negative+" negative · "+summary.neutral+" neutral post signals.":"No posts to classify.";
   renderTimeline();

   $("review-status").textContent="Private local review completed. Nothing was published or saved.";
  }catch(error){if(serial===reviewSerial)$("review-status").textContent=error.message;}
  finally{if(serial===reviewSerial)button.disabled=false;}
 });
 $("clear-review").addEventListener("click",clearReview);
 $("disconnect").addEventListener("click",async()=>{
  if(!csrf)return;
  $("disconnect").disabled=true;
  statusSerial++;
  try{
   const response=await fetch("/disconnect",{method:"POST",credentials:"same-origin",headers:{"x-myvibe-csrf":csrf}});
   if(!response.ok)throw new Error("Disconnect failed");
   const result=await response.json();
   statusSerial++;csrf=null;clearAI();clearReview();await status();
   $("status").textContent=result.providerRevoked?"Local account disconnected; provider revocation reported successful.":"Local account disconnected. Provider revocation not confirmed; review connected apps in Bluesky.";
  }catch(error){$("disconnect-status").textContent="Could not disconnect. Try again.";}
  finally{$("disconnect").disabled=false;}
 });
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!$("disconnect").disabled)status();});
 setInterval(()=>{if(!document.hidden&&!$("disconnect").disabled)status();},30000);
 status();
})();