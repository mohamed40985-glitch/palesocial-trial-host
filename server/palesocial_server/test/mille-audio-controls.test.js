'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const client = fs.readFileSync(path.join(root, 'public/assets/palesocial-client.js'), 'utf8');
const soundMap = fs.readFileSync(path.join(root, 'games/AlfMile/SOUND_MAP_AR.txt'), 'utf8');

// Every core Mille sound must exist and be non-empty. Only the core `sounds/...`
// entries are counted here; the five distance-card substitutes are checked separately.
let mapped = 0;
for (const line of soundMap.split(/\r?\n/)) {
  const m = line.match(/^\s*[^:]+:\s*(sounds\/\S+)\s*$/);
  if (!m) continue;
  const file = path.join(root, 'games/AlfMile', m[1]);
  assert.ok(fs.existsSync(file), `missing Mille sound: ${m[1]}`);
  assert.ok(fs.statSync(file).size > 1024, `empty Mille sound: ${m[1]}`);
  mapped++;
}
assert.ok(mapped >= 20, `expected a complete core Mille sound map, found ${mapped}`);

// Each distance-card value now maps to a distinct, already-inventoried library400
// substitute. These are licensed-library effects, not copied APK audio.
const distanceSubstitutes = [
  [25, 'sounds/library400/Musical Effects/8_bit_chime_positive.wav'],
  [50, 'sounds/library400/Musical Effects/brass_chime_quick.wav'],
  [75, 'sounds/library400/Musical Effects/xylophone_chime_quick.wav'],
  [100, 'sounds/library400/Machines/hydraulic_up.wav'],
  [200, 'sounds/library400/Machines/hydraulic_down.wav']
];
for (const [miles, asset] of distanceSubstitutes) {
  const url = `/${asset.replaceAll(' ', '%20')}`;
  const file = path.join(root, asset);
  assert.ok(fs.existsSync(file), `missing ${miles}-mile library substitute: ${asset}`);
  assert.ok(fs.statSync(file).size > 1024, `invalid ${miles}-mile library substitute: ${asset}`);
  assert.ok(html.includes(`"distance${miles}": "${url}"`), `missing ${miles}-mile substitute URL: ${url}`);
}
for (const miles of [25, 50, 75, 100, 200]) {
  const deletedUrl = `/games/AlfMile/sounds/${miles}_miles.mp3`;
  assert.ok(!html.includes(deletedUrl), `deleted APK distance URL still mapped: ${deletedUrl}`);
  assert.ok(!soundMap.includes(`${miles}_miles.mp3`), `deleted APK distance path still documented: ${miles}_miles.mp3`);
}
assert.ok(html.includes("play('distance'+v,vol,1)"), 'distance cards must play their matching dedicated sound');

// All successful card families keep their own dedicated effects.
for (const marker of [
  "if(c.type==='distance')", "if(c.type==='hazard')",
  "else if(c.type==='remedy')", "else if(c.type==='safety')",
  "play('cardElectronic',0.62)", "play('cardElectronicBig',.7)",
  "play('immunity',.85)", "play('attackHit',.98)", "play('win',.95)"
]) assert.ok(html.includes(marker), `missing Mille card/audio route: ${marker}`);

// Horn and throttle remain hold-to-sound controls, with release/blur cleanup.
for (const marker of [
  "id='milleHorn'", "play('hornHold',.72,1,true)",
  "['pointerup','pointercancel','pointerleave','lostpointercapture']",
  "play('hornTap',.75)", "id='milleThrottle'",
  "throttleHeld=true", "throttleAudio=play('oldCar',.9,1.18,true)",
  "const throttleUp=()=>{throttleHeld=false;stop(throttleAudio);throttleAudio=null}",
  "t.addEventListener('blur',throttleUp)"
]) assert.ok(html.includes(marker), `missing Mille control behavior: ${marker}`);

// Gear and ignition are automatic: no manual D/P/B selector or gear state remains.
for (const marker of ["select id='milleGear'", "milleGear!=='D'", "milleGear='D'", "milleGear='P'", "__milleDrawWrapped"]) {
  assert.ok(!html.includes(marker), `manual gear/duplicate draw marker still present: ${marker}`);
}
assert.ok(html.includes("if(startsMoving&&legalStart){play('gearEngage',.86);play('engineIgnition',.95)"), 'gear and ignition must sound before the car starts moving');
assert.ok(html.includes("else if(wasMovingLocal&&!nowMoving){stopEngine();play('gearDisengage',.84)}"), 'gear disengage must sound after the car stops');
assert.ok(html.includes("if(pi===0&&startsMoving&&nowMoving)startEngine()"), 'engine loop must follow the verified moving state');

