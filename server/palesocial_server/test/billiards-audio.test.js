'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const htmlPath = path.join(root, 'games', 'Billiards', 'Billiardo-Test-v73.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const assets = [
  ['cue', 'sounds/generated/billiards_cue_strike.wav'],
  ['ball', 'sounds/generated/billiards_ball_hit.wav'],
  ['laugh', 'sounds/generated/billiards_laugh.wav'],
  ['rack', 'sounds/library400/Materials/wood_small_gather.wav'],
  ['ui', 'sounds/library400/Other/controller_button_press.wav']
];
for (const [key, asset] of assets) {
  const url = `/${asset.replaceAll(' ', '%20')}`;
  assert.ok(html.includes(`${key}:'${url}'`), `missing Billiards audio source ${key}`);
  const file = path.join(root, asset);
  assert.ok(fs.existsSync(file), `missing Billiards audio file ${asset}`);
  assert.ok(fs.statSync(file).size > 1024, `Billiards audio file is unexpectedly small: ${asset}`);
  assert.ok(html.includes(`${key}:0`), `missing Billiards audio cursor ${key}`);
}
for (const marker of [
  "playFx('cue',Math.min(.68,.24+launch/70))",
  "playFx('ball',Math.min(.86,.16+Math.abs(contact.relative)/28))",
  "playFx('laugh',.66)",
  "playFx('rack',.62)",
  "const externalAudioSources={",
  "lastRailFxAt=0,lastBallFxAt=0,lastLaughFxAt=0",
  "for(const pool of Object.values(audioPools))",
  "platform-sound-setting",
  "unlockAudioOnGesture",
  "id=\"cueHelpToggle\"",
  "shot.cueBallAnnounced"
]) assert.ok(html.includes(marker), `missing Billiards sound event wiring: ${marker}`);
console.log('Billiards audio coverage tests passed');

for(const forbidden of ["playFx('foul'","playFx('win'","Retro/lose.wav","Retro/power_up.wav"])assert.ok(!html.includes(forbidden),'Billiards must not play foul or result cues: '+forbidden);
console.log('Billiards audio coverage tests passed');
