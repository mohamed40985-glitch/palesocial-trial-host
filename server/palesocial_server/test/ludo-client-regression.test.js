'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const clientRoot=path.resolve(root,'../..');
const android=path.resolve(clientRoot,'android');
const javaDir=path.join(android,'app/src/main/java/com/palesocial/nativeapp');
const read=p=>fs.readFileSync(p,'utf8');
const html=read(path.join(clientRoot,'public/index.html'));
const rootHtml=read(path.join(clientRoot,'index.html'));
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
assert.equal(sha(html),sha(rootHtml),'public/index.html and root index.html must stay byte-identical');
const robotChat=read(path.join(clientRoot,'public/assets/robot-chat.js'));
const rootRobotChat=read(path.join(clientRoot,'assets/robot-chat.js'));
const client=read(path.join(clientRoot,'public/assets/palesocial-client.js'));
const server=read(path.join(root,'src/server.js'));
const tables=read(path.join(root,'src/tables.js'));
const multiplayer=read(path.join(root,'src/multiplayer.js'));
const activity=read(path.join(javaDir,'GameActivity.java'));
const board=read(path.join(javaDir,'BoardView.java'));
const rules=read(path.join(javaDir,'LudoRules.java'));
const sound=read(path.join(javaDir,'SoundManager.java'));
const games=read(path.join(javaDir,'Games.java'));
const {base}=require('../src/game-engine');
const {driveBots}=require('../src/bot-driver');

// The canonical public brand is Palesocial. The old accidental label is built
// from code points here so this test file itself never contains the bad text.
const forbidden=String.fromCharCode(1575,1604,1602,1581,1572,1606)+' '+String.fromCharCode(1575,1604,1603,1581,1610,1605);
for(const [name,text] of Object.entries({html,rootHtml,client,server,tables,multiplayer})){
  assert.ok(!text.includes(forbidden),name+' must never expose the legacy Quran brand');
}
assert.match(html,/<title>Palesocial<\/title>/);
assert.match(server,/Palesocial/);

