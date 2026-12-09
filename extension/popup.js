const $=id=>document.getElementById(id);
function refresh(){
 chrome.storage.local.get({sharingPreference:{visibility:"private"}},({sharingPreference})=>{
  document.querySelector(".privacy:not([aria-label]) small").textContent=MyVibeSharing.description(sharingPreference);
 });
}
let lookup=0,account=null,challenge=null,proofEpoch=0,observed=null;
const accountKey="myvibeRememberedAccount";
function resetProof(){observed=null;$("remember-account").disabled=true;proofEpoch++;challenge=null;account=null;$("proof-start").disabled=true;$("proof-panel").hidden=true;$("proof-token").value="";$("proof-status").textContent="";$("proof-check").disabled=false;}
function hideProfile(){
 resetProof();
 for(const id of ["profile-score","profile-badge","profile-stats","profile-breakdown"])$(id).hidden=true;
 $("gauge-container").replaceChildren();$("badge-container").replaceChildren();
 $("empty").hidden=false;
}
$("profile-handle").addEventListener("input",()=>{stopAutoRefresh();lookup++;hideProfile();$("profile-fetch").disabled=false;$("profile-status").textContent="Enter a handle and analyze its public posts.";});
$("profile-form").addEventListener("submit",event=>{event.preventDefault();stopAutoRefresh();analyzeProfile($("profile-handle").value);});
async function analyzeProfile(actor){
 const id=++lookup;hideProfile();$("profile-fetch").disabled=true;
 $("profile-status").textContent="Retrieving public posts from Bluesky…";
 try{
  const result=await MyVibeBluesky.fetchPublicPosts(actor);
  if(id!==lookup)return;
  if(MyVibeBluesky.isDid(actor)&&result.profile.did!==actor)throw new Error("Account identity mismatch.");
  $("profile-handle").value=result.profile.handle;
  const report=MyVibeArchive.analyzeArchive(result.posts,MyVibeTone,MyVibeHistory);
  if(MyVibeBluesky.isDid(result.profile.did)){account=result.profile;$("proof-start").disabled=false;}
 if(!report.count)throw new Error("No usable public posts found.");
  $("score").textContent=report.score.toFixed(1);
  $("score-label").textContent=MyVibesGauge.label(report.score);
  $("count").textContent=report.count;
  $("share").textContent=Math.round(report.neutral/report.count*100)+"%";
  $("profile-breakdown").textContent=report.positive+" positive · "+report.neutral+" neutral · "+report.negative+" negative";
  $("gauge-container").replaceChildren(MyVibesGauge.createGauge(report.score));
  $("badge-container").replaceChildren(MyVibesGauge.createBadge(report.score));
  $("profile-status").textContent="@"+result.profile.handle+" · Private estimate · Ownership not verified · Limited feed"+(result.coverage?" · "+result.coverage.duplicates+" duplicates excluded · "+result.coverage.excluded+" other entries excluded · "+result.coverage.stopReason.replace(/_/g," "):"");
  for(const key of ["profile-score","profile-badge","profile-stats","profile-breakdown"])$(key).hidden=false;
  $("empty").hidden=true;
  recordTrend(actor,result.profile.did,report,id);
 }catch(error){if(id===lookup)$("profile-status").textContent=error.message||"Lookup failed.";}
 finally{if(id===lookup)$("profile-fetch").disabled=false;}
}
document.getElementById("getting-started").addEventListener("click",()=>chrome.tabs.create({url:chrome.runtime.getURL("welcome.html")}));
document.getElementById("data-controls").addEventListener("click",()=>chrome.tabs.create({url:chrome.runtime.getURL("data.html")}));
document.getElementById("ai-settings").addEventListener("click",()=>chrome.tabs.create({url:chrome.runtime.getURL("ai-settings.html")}));
document.getElementById("insights").addEventListener("click",()=>chrome.runtime.openOptionsPage());
document.getElementById("clear").addEventListener("click",()=>{
 if(confirm("Delete your locally saved vibe history?"))chrome.storage.local.remove("myvibeHistory",refresh);
});
refresh();

