'use strict';
// In-memory one-to-one call pairing. A deployment with multiple Node workers
// should move this state to a shared adapter/store before horizontal scaling.
const peers=new Map();
function reserve(a,b){if(!a||!b||a===b||peers.has(a)||peers.has(b))return false;peers.set(a,b);peers.set(b,a);return true;}
function isPaired(a,b){return peers.get(a)===b&&peers.get(b)===a;}
function release(a,b){if(!isPaired(a,b))return false;peers.delete(a);peers.delete(b);return true;}
function releaseByUser(a){const b=peers.get(a);if(!b)return null;peers.delete(a);if(peers.get(b)===a)peers.delete(b);return b;}
module.exports={reserve,isPaired,release,releaseByUser};