// Owner-only start, waiting-only seat changes, and setup options reach the engine.
for(const text of [html,rootHtml]){
  assert.match(text,/if\(!isTableOwner\(\)\)\{msg\('مالك الطاولة فقط يستطيع بدء اللعبة\.'\);return\}/);
  assert.match(text,/if\(t\.started\|\|t\.serverStarted\)\{msg\('بدأت اللعبة على الخادم بالفعل\.'\);return\}/);
  assert.match(text,/startMultiplayerGame\(\{settings:t\.gameOptions\|\|\{\}\}\)/);
  assert.equal((text.match(/(?:table|t)\.started\|\|(?:table|t)\.serverStarted\|\|(?:table|t)\.serverStatus==='playing'/g)||[]).length,2,'both bot buttons must be waiting-only');
  assert.match(text,/if\(table\?\.serverBacked\)\{if\(oldHandler\)return oldHandler\.call\(this\);return;\}/,'legacy local bot wrapper must defer to the server');
  assert.match(text,/if\(table\?\.serverBacked\)\{if\(oldAddBot\)return oldAddBot\.call\(this\);return;\}/,'Shadda bot wrapper must defer to the server');
}
assert.match(client,/async function startMultiplayerGame\(options=\{\}\)/);
assert.match(client,/body:JSON\.stringify\(\{options:settings\}\)/);
assert.match(multiplayer,/\.\.\.\(t\.rows\[0\]\.state\?\.settings\|\|\{\}\),\.\.\.\(sv\.data\.options\|\|\{\}\)/,'start must merge stored and supplied options');
assert.match(tables,/if\(v\.data\.gameKey==='ludo'&&\(v\.data\.maxPlayers<2\|\|v\.data\.maxPlayers>4\)\)/);
assert.match(tables,/if\(t\.rows\[0\]\.status!=='waiting'\)\{await c\.query\('ROLLBACK'\);return res\.status\(409\)\.json\(\{error:/,'bot addition must reject non-waiting tables');
assert.match(tables,/if\(t\.rows\[0\]\.status!=='waiting'\|\|t\.rows\[0\]\.state\?\.engine\)/,'bot deletion must reject active engine state');
assert.match(tables,/state\.engine&&Array\.isArray\(state\.players\)&&!state\.players\.some/,'replace-bot must verify the engine seat');
assert.match(tables,/res\.status\(410\)\.json\(\{error:'تم إيقاف المزامنة القديمة/);
assert.match(multiplayer,/moveNoticeDetails\(v\.data\.action\.type,result\)/);
assert.match(multiplayer,/moveNoticeDetails\(n\.type,n\.result\)/);
assert.match(multiplayer,/cue:String\(r\.payload\?\.cue\|\|''\)/);
assert.match(multiplayer,/captured:!!r\.payload\?\.captured/);
assert.match(multiplayer,/appliedMoves:Array\.isArray\(r\.payload\?\.appliedMoves\)/);
assert.match(html,/const ludoBeepSounds=\{roll:'dice',move:'ludo_step'/,'local Ludo moves must play the licensed step sound');
assert.match(html,/else if\(!captured\)\{beep\('move',\.12\)/,'local Ludo move handler must request the move sound');
assert.match(html,/table\.started=true;started=true;turn=0;custom=null;beep\('start',\.3\)/,'local game start must play the licensed start cue');
assert.doesNotMatch(html,/PS_LUDO_CUE_SOUND/,'unreachable legacy Ludo sound layer must stay removed');

// Every web and native action goes through the authoritative engine endpoint.
assert.match(html,/'\/api\/multiplayer\/'\+t\.id\+'\/action'/);
assert.match(client,/'\/api\/multiplayer\/'\+t\.id\+'\/action'/);
assert.ok(activity.includes('/api/multiplayer/'));
assert.doesNotMatch(activity,/\/api\/tables\/[^\n]*\/action/);

// Native Ludo mirrors the server state instead of inventing local rules.
assert.match(activity,/state\.optInt\("turnSeat",\s*-1\)/);
assert.match(activity,/state\.optString\("ludoPhase"/);
assert.match(activity,/state\.optJSONArray\("rollQueue"\)/);
assert.match(activity,/LudoRules\.playablePieces\(state,\s*mySeat,\s*die\)/);
assert.match(activity,/final int index = piece;\n\s*String label = LudoRules\.pieceLabel\(state, mySeat, piece\)/);
assert.doesNotMatch(activity,/String label = "قطعة "/);
assert.match(activity,/حرّك " \+ LudoRules\.pieceLabel\(state, mySeat, selectedPiece\)/);
assert.match(activity,/ludoPlayPiece\(index\)/);
assert.doesNotMatch(activity,/selectedPiece >= 0 \? selectedPiece : i/);
assert.match(activity,/state\.optInt\("turnSeat",\s*-1\) != mySeat/);
assert.match(activity,/state\.optBoolean\("rolling", false\)/);
assert.match(activity,/result\.optString\("announcement", ""\)/);
assert.match(activity,/options\.put\("ludoTeams", teamsBox\.isChecked\(\)\)/);
assert.match(rules,/STARTS = \{0, 13, 26, 39\}/);
assert.match(rules,/isStartCell\(JSONObject state, int seat, int cell\)/);
assert.match(rules,/pieceLabel\(JSONObject state, int seat, int piece\)/);
assert.match(rules,/pieces\.optJSONArray\(seat\)/);
assert.match(rules,/startOf\(JSONObject state, int seat\)/);
assert.match(rules,/"blue".equals\(color\) \|\| "yellow".equals\(color\)/);
assert.match(board,/LudoRules\.isStartCell\(state, i, cell\)/);
assert.match(board,/LudoRules\.global\(state, mySeat, to\)/);
assert.match(rules,/DEFAULT_SAFE = \{0, 8, 13, 21, 26, 34, 39, 47\}/);
assert.match(rules,/forcedCapture/);
assert.match(rules,/state\.opt\("winnerTeam"\) != null/);
assert.match(board,/LUDO_RING = buildLudoRing\(\)/);
assert.match(board,/for \(int col = 1; col <= 13; col\+\+\)/);
assert.match(board,/private static GridPoint homePoint\(int seat, int pos\)/);
assert.match(board,/private int ludoTokenAt\(float x, float y\)/);
assert.match(board,/Math\.hypot\(point\[0\] - x, point\[1\] - y\)/);
assert.match(board,/ludoTokenAt\(downPoint\[0\], downPoint\[1\]\)/);
assert.match(sound,/value\.equals\("move"\)/);
assert.match(games,/لودو: في البداية ارمِ ٦/);

// Native Ludo must use its own commercially cleared audio pack, not generic cues.
const manifest=JSON.parse(read(path.join(clientRoot,'sounds/ASSET_LICENSE_MANIFEST.json')));
const ludoAudio=manifest.assets?manifest.assets.filter(a=>a.path.startsWith('games/Ludo/audio/')):manifest.filter(a=>a.path.startsWith('games/Ludo/audio/'));
assert.ok(ludoAudio.length>=9,'Ludo audio license entries must remain recorded');
const soundNames={
  'dice-roll.mp3':'ludo_dice_roll.mp3','move-step.wav':'ludo_move_step.wav',
  'capture.wav':'ludo_capture.wav','house-open.wav':'ludo_house_open.wav',
  'house-close.wav':'ludo_house_close.wav','house-finish.wav':'ludo_house_finish.wav',
  'win-applause.wav':'ludo_win_applause.wav','lose.wav':'ludo_lose.wav',
  'turn.wav':'ludo_turn.wav'
};
for(const [source,resource] of Object.entries(soundNames)){
  const original=path.join(clientRoot,'games/Ludo/audio',source);
  const bundled=path.join(android,'app/src/main/res/raw',resource);
  assert.ok(fs.existsSync(bundled),'missing native Ludo sound '+resource);
  const hash=crypto.createHash('sha256').update(fs.readFileSync(original)).digest('hex');
  assert.equal(hash,crypto.createHash('sha256').update(fs.readFileSync(bundled)).digest('hex'),resource+' must match the licensed original');
  assert.match(sound,new RegExp('R\\.raw\\.'+resource.replace(/\..*$/,'')));
}
for(const cue of ['ludoRoll','ludoMove','ludoCapture','ludoHouseOpen','ludoHouseClose','ludoHouseFinish','ludoWin','ludoLose','ludoTurn']){
  assert.ok(sound.includes('"'+cue+'"'),'SoundManager must expose '+cue);
}
assert.match(activity,/if \(ludo\) sound\.playForLudoAction\(type\)/);
assert.match(activity,/eventType = iWon \? "ludoWin" : "ludoLose"/);
assert.match(activity,/ludoNoticeType\(noticeType\)/);
assert.match(activity,/ludoCueFromState\(state, lastMove\)/);
assert.match(activity,/ludoCueFromNotice\(notice, noticeType\)/);
assert.match(activity,/notice\.optString\("cue", ""\)/);
assert.match(activity,/notice\.optBoolean\("captured", false\)/);
assert.match(sound,/static String ludoEventForCue\(String cue\)/);
assert.match(sound,/void playForLudoCue\(String cue\)/);
assert.doesNotMatch(activity,/announcement\.contains\("أخرج"\)/);
assert.doesNotMatch(activity,/announcement\.contains\("حرّك"\)/);
assert.doesNotMatch(activity,/announcement\.contains\("رمى"\)/);

// A real robot must be able to finish colour selection, roll and move through
// engine.action(), not through a client-side shortcut.
const players=[
  {seat:0,user_id:'u1',display_name:'Human'},
  {seat:1,user_id:null,is_bot:true,display_name:'ريبوت 1'}
];
const state=base('ludo',players,{});
state.turnSeat=1;
const originalRandom=Math.random;
let sequence=[0.99,0.99,0.4]; // colour roll, a six to leave base, then a three
Math.random=()=>sequence.length?sequence.shift():0.99;
let driven;
try{
  driven=driveBots(state,20);
}finally{
  Math.random=originalRandom;
}
assert.ok(driven.notices.some(n=>n.type==='chooseColor'),'robot must choose its colour');
assert.ok(driven.notices.some(n=>n.type==='roll'),'robot must roll the dice');
assert.ok(driven.notices.some(n=>n.type==='move'),'robot must play a legal Ludo move');
assert.equal(driven.state.ludoPhase,'playing');
assert.ok(driven.state.pieces[1].some(pos=>pos>=0),'robot piece must leave the base');
assert.equal(driven.state.turnSeat,0,'turn must return to the human after the robot move');
assert.ok(driven.notices.every(n=>n.userId==='bot:1'),'robot notices must carry the server-owned identity');

// Web UI fixes: one global table-refresh bridge, audible bot/start cues, and the
// minimal in-game flow requested by the owner.
for(const text of [html,rootHtml]){
  assert.match(text,/window\.PS_REFRESH_TABLE_IMPL=async function refreshCurrentServerTableBridge\(/);
  assert.equal((text.match(/window\.refreshCurrentServerTable=window\.PS_REFRESH_TABLE/g)||[]).length,2,'both script blocks must publish the same bridge');
  assert.match(text,/async function refreshCurrentServerTable\(\)\{return window\.PS_REFRESH_TABLE_IMPL\(\);\}/,'the online-client alias must delegate to the one authoritative bridge');
  assert.match(text,/window\.PS_REFRESH_TABLE=refreshCurrentServerTable/);
  assert.doesNotMatch(text,/await refreshCurrentServerTable\(\)/,'all legacy callers must use the global bridge');
  assert.match(text,/window\.PS_BEEP_REAL\?\.\('start'\)/,'server start must play the licensed house-open cue');
  assert.match(text,/beep\('botAdd',\.35\)/,'adding or replacing with a bot must be audible');
  assert.match(text,/beep\('botRemove',\.35\)/,'removing or replacing a bot must be audible');
  assert.match(text,/const wasBot=!!selected\?\.bot/,'bot flags must be captured before clearing the selection');
  assert.match(text,/#tablePage\.game-started #pieceChoices\{order:3/);
  assert.match(text,/#tablePage\.game-started #rollDice\{order:4/);
  assert.ok(text.indexOf('#pieceChoices{order:3')<text.indexOf('#rollDice{order:4'),'legal piece numbers must sit above roll dice');
  assert.match(text,/#tablePage\.game-started\.server-ludo #psRobotChat\{order:5/,'the single chat composer must sit below the roll button');
  assert.doesNotMatch(text,/#tablePage\.game-started #psRobotChat\{display:none!important\}/);
  assert.match(text,/window\.PS_MP_START\(\{settings:t\.gameOptions\|\|\{\}\}\)/,'the early start handler must use the global bridge from the later script block');
  assert.match(text,/window\.PS_OPEN_BILLIARDS_WIZARD=openBilliardsWizard/,'the billiards wizard must also be reachable from the early handler');
  assert.match(text,/<button id="setupConfirm" class="primary">بدء<\/button>/,'the options screen must end with a plain start button');
  assert.ok(!text.includes('الحسابات والطاولات وإعدادات المنصة تُدار مركزياً عبر التطبيق.'),'central-settings notice must not render on the table');
}
for(const text of [robotChat,rootRobotChat]){
  assert.match(text,/\/api\/tables\/'\+t\.id\+'\/messages/,'text chat must reach human players');
  assert.match(text,/window\.PS_TABLE_MIC_SPEAK\?\.\(\)/,'microphone must stay available beside typing');
  assert.doesNotMatch(text,/if\(window\.table\?\.started\|\|window\.table\?\.serverStarted\)\{panel\.hidden=true/,'robot chat must stay visible during play');
  assert.doesNotMatch(text,/تتحدث الآن مع|سيبقى اختياري معك حتى نهاية الجلسة|psBotSelect|psBotVoiceToggle|psBotHint/,'no separate bot panel or selection notice may appear');
  assert.match(text,/placeholder="اكتب رسالة للاعبين أو اذكر اسم ريبوت…"/,'one composer serves players and named bots');
  assert.match(text,/function resolveBot\(message\)/,'a named bot or a lone bot is resolved from the same message');
  assert.match(text,/appendLog\('أنت',message\)/,'the shared log shows both human and bot turns');
}

console.log('Brand, server-backed Ludo setup, native Ludo rules, web UI fixes, and robot-turn regression checks passed');