const siteKey="myvibeCoachSettings";
const defaults={enabled:true,disabledSites:[]};
function normalized(value){
 return {enabled:value?.enabled!==false,disabledSites:Array.isArray(value?.disabledSites)?value.disabledSites.filter(x=>["x.com","reddit.com","threads.net","bsky.app","facebook.com","instagram.com","linkedin.com","youtube.com","tiktok.com"].includes(x)):[]};
}
function showControls(value){
 const settings=normalized(value),site=document.getElementById("site-choice").value;
 document.getElementById("coach-enabled").checked=settings.enabled;
 document.getElementById("site-enabled").disabled=!site;
 document.getElementById("site-enabled").checked=!settings.disabledSites.includes(site);
}
function saveControl(update){
 chrome.storage.local.get({[siteKey]:defaults},data=>{
  const next=update(normalized(data[siteKey]));
  chrome.storage.local.set({[siteKey]:next},()=>{
   document.getElementById("coach-status").textContent=chrome.runtime.lastError?"Could not save settings. Try again.":"Settings saved locally.";
   if(!chrome.runtime.lastError)showControls(next);
  });
 });
}
document.getElementById("coach-enabled").addEventListener("change",event=>{const enabled=event.target.checked;saveControl(s=>({...s,enabled}));});
document.getElementById("site-choice").addEventListener("change",()=>chrome.storage.local.get({[siteKey]:defaults},data=>showControls(data[siteKey])));
document.getElementById("site-enabled").addEventListener("change",event=>{
 const site=document.getElementById("site-choice").value;
 if(!site)return;
 const enabled=event.target.checked;
 saveControl(s=>({...s,disabledSites:enabled?s.disabledSites.filter(x=>x!==site):[...new Set([...s.disabledSites,site])]}));
});
chrome.storage.local.get({[siteKey]:defaults},data=>showControls(data[siteKey]));

$("proof-start").addEventListener("click",()=>{
 if(!account)return;
 stopAutoRefresh();observed=null;$("remember-account").disabled=true;proofEpoch++;challenge=MyVibeAccountProof.createChallenge(account.did);
 $("proof-token").value=challenge.token;$("proof-panel").hidden=false;
 $("proof-check").disabled=false;$("proof-status").textContent="Code expires in 15 minutes. Keep this dashboard open.";
});
$("proof-cancel").addEventListener("click",()=>{
 observed=null;$("remember-account").disabled=true;proofEpoch++;challenge=null;$("proof-panel").hidden=true;$("proof-token").value="";
 $("proof-check").disabled=false;$("proof-status").textContent="Local verification cleared.";
});
$("proof-check").addEventListener("click",async()=>{
 if(!account||!challenge)return;
 const epoch=++proofEpoch,c=challenge;
 $("proof-check").disabled=true;
 try{
  if(Date.now()>=c.expiresAt)throw new Error("Code expired. Generate a new one.");
  const feed=await MyVibeBluesky.fetchPublicPosts(c.did);
  if(epoch!==proofEpoch)return;
  const proof=feed.profile.did===c.did&&MyVibeAccountProof.checkChallenge(c,feed.posts);
  if(!proof)throw new Error("Matching post not found or code expired. Check again or generate a new code.");
  observed={did:c.did,handle:feed.profile.handle,checkedAt:proof.checkedAt};$("remember-account").disabled=false;
  challenge=null;$("proof-token").value="";$("proof-check").disabled=true;
  $("proof-status").textContent="Local account control observed. Not a verified login or public reputation score. You may delete the verification post.";
 }catch(error){if(epoch===proofEpoch){$("proof-status").textContent=error.message;$("proof-check").disabled=false;}}
});

$("open-account-tab").addEventListener("click",()=>chrome.tabs.create({url:chrome.runtime.getURL("popup.html")+"?dashboard=1"}));
if(new URLSearchParams(location.search).get("dashboard")==="1"){
 $("open-account-tab").hidden=true;$("account-tab-hint").hidden=true;
 document.body.style.width="min(100%, 560px)";document.body.style.margin="24px auto";
}

