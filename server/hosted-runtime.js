"use strict";
const {createRepository}=require("./db/repository.js");
const {createHostedSessions}=require("./hosted-sessions.js");
const {createHostedOAuth}=require("./hosted-oauth.js");
const {createHostedAPI}=require("./hosted-api.js");
function createHostedRuntime({env,db,oauth,analyze=null}){
 if(env.MYVIBE_HOSTED_MODE!=="staging")throw Error("Only staging mode is supported");
 const origin=env.MYVIBE_ORIGIN;
 const url=new URL(origin);
 if(url.protocol!=="https:"||url.origin!==origin)throw Error("Exact HTTPS origin required");
 if(!/^[a-f0-9]{64}$/i.test(env.MYVIBE_CSRF_KEY||""))throw Error("Stable CSRF key required");
 if(typeof oauth?.authorize!=="function"||typeof oauth?.callback!=="function")throw Error("OAuth client required");
 if(analyze!==null&&typeof analyze!=="function")throw Error("Invalid analyzer");
 const repository=createRepository(db);
 const sessions=createHostedSessions(repository,{csrfKey:Buffer.from(env.MYVIBE_CSRF_KEY,"hex")});
 const oauthFlow=createHostedOAuth({oauth,sessions});
 if(![undefined,"0","1"].includes(env.MYVIBE_BILLING_TEST))throw Error("Invalid billing flag");
 const adapter=env.MYVIBE_BILLING_TEST==="1"?require("./billing.js").createBilling({secret:env.STRIPE_SECRET_KEY,monthly:env.MYVIBE_PRICE_MONTHLY,annual:env.MYVIBE_PRICE_ANNUAL,origin}):null;
 const billing=adapter?require("./billing-checkout-guard.js").guardCheckout({db,billing:adapter}):null;
 const webhook=billing?{verify:require("./billing-events.js").createEventVerifier({secret:env.STRIPE_WEBHOOK_SECRET}),reconcile:require("./billing-reconcile.js").createReconciler({db,secret:env.STRIPE_SECRET_KEY,monthly:env.MYVIBE_PRICE_MONTHLY,annual:env.MYVIBE_PRICE_ANNUAL})}:null;
 const parseLimit=(value,fallback)=>{if(value===undefined)return fallback;if(!/^\d{1,6}$/.test(value)||Number(value)<1)throw Error("Invalid allowance");return Number(value);};
 const limit=parseLimit(env.MYVIBE_FREE_DAILY_LIMIT,20),proLimit=parseLimit(env.MYVIBE_PRO_DAILY_LIMIT,100);
 const server=createHostedAPI({origin,sessions,repository,oauthFlow,analyze,billing,webhook,limit,proLimit});
 server.requestTimeout=15000;
 server.headersTimeout=10000;
 server.keepAliveTimeout=5000;
 return {server,repository,sessions};
}
module.exports={createHostedRuntime};
