/* Opt-in, user-initiated AI request. API key never enters the extension. */
importScripts("hosted-config.js");
const ENDPOINT="http://127.0.0.1:4317/analyze";
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message?.type!=="MYVIBE_AI_ANALYZE")return false;
 // Only accept messages from this extension's content scripts on supported sites.
 const url=sender?.url||"";
 if(/\/(?:messages?|messaging|inbox|chat|direct|messenger)(?:\/|\?|#|$)/i.test(url)){reply({error:"Private messaging excluded"});return false;}
 if(sender?.id!==chrome.runtime.id||sender?.frameId!==0){
  reply({error:"Unsupported sender"});return false;
 }
 if(!/^https:\/\/(x\.com|twitter\.com|www\.reddit\.com|www\.threads\.net|bsky\.app|www\.facebook\.com|www\.instagram\.com|www\.linkedin\.com|www\.youtube\.com|www\.tiktok\.com)\//.test(url)){
  reply({error:"Unsupported source"});return false;
 }
 chrome.storage.local.get({aiEnabled:false,aiToken:"",myvibeCoachSettings:{enabled:true,disabledSites:[]}},async ({aiEnabled,aiToken,myvibeCoachSettings})=>{
  if(chrome.runtime.lastError){reply({error:"Could not read privacy settings"});return;}
  const site=url.match(/^https:\/\/([^/]+)\//)[1].replace(/^www\./,"").replace(/^twitter\.com$/,"x.com");
  if(myvibeCoachSettings?.enabled===false||myvibeCoachSettings?.disabledSites?.includes?.(site)){
   reply({error:"AI is disabled for this site or in extension settings"});return;
  }
  const text=message.text,context=message.context??"";
  if(typeof text!=="string"||!text.trim()||text.length>3000||typeof context!=="string"||context.length>1500){
   reply({error:"Draft or context too long"});return;
  }
  let hosted=null;
  try{
   const origin=globalThis.MyVibeHostedOrigin;
   if(origin&&new URL(origin).origin===origin&&new URL(origin).protocol==="https:"){
    const {myvibeHostedCredential:c}=await chrome.storage.session.get("myvibeHostedCredential");
    if(c?.origin===origin&&typeof c.token==="string"&&/^[A-Za-z0-9_-]{43}$/.test(c.token)&&c.expires>Date.now())hosted=c;
   }
  }catch{reply({error:"Could not read connection"});return;}
  if(!aiEnabled){reply({error:"AI is disabled in extension settings"});return;}
  if(!hosted&&(!aiEnabled||!aiToken)){reply({error:"AI is disabled; connect an account or enable local AI first"});return;}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),14000);
  let revoked=false;
  const onSettingsChanged=(changes,area)=>{
   if(area==="session"&&changes.myvibeHostedCredential){revoked=true;controller.abort();return;}
   if(area!=="local")return;
   if((changes.aiEnabled&&changes.aiEnabled.newValue!==true)||(changes.aiToken&&changes.aiToken.newValue!==aiToken)||changes.myvibeCoachSettings){
    revoked=true;controller.abort();
   }
  };
  chrome.storage.onChanged.addListener(onSettingsChanged);
  try{
   const latest=await chrome.storage.local.get({aiEnabled:false,aiToken:"",myvibeCoachSettings:{enabled:true,disabledSites:[]}});
   if(revoked||!latest.aiEnabled||latest.aiToken!==aiToken||latest.myvibeCoachSettings?.enabled===false||latest.myvibeCoachSettings?.disabledSites?.includes?.(site))throw Error("Settings changed");
   if(hosted){
    const {myvibeHostedCredential:current}=await chrome.storage.session.get("myvibeHostedCredential");
    if(revoked||current?.token!==hosted.token||current.origin!==hosted.origin||current.expires<=Date.now())throw Error("Connection changed");
   }
   const response=await fetch(hosted?hosted.origin+"/v1/extension/analyze":ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(hosted?hosted.token:aiToken)},
     body:JSON.stringify(hosted?{text,context,consent:true}:{text,context}),signal:controller.signal,redirect:"error",credentials:"omit",cache:"no-store"});
   if(!response.ok)throw new Error("Local companion: "+response.status);
   const raw=await response.text();
   if(raw.length>16000)throw new Error("AI response too large");
   const parsed=JSON.parse(raw);
   const result=hosted?parsed?.analysis:parsed;
   if(!result||typeof result!=="object"||Array.isArray(result))throw new Error("Invalid AI response");
   if(revoked){reply({error:"AI request cancelled after settings changed"});return;}
   reply({result});
  }catch(_error){reply({error:"AI unavailable. Local analysis remains active."})}
  finally{clearTimeout(timeout);chrome.storage.onChanged.removeListener(onSettingsChanged)}
 });
 return true;
});
