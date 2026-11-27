'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validSignal(signal){
 if(!signal||typeof signal!=='object'||Array.isArray(signal))return false;
 let encoded;try{encoded=JSON.stringify(signal);}catch{return false;}
 if(!encoded||Buffer.byteLength(encoded,'utf8')>65536)return false;
 const keys=Object.keys(signal);
 // WebRTC session descriptions, ICE candidates and tiny call-control messages.
 // Control messages stay allowlisted so they cannot carry arbitrary data.
 if(keys.length===1&&keys[0]==='hangup')return signal.hangup===true;
 if(keys.length===1&&keys[0]==='restart')return signal.restart===true;
 if(typeof signal.type==='string'&&['offer','answer','pranswer','rollback'].includes(signal.type))
  return typeof signal.sdp==='string'&&signal.sdp.length<=60000&&keys.every(k=>['type','sdp'].includes(k));
 if(typeof signal.candidate==='string'&&signal.candidate.length<=4096)
  return keys.every(k=>['candidate','sdpMid','sdpMLineIndex','usernameFragment'].includes(k))&&
   (signal.sdpMid==null||typeof signal.sdpMid==='string')&&
   (signal.sdpMLineIndex==null||Number.isInteger(signal.sdpMLineIndex))&&
   (signal.usernameFragment==null||typeof signal.usernameFragment==='string');
 return false;
}
module.exports={UUID,validSignal};
