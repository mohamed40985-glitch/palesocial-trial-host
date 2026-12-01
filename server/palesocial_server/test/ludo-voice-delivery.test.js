'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ROOT=path.resolve(__dirname,'..','..','..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const {base,action}=require('../src/game-engine');
const {moveNoticeDetails}=require('../src/move-notice-metadata');

const web=read('public/index.html');
const rootWeb=read('index.html');
const multiplayer=read('server/palesocial_server/src/multiplayer.js');
const notices=read('server/palesocial_server/src/multiplayer.js');
const botDriver=read('server/palesocial_server/src/bot-driver.js');
const activity=read('android/app/src/main/java/com/palesocial/nativeapp/GameActivity.java');
const sound=read('android/app/src/main/java/com/palesocial/nativeapp/SoundManager.java');

assert.equal(web,rootWeb,'web client roots must stay byte-identical');

// The hidden typed code is silent and forces narration on web and native clients.
assert.match(web,/psHiddenNarratorBuffer\.endsWith\('عشاشة'\)/);
assert.match(web,/window\.PS_FORCE_NARRATOR=true/);
assert.match(web,/window\.PS_VOICE_ALLOWED=\(\)=>window\.PS_FORCE_NARRATOR===true/);
assert.match(activity,/hiddenNarratorBuffer\.endsWith\("عشاشة"\)/);
assert.match(activity,/noteHiddenNarratorCode\(event\)/);

// Ludo rolls and moves are spoken with the exact TableEx wording.
assert.match(web,/window\.PS_LUDO_PIECE_LABEL=ludoPieceLabel;window\.PS_LUDO_COLOR_WORD=ludoColorWord/,'the authoritative IIFE must receive the Ludo label helper');
assert.match(web,/window\.PS_LUDO_PIECE_LABEL\?\.\(\{color:state\.colors\?\.\[seat\]\}/,'server-backed piece choices must use the bridged label helper');
assert.match(web,/const pieceLabels=positions\.map\(\(v,i\)=>window\.PS_LUDO_PIECE_LABEL/,'server-backed board rendering must use the bridged label helper');
assert.match(web,/function speakLudoNotice\(text\)\{/);
assert.match(web,/PS_GAME_SOUNDS_ENABLED\?\.\(\)===false&&window\.PS_FORCE_NARRATOR!==true/,'the hidden narrator must override the game-sound switch');
assert.match(web,/if\(isLudoNotice\)\{speakLudoNotice\(noticeSpeech\);window\.PS_SHOW_EVENT_TOAST\?\.\(noticeSpeech,2000\);\}/,'every roll/move notice must also appear on screen for two seconds');
assert.match(web,/if\(type==='roll'\)window\.PS_PLAY_TABLE_SOUND\?\.\('dice',\.82\)/,'the local dice-roll sound must play even when the server cue is a move');
assert.match(web,/psLudoSpeechQueue\.push\(msg\);\s*psFlushLudoSpeech\(\)/,'Ludo notices must be queued instead of cancelling each other');
assert.match(web,/return 'رميت نرد '\+n/,'the human roller hears «رميت نرد N»');
assert.match(web,/else if\(cue==='houseReturn'\|\|cue==='house_return'\)real='house_close'/);
assert.match(multiplayer,/if\(state\?\.gameKey==='ludo'\)\{/,'server must use engine-generated Ludo speech');
assert.match(multiplayer,/if\(type==='roll'&&result\?\.rollSpeech\)\{/);
assert.match(multiplayer,/if\(state\?\.gameKey==='ludo'\)return moveSpeech/, 'bots must not add a name prefix to move sentences');
assert.match(notices,/rollSpeech:String\(r\.payload\?\.rollSpeech\|\|''\)/);
assert.match(botDriver,/BOT_LUDO_FREE_STARTS=\{red:0,blue:13,green:26,yellow:39\}/);
assert.match(sound,/housereturn/);

{
  const players=[0,1].map(seat=>({seat,user_id:'u'+seat,display_name:seat?'حسان':'A'}));
  const s=base('ludo',players);
  s.ludoPhase='playing';s.colors={0:'red',1:'blue'};s.turnSeat=0;s.pieces[0][0]=0;
  const original=Math.random;
  Math.random=()=>4/6-0.0001;
  let result;
  try{result=action(s,0,'u0',{type:'roll'});}finally{Math.random=original;}
  const details=moveNoticeDetails('roll',result);
  assert.equal(details.rollSpeech,'A رمى النرد 4');
  assert.equal(details.rolled,4);
  assert.equal(details.announcement,'A رمى النرد 4 تم نقل أحمر 1 من المربع 1 لمربع 5.');
  assert.equal(details.cue,'move');
}

console.log('Ludo voice delivery, hidden narrator and byte-identical web roots passed');
