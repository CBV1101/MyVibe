"use strict";
const path="/oauth/client.json";
function metadata(origin){
 const u=new URL(origin);
 if(u.protocol!=="https:"||u.origin!==origin)throw Error("Exact HTTPS origin required");
 return {client_id:origin+path,client_name:"MyVibe staging",client_uri:origin+"/",redirect_uris:[origin+"/oauth/callback"],grant_types:["authorization_code","refresh_token"],response_types:["code"],scope:"atproto",token_endpoint_auth_method:"none",application_type:"web",dpop_bound_access_tokens:true};
}
module.exports={metadata,path};
