"use strict";
const {createHostedRuntime}=require("./hosted-runtime.js");
const {makeOAuthClient,configureOAuthStores}=require("./account-oauth.js");
function validate(env){
 if(env.MYVIBE_HOSTED_MODE!=="staging")throw Error("Staging only");
 const origin=new URL(env.MYVIBE_ORIGIN);
 if(origin.protocol!=="https:"||origin.origin!==env.MYVIBE_ORIGIN)throw Error("HTTPS origin required");
 const client=new URL(env.MYVIBE_ATPROTO_CLIENT_ID);
 if(client.href!==origin.origin+"/oauth/client.json")throw Error("Same-origin OAuth metadata required");
 if(!/^[a-f0-9]{64}$/i.test(env.MYVIBE_CSRF_KEY||"")||!env.MYVIBE_OAUTH_SESSION_FILE||!/^[a-f0-9]{64}$/i.test(env.MYVIBE_OAUTH_SESSION_KEY||"")||env.MYVIBE_CSRF_KEY.toLowerCase()===env.MYVIBE_OAUTH_SESSION_KEY.toLowerCase())throw Error("Distinct persistent secrets required");
 const database=new URL(env.DATABASE_URL);
 if(!["postgres:","postgresql:"].includes(database.protocol)||!["localhost","127.0.0.1","[::1]"].includes(database.hostname)||database.search)throw Error("Staging requires local PostgreSQL without URL options");
 if(!["0","1",undefined].includes(env.MYVIBE_ACCOUNT_AI))throw Error("Invalid AI flag");
 if(env.MYVIBE_ACCOUNT_AI==="1"&&(!env.OPENAI_API_KEY||!env.MYVIBE_MODEL))throw Error("AI configuration required");
 const port=Number(env.MYVIBE_PORT||4320);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error("Invalid port");
 return port;
}
async function start(env=process.env){
 const port=validate(env);
 const {Pool}=require("pg");
 const db=new Pool({connectionString:env.DATABASE_URL,max:10,connectionTimeoutMillis:5000,statement_timeout:5000});
 db.on("error",()=>process.stderr.write("Staging database connection interrupted.\n"));
 try{
  await db.query("SELECT id FROM mv_accounts LIMIT 0");
  // Lazy initialization avoids requiring our own HTTPS metadata before the listener starts.
  let clientPromise;
  const getClient=()=>clientPromise||(clientPromise=makeOAuthClient(env.MYVIBE_ATPROTO_CLIENT_ID,configureOAuthStores(env)).catch(e=>{clientPromise=null;throw e;}));
  const oauth={authorize:async(...args)=>(await getClient()).authorize(...args),callback:async(...args)=>(await getClient()).callback(...args)};
  const analyze=env.MYVIBE_ACCOUNT_AI==="1"?require("./ai.js").makeClient({apiKey:env.OPENAI_API_KEY,model:env.MYVIBE_MODEL}):null;
  const {server}=createHostedRuntime({env,db,oauth,analyze});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve);});
  let stopping;
  const close=()=>stopping||(stopping=(async()=>{await new Promise(r=>{server.close(r);server.closeAllConnections();});await db.end();})());
  return {server,close};
 }catch(e){await db.end();throw e;}
}
if(require.main===module)start().then(({close})=>{
 process.stdout.write("MyVibe staging listener ready on loopback.\n");
 for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>close().catch(()=>{process.exitCode=1;}));
}).catch(()=>{process.stderr.write("Staging startup failed; check configuration, metadata and database migration.\n");process.exitCode=1;});
module.exports={start,validate};
