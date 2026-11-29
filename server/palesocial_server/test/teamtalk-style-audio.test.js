'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const clientRoot=path.resolve(root,'../..');
const html=fs.readFileSync(path.join(clientRoot,'public/index.html'),'utf8');
const rootHtml=fs.readFileSync(path.join(clientRoot,'index.html'),'utf8');
const engine=fs.readFileSync(path.join(clientRoot,'public/assets/ps-audio.js'),'utf8');
const rootEngine=fs.readFileSync(path.join(clientRoot,'assets/ps-audio.js'),'utf8');
const client=fs.readFileSync(path.join(clientRoot,'public/assets/palesocial-client.js'),'utf8');
const rootClient=fs.readFileSync(path.join(clientRoot,'assets/palesocial-client.js'),'utf8');
const cityClient=fs.readFileSync(path.join(clientRoot,'games/CityShadows/city-client.js'),'utf8');
const cityHtml=fs.readFileSync(path.join(clientRoot,'games/CityShadows/index.html'),'utf8');
const realtime=fs.readFileSync(path.join(root,'src/realtime.js'),'utf8');
const cityServer=fs.readFileSync(path.join(root,'src/city.js'),'utf8');

assert.equal(html,rootHtml,'public/index.html and index.html must stay identical');
assert.equal(engine,rootEngine,'audio engine and its static mirror must stay identical');
assert.equal(client,rootClient,'palesocial client and its static mirror must stay identical');