function validRemembered(a){return !!a&&MyVibeBluesky.isDid(a.did)&&typeof a.handle==="string"&&a.kind==="local_control_observation"&&a.publicEligible===false;}
function showRemembered(){
 chrome.storage.local.get({[accountKey]:null},data=>{
  const a=data[accountKey];
  $("refresh-remembered").disabled=!validRemembered(a);
  $("remembered-account").textContent=validRemembered(a)?"Remembered: @"+a.handle+" · historical local observation, not an authenticated account.":"No account remembered.";
 });
}
$("remember-account").addEventListener("click",()=>{
 if(!observed)return;
 const value={...observed,kind:"local_control_observation",publicEligible:false};
 const epoch=proofEpoch;
 checkpointLock(async()=>{
  if(epoch!==proofEpoch||!observed||observed.did!==value.did)return;
  const data=await storageRead({[accountKey]:null,[savedTrendKey]:null});
  if(epoch!==proofEpoch||!observed||observed.did!==value.did)return;
  const mismatched=!!data[savedTrendKey]&&data[savedTrendKey].did!==value.did;
  // Publish identity and invalidation together; no observer should see a new identity
  // paired with the previous account's saved rows.
  await storageWrite(mismatched?{[accountKey]:value,[savedTrendKey]:null}:{[accountKey]:value});
  if(mismatched)await storageRemove(savedTrendKey);
  showRemembered();
 });
});
$("forget-account").addEventListener("click",()=>{
 stopAutoRefresh();clearTrends();
 lookup++;hideProfile();$("profile-fetch").disabled=false;$("profile-status").textContent="Account cleared.";
 checkpointLock(async()=>{await storageRemove([accountKey,"myvibeSavedTrends"]);showRemembered();});
});
showRemembered();

$("refresh-remembered").addEventListener("click",()=>{
 stopAutoRefresh();
 const epoch=lookup;
 chrome.storage.local.get({[accountKey]:null},data=>{
  if(epoch!==lookup||!validRemembered(data[accountKey]))return;
  analyzeProfile(data[accountKey].did);
 });
});
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=="local"||!changes[accountKey])return;
 stopAutoRefresh();clearTrends();
 if(!changes[accountKey].newValue){lookup++;hideProfile();$("profile-fetch").disabled=false;$("profile-status").textContent="Remembered account removed.";}
 showRemembered();
});

let autoTimer=null,autoEpoch=0,autoBusy=false;
function stopAutoRefresh(){
 autoEpoch++;
 if(autoTimer!==null)clearInterval(autoTimer);
 autoTimer=null;
 $("auto-refresh").checked=false;
 $("auto-refresh-status").textContent="";
}
async function autoTick(epoch){
 if(epoch!==autoEpoch||document.hidden||$("profile-fetch").disabled||challenge||autoBusy)return;
 autoBusy=true;
 chrome.storage.local.get({[accountKey]:null},async data=>{
  try{
  if(epoch!==autoEpoch||document.hidden||$("profile-fetch").disabled||challenge)return;
  if(chrome.runtime.lastError){stopAutoRefresh();return;}
  if(!validRemembered(data[accountKey])){stopAutoRefresh();return;}
  await analyzeProfile(data[accountKey].did);
  if(epoch===autoEpoch)$("auto-refresh-status").textContent="Automatic refresh enabled while this dashboard is visible.";
  }finally{autoBusy=false;}
 });
}
if(new URLSearchParams(location.search).get("dashboard")==="1")$("auto-refresh-label").hidden=false;
$("auto-refresh").addEventListener("change",()=>{
 const enabled=$("auto-refresh").checked;
 stopAutoRefresh();
 if(!enabled)return;
 $("auto-refresh").checked=true;
 const epoch=autoEpoch;
 autoTimer=setInterval(()=>autoTick(epoch),15*60*1000);
 $("auto-refresh-status").textContent="Automatic refresh enabled while this dashboard is visible.";
 autoTick(epoch);
});
window.addEventListener("pagehide",stopAutoRefresh);

