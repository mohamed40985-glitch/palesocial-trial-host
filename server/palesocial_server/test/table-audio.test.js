'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');

const dominoAssets = [
  ['domino_draw', 'games/shared-audio/card-draw.wav'],
  ['domino_place', 'sounds/library400/Card and Board/chips_place_1.wav'],
  ['domino_double', 'sounds/library400/Card and Board/chips_stack.wav'],
  ['domino_pass', 'sounds/library400/Musical Effects/8_bit_chime_quick.wav'],
  ['domino_block', 'sounds/library400/Retro/power_down.wav'],
  ['domino_win', 'sounds/library400/Musical Effects/brass_positive_long.wav']
];
for (const [key, asset] of dominoAssets) {
  const url = `/${asset.replaceAll(' ', '%20')}`;
  assert.ok(html.includes(`${key}:'${url}'`), `missing Domino audio mapping ${key}`);
  const file = path.join(root, asset);
  assert.ok(fs.existsSync(file), `missing Domino audio asset ${asset}`);
  assert.ok(fs.statSync(file).size > 1024, `empty or suspiciously small audio asset ${asset}`);
}
for (const route of [
  "dominoDraw:'domino_draw'", "dominoPlace:'domino_place'", "dominoDouble:'domino_double'",
  "dominoPass:'domino_pass'", "dominoWin:'domino_win'", "dominoBlock:'domino_block'"
]) assert.ok(html.includes(route), `missing Domino event route ${route}`);

const snakeAssets = [
  'sounds/library400/Musical Effects/music_box_chime_positive.wav',
  'sounds/library400/Materials/wood_small_drop.wav',
  'sounds/library400/Musical Effects/brass_positive_long.wav',
  'sounds/library400/Musical Effects/8_bit_chime_quick.wav'
];
for (const asset of snakeAssets) {
  const file = path.join(root, asset);
  assert.ok(fs.existsSync(file), `missing Snakes & Ladders audio asset ${asset}`);
  assert.ok(fs.statSync(file).size > 1024, `empty or suspiciously small audio asset ${asset}`);
}
for (const marker of [
  'gameSoundsEnabled = true', 'ladderSound', 'stepSound', 'winSound', 'turnSound',
  'platform-sound-setting', 'soundsEnabled},\'*\')', 'playGameSound(ladderSound)',
  'playGameSound(snakeSound)', 'playGameSound(winSound)'
]) assert.ok(html.includes(marker), `missing Snakes & Ladders audio integration ${marker}`);

// Ludo's existing replaceable audio files must remain present and mapped.
const ludoAssets = [
  'games/Ludo/audio/dice-roll.mp3', 'games/Ludo/audio/move-step.wav',
  'games/Ludo/audio/capture.wav', 'games/Ludo/audio/house-open.wav',
  'games/Ludo/audio/house-close.wav', 'games/Ludo/audio/house-finish.wav',
  'games/Ludo/audio/win-applause.wav', 'games/Ludo/audio/lose.wav',
  'games/Ludo/audio/turn.wav'
];
for (const asset of ludoAssets) {
  assert.ok(fs.existsSync(path.join(root, asset)), `missing Ludo audio asset ${asset}`);
  assert.ok(fs.statSync(path.join(root, asset)).size > 1024, `empty Ludo audio asset ${asset}`);
}

// Validate the already-integrated Mille/Alf Mile sound pack without duplicating its assets.
// Only the core `sounds/...` entries under games/AlfMile are counted here; the five
// licensed library substitutes below are documented and checked separately.
const milleMap = fs.readFileSync(path.join(root, 'games', 'AlfMile', 'SOUND_MAP_AR.txt'), 'utf8');
for (const line of milleMap.split(/\r?\n/)) {
  const match = line.match(/^\s*[^:]+:\s*(sounds\/\S+)\s*$/);
  if (!match) continue;
  assert.ok(fs.existsSync(path.join(root, 'games', 'AlfMile', match[1])), `missing Alf Mile audio asset ${match[1]}`);
}

// Distance cards use five distinct, already-inventoried library400 substitutes instead of deleted APK MP3s.
const milleDistanceSubstitutes = [
  ['distance25', 'sounds/library400/Musical Effects/8_bit_chime_positive.wav'],
  ['distance50', 'sounds/library400/Musical Effects/brass_chime_quick.wav'],
  ['distance75', 'sounds/library400/Musical Effects/xylophone_chime_quick.wav'],
  ['distance100', 'sounds/library400/Machines/hydraulic_up.wav'],
  ['distance200', 'sounds/library400/Machines/hydraulic_down.wav']
];
for (const [key, asset] of milleDistanceSubstitutes) {
  const url = `/${asset.replaceAll(' ', '%20')}`;
  assert.ok(html.includes(`"${key}": "${url}"`), `missing Mille distance substitute URL ${key} -> ${url}`);
  const file = path.join(root, asset);
  assert.ok(fs.existsSync(file), `missing Mille distance substitute asset ${asset}`);
  assert.ok(fs.statSync(file).size > 1024, `empty Mille distance substitute asset ${asset}`);
}
for (const miles of [25, 50, 75, 100, 200]) {
  const deletedUrl = `/games/AlfMile/sounds/${miles}_miles.mp3`;
  assert.ok(!html.includes(deletedUrl), `deleted APK audio URL still mapped in HTML: ${deletedUrl}`);
  assert.ok(!milleMap.includes(`${miles}_miles.mp3`), `deleted APK audio path still documented in sound map: ${miles}_miles.mp3`);
}
assert.ok(html.includes('function installMilleAudioPack()'), 'Mille audio integration must remain installed');
assert.ok(html.includes('const originalPlay=window.playMille;'), 'Mille card outcome audio wrapper must remain installed');
assert.ok(html.includes("if(typeof originalPlay==='function')window.playMille=function(pi,idx){"), 'Mille wrapper must stay on the window copy');

