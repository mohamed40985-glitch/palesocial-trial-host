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
const games=sources['Games.java'];
const activity=sources['GameActivity.java'];
const home=sources['HomeActivity.java'];
assert.ok(!games.includes('|| "battleship".equals(key) || "millionaire".equals(key)'),'native bot list must match server BOT_GAMES');
assert.ok(games.includes('minPlayers')&&games.includes('maxPlayers'),'native client must clamp table seats to engine limits');
assert.ok(home.includes('cardVariant'),'native client must send a valid card variant at table creation');
assert.ok(activity.includes('fetchNotices(0)'),'native client must replay opening bot speech');
assert.ok(activity.includes('ludoPhase'),'native client must follow the engine ludo colour-setup phase');
const board=sources['BoardView.java'];
const prefs=sources['Prefs.java'];
const sound=sources['SoundManager.java'];
for(const name of ['fx_turn.wav','fx_start.wav','fx_error.wav','fx_coin.wav','fx_notice.wav','fx_ball.wav','fx_draw.wav','fx_chips.wav','fx_page.wav','fx_double.wav']){
  assert.ok(fs.existsSync(path.join(raw,name)),'missing licensed event sound '+name);
}
assert.ok(prefs.includes('narration')&&prefs.includes('boardRotation'),'settings must persist narration and board orientation');
assert.ok(home.includes('خيارات إضافية')&&home.includes('الإعدادات'),'home must expose extra options and a settings pane');
assert.ok(home.includes('visibility')&&home.includes('billiardsMode')&&home.includes('farkleTarget'),'extra options must cover real engine settings');
assert.ok(activity.includes('استمع للحالة')&&activity.includes('onCreateOptionsMenu'),'game screen must offer spoken state and an options menu');
assert.ok(activity.includes('sound.playForEvent')&&sound.includes('playForEvent'),'every server event must have an audible cue');
assert.ok(board.includes('toBoard')&&board.includes('rotation'),'gestures must remain accurate after rotation');
assert.ok(board.includes('describe()')&&games.includes('instructions'),'blind players must get board descriptions and rules');
for(const cue of ['CREATE','JOIN','STOP','LEAVE','CAPTURE','KICK','FINISH','BOT_ADD','BOT_REMOVE','DOMINO_DRAW','DOMINO_PLACE','DOMINO_DOUBLE','DOMINO_PASS','DOMINO_WIN','DOMINO_BLOCK','DOMINO_MATCH','MENU']){
  assert.ok(sound.includes('static final String '+cue+' ='),'missing audible cue '+cue);
}
for(const label of ['الإيماءات','إيماءات إصبع واحد للمبصرين','إيماءات إصبعين لقارئات الشاشة','وضع قارئ الشاشة']){
  assert.ok(home.includes(label),'gesture settings must expose '+label);
}
assert.ok(prefs.includes('gestureMaster')&&prefs.includes('gestureReader'),'gesture gates must be persisted');
assert.match(board,/gestureMaster && gestureSingle && !gestureReader/,'reader mode must disable one-finger gestures');
assert.match(board,/Math\.abs\(dx\) > 65f && Math\.abs\(dx\) > Math\.abs\(dy\) \* 1\.2f/,'horizontal swipes must use TableX thresholds');
assert.match(board,/dy > 65f && dy > Math\.abs\(dx\) \* 1\.2f/,'vertical swipes must use TableX thresholds');
for(const method of ['onSwipe','onTwoFinger','KEYCODE_C','KEYCODE_A','KEYCODE_ESCAPE']){
  assert.ok(activity.includes(method),'native game screen must implement '+method);
}
assert.match(activity,/farkleTarget/,'start wizard must send Farkle options');
assert.match(activity,/ludoWinPieces|ludoMode|forcedCapture/,'start wizard must send Ludo options');
for(const endpoint of ['/save','/privacy','/bots/','/owner-action','/replace-bot']){
  assert.ok(activity.includes(endpoint),'table options panel must call '+endpoint);
}
assert.ok(prefs.includes('interruptSpeech')&&sound.includes('setInterruptSpeech'),'speech interruption must be configurable');
console.log('native Android Java client checks passed');