let trendRows=[],trendDid=null,trendEpoch=0;
function renderTrends(){
 const summary=MyVibeSnapshots.summarize(trendRows);
 $("trend-chart").replaceChildren(...(trendRows.length?[MyVibeTrendChart.render(trendRows)]:[]));
 $("trend-summary").textContent=summary.count+" daily snapshots"+(summary.delta===null?"":" · change "+(summary.delta>0?"+":"")+summary.delta+" points");
 $("trend-list").replaceChildren(...trendRows.map(s=>{
  const li=document.createElement("li");li.textContent=new Date(s.at).toISOString().slice(0,10)+" · "+s.score.toFixed(1)+" / 100 · "+s.count+" posts";return li;
 }));
}
function clearTrends(){trendEpoch++;trendRows=[];trendDid=null;$("track-trends").checked=false;renderTrends();}
function recordTrend(actor,did,report,id){
 if(!$("track-trends").checked||actor!==did||!MyVibeBluesky.isDid(did))return;
 const epoch=trendEpoch;
 chrome.storage.local.get({[accountKey]:null},data=>{
  if(chrome.runtime.lastError||id!==lookup||epoch!==trendEpoch||!$("track-trends").checked||!validRemembered(data[accountKey])||data[accountKey].did!==did)return;
  if(trendDid!==did){trendRows=[];trendDid=did;}
  trendRows=MyVibeSnapshots.append(trendRows,report);renderTrends();
 });
}
if(new URLSearchParams(location.search).get("dashboard")==="1")$("session-trends").hidden=false;
$("track-trends").addEventListener("change",()=>{if(!$("track-trends").checked)clearTrends();});
$("clear-trends").addEventListener("click",clearTrends);
window.addEventListener("pagehide",clearTrends);
renderTrends();

const savedTrendKey="myvibeSavedTrends";
// Serialize checkpoint operations across extension dashboards. Fail closed if unavailable.
function checkpointLock(fn){if(!navigator.locks){trendStatus("Private history storage is unavailable in this browser.");return;}navigator.locks.request("myvibe-checkpoints",fn).catch(()=>trendStatus("Private history operation failed."));}
function storageRead(defaults){return new Promise((resolve,reject)=>chrome.storage.local.get(defaults,d=>chrome.runtime.lastError?reject(new Error("Storage read failed")):resolve(d)));}
function storageRemove(keys){return new Promise((resolve,reject)=>chrome.storage.local.remove(keys,()=>chrome.runtime.lastError?reject(new Error("Storage removal failed")):resolve()));}
function storageWrite(values){return new Promise((resolve,reject)=>chrome.storage.local.set(values,()=>chrome.runtime.lastError?reject(new Error("Storage write failed")):resolve()));}
function trendStatus(message){$("saved-trends-status").textContent=message;}
$("save-trends").addEventListener("click",()=>{
 if(!trendDid||!trendRows.length||!$("track-trends").checked){trendStatus("Track a remembered account first.");return;}
 const epoch=trendEpoch,did=trendDid,rows=MyVibeSnapshots.retained(trendRows);
 checkpointLock(async()=>{
  const data=await storageRead({[accountKey]:null});
  if(epoch!==trendEpoch||!validRemembered(data[accountKey])||data[accountKey].did!==did)return;
  await storageWrite({[savedTrendKey]:{version:1,did,consent:true,rows}});
  trendStatus("Private history saved on this device.");
 });
});
$("restore-trends").addEventListener("click",()=>{
 const epoch=trendEpoch;
 checkpointLock(async()=>{
  const data=await storageRead({[accountKey]:null,[savedTrendKey]:null});
  if(epoch!==trendEpoch)return;
  const a=data[accountKey],saved=validRemembered(a)&&MyVibeSnapshots.readAccount(data[savedTrendKey],a.did);
  if(!saved){trendStatus("No matching saved history.");return;}
  if(saved.rows.length)await storageWrite({[savedTrendKey]:saved});
  else await storageRemove(savedTrendKey);
  if(epoch!==trendEpoch)return;
  trendRows=saved.rows;trendDid=a.did;renderTrends();trendStatus(saved.rows.length?"Loaded private history. Enable tracking to collect new snapshots.":"No comparable saved scores remain.");
 });
});
$("delete-trends").addEventListener("click",()=>{
 clearTrends();
 checkpointLock(async()=>{await storageRemove(savedTrendKey);trendStatus("Saved history deleted.");});
});
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area!=="local")return;
 if(changes[accountKey]&&changes[accountKey].oldValue?.did!==changes[accountKey].newValue?.did)checkpointLock(async()=>{
  const d=await storageRead({[accountKey]:null,[savedTrendKey]:null});
  if(d[savedTrendKey]&&(!validRemembered(d[accountKey])||d[savedTrendKey].did!==d[accountKey].did))await storageRemove(savedTrendKey);
 });
 if(changes[savedTrendKey]&&!changes[savedTrendKey].newValue){clearTrends();trendStatus("Saved history removed.");}
});

