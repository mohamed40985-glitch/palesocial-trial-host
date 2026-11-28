'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const multiplayer=fs.readFileSync(path.join(root,'src/multiplayer.js'),'utf8');
const nativeGame=fs.readFileSync(path.resolve(root,'../../android/app/src/main/java/com/palesocial/nativeapp/GameActivity.java'),'utf8');

assert.ok(multiplayer.includes('async function persistBotActions(c,tableId,driven,baseVersion,players)'),'bot notices must be persisted with player names');
assert.ok(multiplayer.includes('const speech=botSpeech(notice,driven.state,players||[])'),'persisted bot actions must carry spoken Arabic text');
assert.ok(multiplayer.includes("{type:notice.type,seat:notice.seat,name:notice.name,speech}"),'speech must be stored in the game event payload');
assert.ok(multiplayer.includes("router.get('/:tableId/notices'"),'native client needs a pollable notice endpoint');
assert.ok(multiplayer.includes("AND event_type='multiplayer:bot-action'"),'only authoritative bot moves are replayed');
assert.ok(multiplayer.includes("speech:String(r.payload?.speech||'')"),'notices endpoint must return speech');
assert.ok(nativeGame.includes('/notices?since='),'native game must poll bot speech notices');
assert.ok(nativeGame.includes('sound.speak('),'native game must speak bot notices with TextToSpeech');
console.log('bot play and voice notice tests passed');