// Browser-native engine: no proprietary TeamTalk DLL or installer is shipped.
assert.match(html,/<script src="assets\/ps-audio\.js"><\/script>/);
assert.ok(!/TeamTalk5\.dll|TeamTalk_v5\.22|ttserver/i.test(engine),'no proprietary TeamTalk binaries may be bundled');
assert.match(engine,/echoCancellation:false,noiseSuppression:false,autoGainControl:false/);
assert.match(engine,/state\.process\s*\?\s*\{echoCancellation:true,noiseSuppression:false,autoGainControl:false\}\s*:\s*\{echoCancellation:false,noiseSuppression:false,autoGainControl:false\}/);
assert.doesNotMatch(engine,/sampleRate:48000,channelCount:1/);
assert.match(engine,/async function deadline\(promise,ms,fallback\)/);
assert.match(engine,/setTimeout\(\(\)=>\{settled=true;reject\(Error\('انتهت مهلة فتح الميكروفون\.'\)\)\},ms\|\|8000\)/);
assert.ok(!/KEY_MANUAL_INPUT|manualInput|inputSelect/.test(engine),'no manual microphone choice remains; selection is silent and automatic');
assert.doesNotMatch(engine,/highpass\.frequency\.value=85/);
assert.doesNotMatch(engine,/createDynamicsCompressor\(\)/);
assert.match(engine,/No Web Audio transformation/);
assert.match(engine,/async function chooseBest\(limit\)/);
assert.match(engine,/slice\(0,Math\.max\(1,Math\.min\(limit\|\|3,3\)\)\)/,'the three best input devices are shortlisted');
assert.match(engine,/setSinkId\(deviceId\|\|''\)/);
assert.match(engine,/direct:\[\[587\.33/);
assert.match(engine,/group:\[\[523\.25/);
assert.match(engine,/window\.PSAudio=\{openMic,stopMic,chooseBest,measure/);

// Every microphone entry point uses the same engine, including the optional static client.
assert.match(client,/async function openNaturalMic\(\)/);
assert.match(client,/if\(window\.PSAudio\?\.openMic\)return window\.PSAudio\.openMic\(\)/);
assert.match(client,/await window\.PSAudio\?\.applyOutput\?\.\(a\)/);
assert.doesNotMatch(client,/getUserMedia\(\{audio:\{echoCancellation:true,noiseSuppression:true,autoGainControl:true\}\}\)/);
assert.match(cityClient,/window\.parent\?\.PSAudio\?\.openMic\?await window\.parent\.PSAudio\.openMic\(\)/);
assert.match(cityClient,/echoCancellation:false,noiseSuppression:false,autoGainControl:false/);
assert.doesNotMatch(cityClient,/getUserMedia\(\{audio:\{echoCancellation:true,noiseSuppression:true,autoGainControl:true\}\}\)/);
assert.match(cityClient,/a\.dataset\.liveCall='1'/);
assert.match(cityClient,/a\.muted=false;if\(!same\)\{a\.srcObject=stream/);
assert.doesNotMatch(cityClient,/a\.muted=!settings\.players/);
assert.match(cityClient,/window\.parent\?\.PSAudio\?\.setPlayerSounds\?\.\(settings\.players\)/);
assert.match(cityHtml,/أصوات الريبوتات والرسائل/);
assert.match(html,/tableVoiceStream=await window\.PSAudio\.openMic\(\)/);
assert.match(html,/groupLocalStream=await window\.PSAudio\.openMic\(\)/);
assert.match(html,/localStream=await window\.PSAudio\.openMic\(\)/);
assert.match(html,/const stream=await window\.PSAudio\.openMic\(\{raw:true\}\)/);
assert.match(html,/window\.PSAudio\?\.stopMic\(tableVoiceStream\)/);
assert.match(html,/window\.PSAudio\?\.stopMic\(groupLocalStream\)/);
assert.match(html,/window\.PSAudio\?\.stopMic\(localStream\)/);
assert.match(html,/window\.PSAudio\?\.applyOutput\(a\)/);

// Call continuity: no microphone probing storm, no stale-device delay, and ICE recovery instead of dropping the call.
assert.match(engine,/Never probe several microphones in parallel at call start/);
assert.match(engine,/candidate\.constraints,candidate\.timeout/);
assert.match(engine,/audioConstraints\(undefined,false\),timeout:15000/);
assert.doesNotMatch(engine,/if\(opts\.deviceId\)candidates\.push\(audioConstraints\(opts\.deviceId,true\)\);\s*else if\(state\.autoInput\)/);
assert.match(engine,/resumeContexts/);
assert.match(html,/const FALLBACK_STUN=\[\{urls:'stun:stun\.l\.google\.com:19302'\}/);
assert.match(html,/async function restartDirectCall\(forceOffer=false\)/);
assert.match(html,/createOffer\(\{iceRestart:true\}\)/);
assert.match(html,/data\.signal\?\.restart/);
assert.match(html,/oniceconnectionstatechange=\(\)=>/);
assert.match(html,/const localHost=\['localhost','127\.0\.0\.1'\]/);
assert.match(html,/function resumeCallPlayback\(\)/);
assert.match(html,/document\.addEventListener\('visibilitychange'/);
assert.match(html,/25000\);status\('انقطع الاتصال بالخادم؛ الصوت يستمر مؤقتاً/);
assert.match(html,/resumeCallPlayback\(\);if\(pc&&localStream&&socket\.connected\)restartDirectCall\(\)/);
assert.match(html,/async function restartGroupPeer\(id,forceOffer=false\)/);
assert.match(html,/async function restartTableVoicePeer\(id,forceOffer=false\)/);
assert.match(html,/function attachRemoteAudio\(id,stream,label\)\{[\s\S]{0,300}const same=a\.srcObject===stream&&!a\.paused/);
assert.match(cityClient,/const CITY_STUN=\[\{urls:'stun:stun\.l\.google\.com:19302'\}/);
assert.match(cityClient,/socket\.on\('city:voice:peers',list=>\{list\.forEach\(p=>createVoicePeer\(p,true\)\)/);
assert.match(cityClient,/async function restartCityVoicePeer\(id,forceOffer=false\)/);
assert.match(cityClient,/socket\.on\('city:voice:peer-left'/);
assert.match(cityClient,/socket\??\.emit\('city:voice:leave'/);
assert.match(cityServer,/!validSignal\(signal\)/);
assert.match(cityServer,/socket\.on\('city:voice:leave'/);
assert.match(cityServer,/city:voice:peer-left/);

// Distinct ringing and in-call earpiece/speaker routing.
assert.match(html,/window\.PSAudio\?\.ring\('direct'\)/);
assert.match(html,/window\.PSAudio\?\.ring\('group'\)/);
assert.match(html,/window\.PSAudio\?\.stopRing\(\)/);
// Microphone/call settings live only under the main More menu, never inside chat or table voice rooms.
assert.ok(html.includes('<button id="micSettingsOpen">المايكروفون</button>'),'More menu must expose the microphone settings item');
assert.ok(!/button\('إعدادات المايك'/.test(html));
assert.ok(!/button\('سماعة المكالمة'/.test(html));
assert.ok(!/button\('السبيكر'/.test(html));
assert.ok(!/window\.PSAudio\?\.settings\(box,say\)/.test(html));
assert.ok(!/window\.PSAudio\?\.settings\(b,status\)/.test(html));
assert.ok(html.includes("socket.on('group:call:ringing',d=>{"),'client must handle group ringing');
assert.ok(realtime.includes("socket.on('group:call:ring',async({groupId}={})=>{"),'server must relay group ringing');
assert.ok(realtime.includes("emit('group:call:ringing'"),'server must emit group ringing');
assert.ok(realtime.includes("io.to('groupcall:'+groupId).except(socket.id)"),'group ringing must exclude the caller');

// Game/player sound controls live only in the main More menu.
assert.ok(html.includes('<button id="soundsSettingsOpen">الأصوات</button>'),'More menu must expose the sounds settings item');
assert.match(html,/\$\('soundsSettingsOpen'\)\.onclick=/);
assert.match(html,/window\.PS_OPEN_SOUNDS=\(host,say\)=>/);
assert.match(html,/volume\.min='80';volume\.max='100'/);
assert.match(html,/document\.createTextNode\('ايقاف اصوات اللعبة'\)/);
assert.match(html,/document\.createTextNode\('أصوات الريبوتات والرسائل الصوتية'\)/);
assert.match(engine,/function playersEnabled\(\)/);
assert.match(engine,/function setPlayerSounds\(value\)/);
assert.match(engine,/function applyPlayerMute\(\)/);
assert.match(engine,/playersEnabled,setPlayerSounds,applyPlayerMute\}/);
assert.match(html,/function playerVoicesMuted\(\)/);
assert.match(html,/if\(window\.PS_VOICE_ALLOWED\?\.\(\)===false\|\|playerVoicesMuted\(\)\|\|!window\.speechSynthesis\|\|!text\)return;/,'table-game TTS must be gated to CityShadows');
assert.match(html,/a\.dataset\.liveCall='1'/);
assert.match(html,/const same=a\.srcObject===stream&&!a\.paused;a\.muted=false;if\(!same\)\{a\.srcObject=stream\|\|null/);
assert.match(html,/function unlockCallAudio\(\)\{document\.querySelectorAll\('audio\[data-remote-call\]'\)\.forEach/);
assert.doesNotMatch(html,/dataset\.remoteCall='1'[\s\S]{0,160}playerVoicesMuted\(\)/,'live call audio must never follow the player-sounds mute setting');
assert.match(engine,/audio\[data-player-voice\]:not\(\[data-remote-call\]\)/);
assert.match(engine,/querySelectorAll\('audio\[data-remote-call\]'\)\.forEach\(audio=>\{audio\.muted=false;\}\)/);
assert.doesNotMatch(html,/تفعيل أصوات اللعبة والمكالمات/);

// Calls and incoming rings occupy a real full-screen page; minimizing dismisses it.
assert.match(html,/#callPage\{position:fixed;inset:0/);
assert.match(html,/function showCallPage\(\{title,name,note,actions=\[\]\}\)/);
assert.match(html,/row\.append\(callPageButton\('تصغير',minimizeCallPage\)\)/);
assert.match(html,/function minimizeCallPage\(\)/);
assert.match(html,/showCallPage\(\{[\s\S]*?title:'مكالمة صوتية واردة'/);
assert.match(html,/showCallPage\(\{[\s\S]*?title:'مكالمة جماعية واردة'/);

console.log('Browser-native best-microphone engine, call routing, distinct ringtones, sounds menu and full-screen call tests passed');