// Ludo and Survival use the project's own licensed audio library assets.
for (const marker of [
  "ludo_step:'/games/Ludo/audio/move-step.wav'",
  "ludo_hit:'/games/Ludo/audio/capture.wav'",
  "house_finish:'/games/Ludo/audio/house-finish.wav'",
  "survival_burn:'/sounds/library400/Environment/fire_lighting.wav'",
  "survival_freeze:'/sounds/library400/Environment/ice_in_water.wav'",
  "ludo_three_six:'/games/Ludo/audio/turn.wav'",
  "if(c.type==='distance')",
  "if(c.type==='hazard')",
  "if(c.type==='remedy')",
  "if(c.type==='safety')"
]) assert.ok(html.includes(marker), `existing game audio wiring regressed: ${marker}`);
const requiredLudo = ['dice-roll.mp3','move-step.wav','capture.wav','house-open.wav','house-close.wav','house-finish.wav','win-applause.wav'];
for (const asset of requiredLudo) assert.ok(fs.statSync(path.join(root,'games','Ludo','audio',asset)).size>1000,`missing Ludo sound ${asset}`);
const survivalAssets = [
  'sounds/library400/Weapons/sword_slice.wav',
  'sounds/library400/Musical Effects/synth_bass_chime_quick.wav',
  'sounds/library400/Card and Board/chips_stack.wav',
  'sounds/library400/Musical Effects/harpsichord_chime_positive.wav',
  'sounds/library400/Retro/power_up.wav',
  'sounds/library400/Retro/power_down.wav',
  'sounds/library400/Environment/fire_lighting.wav',
  'sounds/library400/Environment/ice_in_water.wav',
  'sounds/library400/Materials/cardboard_push.wav',
  'sounds/library400/Retro/power_up_2.wav'
];
for (const asset of survivalAssets) assert.ok(fs.statSync(path.join(root,asset)).size>1000,`missing Survival audio asset ${asset}`);
assert.doesNotMatch(html,/\/games\/(?:Ludo|SurvivalArena)\/audio\/tablex-/,'do not redistribute unlicensed APK audio');

// Global game-sound setting must reach every frame and every game sound gate.
const clientAudio=fs.readFileSync(path.join(root,'public','assets','palesocial-client.js'),'utf8');
const unoHtml=fs.readFileSync(path.join(root,'games','UNO','UNO.html'),'utf8');
const battleshipHtml=fs.readFileSync(path.join(root,'games','Battleship_UNMODIFIED','Battleship_Fullscreen_Voice_Update-2.html'),'utf8');
for(const marker of [
  'function postPlatformSound(frame)', 'function broadcastPlatformSound()',
  'allow="autoplay"', 'frame.onload=()=>postPlatformSound(frame)',
  "window.PS_SET_GAME_SOUNDS?.(audio.checked)", "f.removeAttribute('srcdoc')",
  "window.PS_GAME_SOUNDS_ENABLED?.()===false||!src", 'window.PS_PLAY_TABLE_SOUND',
  'function playMultiplayerActionSound', 'playMultiplayerActionSound(type,extra,d)',
  "if(type==='answer')play(r.correct?'table_success':'table_bust',.86)",
  "if(type==='fire')play(r.hit?'table_capture':'table_card_place',.8)",
  "if(type==='play')play(r.win?'table_success':'table_card_place',.78)",
  "play('billiards_cue',.9)", "play('billiards_ball',.72)", "play('billiards_laugh',.75)"
]) assert.ok(html.includes(marker), `missing platform sound propagation marker ${marker}`);
assert.ok(clientAudio.includes("window.PS_GAME_SOUNDS_ENABLED?.()===false"), 'authoritative client SFX must respect the platform mute setting');
for(const marker of ['PS_GAME_SOUNDS_ENABLED','platform-sound-setting','unlockAudioOnGesture']){
  assert.ok(unoHtml.includes(marker), `UNO missing audio bridge marker ${marker}`);
  assert.ok(battleshipHtml.includes(marker), `Battleship missing audio bridge marker ${marker}`);
}
assert.ok(unoHtml.includes('!soundsEnabled||!platformSoundsEnabled||!audioUnlocked'),'UNO SFX must respect both local and platform mute state');
assert.ok(battleshipHtml.includes('!state.sound||!platformSoundsEnabled||!audioUnlocked'),'Battleship SFX must respect both local and platform mute state');
assert.ok(battleshipHtml.includes('stopSeaAmbience()'),'Battleship must stop ambience when the platform mutes games');
console.log('table game audio coverage tests passed');