// Development-only launcher. Never transfer draft text or credentials in a URL.
const hostedOpen=document.getElementById("hosted-open");
if(hostedOpen){
 const origin=globalThis.MyVibeHostedOrigin;
 let destination=null;
 try{const u=new URL(origin);if(u.protocol==="https:"&&u.origin===origin)destination=u.origin+"/";}catch{}
 hostedOpen.disabled=!destination;
 document.getElementById("hosted-status").textContent=destination?"Opens "+destination:"Staging endpoint not configured.";
 hostedOpen.addEventListener("click",()=>{if(destination)chrome.tabs.create({url:destination});});
}

if(hostedOpen){
 const start=document.getElementById("hosted-start-pair"),redeem=document.getElementById("hosted-redeem"),challenge=document.getElementById("hosted-challenge"),code=document.getElementById("hosted-code"),status=document.getElementById("hosted-status");
 const origin=globalThis.MyVibeHostedOrigin;
 const valid=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{43}$/.test(v);
 const encode=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 let verifier=null,epoch=0;
 start.disabled=hostedOpen.disabled;
 start.addEventListener("click",async()=>{
  const current=++epoch;verifier=null;redeem.disabled=true;challenge.value="";code.value="";
  try{
   const next=encode(crypto.getRandomValues(new Uint8Array(32)));
   const digest=encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(next))));
   if(current!==epoch)return;
   verifier=next;challenge.value=digest;redeem.disabled=false;status.textContent="Copy challenge to the connected coach, then paste its approved code here. Keep this dashboard open.";
  }catch{status.textContent="Could not generate challenge.";}
 });
 redeem.addEventListener("click",async()=>{
  if(!verifier||!valid(code.value)||hostedOpen.disabled)return;
  const current=++epoch,body={code:code.value,verifier};verifier=null;code.value="";challenge.value="";redeem.disabled=true;
  try{
   const res=await fetch(origin+"/v1/extension/exchange",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),credentials:"omit",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(current!==epoch)return;
   if(!valid(data.credential)||data.expiresIn!==900)throw Error();
   await chrome.storage.session.set({myvibeHostedCredential:{origin,token:data.credential,expires:Date.now()+900000}});
   if(current===epoch)status.textContent="Paired for 15 minutes. Use the optional AI analysis button in a supported composer.";
  }catch{if(current===epoch)status.textContent="Pairing failed. Generate a new challenge; staging host permission is required.";}
 });
 document.getElementById("hosted-forget").addEventListener("click",async()=>{
  epoch++;verifier=null;challenge.value="";code.value="";redeem.disabled=true;
  await chrome.storage.session.remove("myvibeHostedCredential");status.textContent="Local connection forgotten.";
 });
}