// Dedicated draw sound on every successful local, automatic and online draw path.
assert.ok(html.includes("milleCardDraw:'/games/AlfMile/sounds/card-draw.wav'"), 'missing dedicated Mille draw sound asset');
assert.ok(html.includes("if((mille?.hands?.[0]?.length||0)>before)play('cardDraw',.84)"), 'local draw must play the dedicated card sound');
assert.ok(html.includes("!window.__milleBotDrawSound&&(mille?.deck?.length||0)<deckBefore"), 'bot draw fallback must play the card sound');
assert.ok(html.includes("if(pi!==0&&mille?.drawn&&!window.__milleBotDrawSound)"), 'bot draw must play once before its card action');
assert.ok(html.includes("type==='draw')play(key==='mille'?'milleCardDraw':'table_card_draw',key==='mille'?.82:.7)"), 'online Mille draw must use the dedicated sound');
assert.ok(client.includes("PS_PLAY_TABLE_SOUND?.('milleCardDraw',.82)"), 'external multiplayer client must route Mille draw sound');
assert.ok(html.includes("Object.assign(window,{drawMille,playMille,discardMille,botMilleTurn"), 'Mille functions must be exposed so the separate audio pack can wrap them');
assert.ok(html.includes("Object.defineProperty(window,'mille',{configurable:true,get:()=>mille,set:v=>{mille=v}})"), 'Mille state must be exposed to the separate audio pack');
assert.ok(html.includes("window.PS_GAME_SOUNDS_ENABLED?.()===false||!src"), 'audio pack must read the sound setting from window, not closed-over state');
assert.ok(html.includes("(window.playMille||playMille)(0,i)"), 'card clicks must reach the wrapped Mille play handler');
assert.ok(html.includes("(window.playMille||playMille)(0,idx)"), 'legal-card verification must reach the wrapped Mille play handler');
assert.ok(html.includes("$('milleDraw').onclick=()=>(window.drawMille||drawMille)()"), 'draw button must reach the wrapped Mille draw handler');
assert.ok(html.includes("setTimeout(()=>(window.drawMille||drawMille)(),450)"), 'automatic extra-turn draw must reach the wrapped Mille draw handler');
assert.ok(html.includes("setTimeout(()=>(window.botMilleTurn||botMilleTurn)(),650)"), 'bot turns must reach the wrapped Mille bot handler');
assert.ok(html.includes("(window.discardMille||discardMille)(0,idx)"), 'discard choices must reach the wrapped Mille discard handler');

// Exact unplayable-card prompt and yes/no discard choice in local and online clients.
const question = 'لا يمكنك لعب هذه البطاقة هل تريد التخلص منها نعم او لا';
assert.ok(html.includes(question), 'local Mille prompt must use the exact wording');
assert.ok(client.includes(question), 'online Mille prompt must use the exact wording');
assert.ok(html.includes('id="milleDiscardYes" class="danger">نعم<') && html.includes('id="milleDiscardNo">لا<'), 'local prompt needs نعم / لا buttons');
assert.ok(client.includes("yes.textContent='نعم';no.textContent='لا'"), 'online prompt needs نعم / لا buttons');
assert.ok(html.includes("window.PS_MILLE_IS_UNPLAYABLE_ERROR=milleIsUnplayableError"), 'online errors must be filtered before offering discard');
assert.ok(client.includes("psMilleIsUnplayableError(e)"), 'external client must filter online errors before offering discard');
for (const marker of ['اسحب بطاقة أولاً', 'سيارتك منطلقة بالفعل', 'لا يوجد تحديد سرعة']) {
  assert.ok(html.includes(marker), `inline unplayable-error matcher missing: ${marker}`);
  assert.ok(client.includes(marker), `external unplayable-error matcher missing: ${marker}`);
}
assert.ok(html.includes("add('تخلّص من البطاقة المختارة'") && client.includes("add('تخلّص من البطاقة المختارة'"), 'online Mille needs one explicit discard choice after drawing');
assert.ok(!html.includes("add('تخلّص من '+(c.name||'البطاقة')") && !client.includes("add('تخلّص من '+(c.name||'البطاقة')"), 'discard must not be injected into every card callback');

// Trick, fuel, tire and repair effects remain present.
for (const marker of [
  "play('attackExplosion',.92)", "play('water',.88)",
  "play('waterBubble',.78)", "play('tireBurst',.95)",
  "play('airPump',.82)", "play('metalClang',.72)",
  "/sounds/library400/Items/air_pump.wav",
  "/sounds/library400/Materials/metal_clang.wav"
]) assert.ok(html.includes(marker), `missing required Mille audio route: ${marker}`);
console.log(`Mille audio controls tests passed (${mapped} core mapped sounds; 5 licensed distance substitutes; automatic gear, exact discard prompt and dedicated draw sound verified)`);
