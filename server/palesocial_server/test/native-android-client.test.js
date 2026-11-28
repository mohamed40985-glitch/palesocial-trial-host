'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const android=path.resolve(root,'../../android');
const javaDir=path.join(android,'app/src/main/java/com/palesocial/nativeapp');
const files=fs.readdirSync(javaDir).filter(f=>f.endsWith('.java'));
const sources=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(javaDir,f),'utf8')]));
const all=Object.values(sources).join('\n');
const manifest=fs.readFileSync(path.join(android,'app/src/main/AndroidManifest.xml'),'utf8');
const build=fs.readFileSync(path.join(android,'app/build.gradle'),'utf8');
const raw=path.join(android,'app/src/main/res/raw');

assert.ok(!all.includes('WebView'),'the playable client must be native Views, not a WebView');
assert.ok(!all.includes('HTML'),'the playable client must not load HTML game UI');
assert.ok(all.includes('HttpURLConnection'),'native HTTP layer must use the platform client');
assert.ok(all.includes('Authorization')&&all.includes('Bearer '),'native API must send bearer tokens');
assert.ok(all.includes('TextToSpeech'),'bot speech must use native Android TTS');
assert.ok(all.includes('SoundPool'),'game effects must use native Android audio');
assert.ok(all.includes('setOnTouchEvent')||all.includes('onTouchEvent'),'gesture surface must handle touch natively');
assert.ok(all.includes('pinch'),'native board must support pinch zoom');
assert.ok(manifest.includes('android.permission.INTERNET'));
assert.ok(manifest.includes('.GameActivity'));
assert.ok(build.includes("applicationId = 'com.palesocial.nativeapp'"));
assert.ok(build.includes('sourceCompatibility JavaVersion.VERSION_17'));
for(const name of ['sound_roll.wav','sound_move.wav','sound_card.wav','sound_win.wav','sound_click.wav']){
  const file=path.join(raw,name);
  assert.ok(fs.existsSync(file),'missing bundled sound '+name);
  assert.ok(fs.statSync(file).size>10000,'bundled sound '+name+' is empty');
}
assert.ok(all.includes('joinable-counts'),'native home must read per-game joinable counts');
assert.ok(all.includes('canJoinNow'),'native home must filter out tables that cannot be joined');
assert.ok(all.includes('/api/multiplayer/'),'native play must use the authoritative engine');
console.log('native Android Java client checks passed');
