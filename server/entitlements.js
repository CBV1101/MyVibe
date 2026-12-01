"use strict";
// Billing integration must supply trusted records. No client-supplied plan,
// public reputation publication, or automatic draft collection is authorized.
function resolveEntitlements(record,now=Date.now()){
 const pro=record?.plan==="pro"&&record.status==="active"&&Number.isFinite(record.expiresAt)&&record.expiresAt>now;
 return Object.freeze({plan:pro?"pro":"free",localCoach:true,privateScore:true,archiveDetails:pro,publicBadge:false});
}
module.exports={resolveEntitlements};
