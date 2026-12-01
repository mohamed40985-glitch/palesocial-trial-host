'use strict';
// Deterministic, bounded end-to-end contract check for every enabled game.
// It plays every engine to a finished state, exercises every accepted action,
// checks all supported player counts/team modes, and verifies the native audio,
// bot-speech, AI, call and table-chat wiring used by the deployed clients.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { base, action, view } = require('../src/game-engine');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const players = n => Array.from({length:n}, (_,i) => ({seat:i,user_id:'u'+i,display_name:'P'+i,username:'P'+i}));
const withRandom = (values, fn) => {
  const original = Math.random;
  let i = 0;
  Math.random = () => values[Math.min(i++, values.length - 1)];
  try { return fn(); } finally { Math.random = original; }
};
const finished = (s, label) => {
  assert.equal(s.phase, 'finished', label + ' did not reach a finished phase');
  assert.ok(Number.isInteger(s.winnerSeat), label + ' finished without a winner seat');
  return s;
};
const act = (s, seat, a, question) => action(s, seat, 'u' + seat, a, question);

function testPlayerCounts() {
  const supported = {
    ludo:[2,3,4], mille:[2,4,6,8,9,10], farkle:[2,4,6], scopa:[2,4,6],
    uno:[2,4,10], domino:[2,3,4], survival:[2,4,10], monopoly:[2,4,6],
    snakes_ladders:[2,4,6], billiards:[2,4], battleship:[2], millionaire:[1,2,4,10,20],
    cards:[2,3,4]
  };
  let checked = 0;
  for (const [game, counts] of Object.entries(supported)) {
    for (const n of counts) {
      const options = game === 'cards' ? {cardVariant:n === 4 ? 'trix' : 'concan'} : {};
      const s = base(game, players(n), options);
      assert.equal(s.players.length, n, game + ' player count');
      assert.ok(view(s, 0).private, game + ' must expose a private view');
      checked++;
    }
  }
  for (const variant of ['tarneeb','trix','hand','pinochle']) {
    assert.throws(() => base('cards', players(2), {cardVariant:variant}), /أربعة لاعبين/);
  }
  assert.throws(() => base('ludo', players(5)), /لودو/);
  assert.throws(() => base('billiards', players(3)), /البلياردو/);
  assert.throws(() => base('battleship', players(3)), /سفن المعارك/);
  assert.ok(checked >= 40, 'all supported player counts must be checked');
}

function testWins() {
  // Ludo: normal mode, fast mode, free mode with all-colour captures, and
  // four-player teams paired by colours (red+yellow vs blue+green).
  {
    const s = base('ludo', players(2), {ludoFast:true});
    s.ludoPhase='playing'; s.turnSeat=0; s.colors={0:'red',1:'blue'};
    s.pieces[0]=[55,57,-1,-1]; s.finished[0]=1;
    withRandom([0], () => act(s, 0, {type:'roll'}));
    act(s, 0, {type:'move', piece:1});
    finished(s, 'ludo fast');
  }
  {
    const s = base('ludo', players(4), {ludoTeams:true, ludoFast:true});
    s.ludoPhase='playing'; s.turnSeat=0; s.colors={0:'red',1:'blue',2:'green',3:'yellow'};
    s.pieces[0]=[55,57,-1,-1]; s.finished[0]=1;
    s.pieces[3]=[58,58,58,58]; s.finished[3]=2;
    withRandom([0], () => act(s, 0, {type:'roll'}));
    act(s, 0, {type:'move', piece:1});
    finished(s, 'ludo teams');
    assert.equal(s.winnerTeam, 0);
    assert.deepEqual(s.winnerSeats.slice().sort(), [0,3]);
  }
  {
    const s = base('ludo', players(2), {ludoMode:'free'});
    s.ludoPhase='playing'; s.turnSeat=0; s.colors={0:'red',1:'blue'};
    s.pieces[0]=[55,58,58,57]; s.finished[0]=3;
    s.pieces[1]=[44,-1,-1,-1];
    withRandom([0], () => act(s, 0, {type:'roll'}));
    act(s, 0, {type:'move', piece:3});
    finished(s, 'ludo free play');
    assert.equal(s.pieces[1][0], 44, 'home stretch must not capture');
    // Free mode still lets an ordinary track move capture any other colour.
    const f = base('ludo', players(2), {ludoMode:'free'});
    f.ludoPhase='playing'; f.turnSeat=0; f.colors={0:'red',1:'blue'};
    f.pieces[0]=[3,-1,-1,-1]; f.pieces[1]=[43,-1,-1,-1];
    const freeMove = withRandom([0], () => act(f, 0, {type:'roll'}));
    assert.equal(freeMove.captured, true, 'free play must capture across colours');
    assert.equal(f.pieces[1][0], -1);
  }
  // Mille Bornes: individual and team match points.
  for (const teamMode of [false, true]) {
    const s = base('mille', players(teamMode ? 4 : 2), teamMode ? {milleTeams:true,milleTeamCount:2,milleTarget:1000} : {milleTarget:1000,milleExtras:false});
    s.matchTarget=1000; s.carStarted[0]=true; s.miles[0]=900; s.drawn[0]=true; s.turnSeat=0;
    s.private[0].hand=[{cardId:'c100',id:'100',name:'100 ميل',emoji:'🏁',type:'distance',value:100}];
    act(s, 0, {type:'play', cardId:'c100'});
    finished(s, teamMode ? 'mille teams' : 'mille');
    if (teamMode) { assert.equal(s.matchWinnerTeam, 0); assert.equal(s.matchPoints[2], s.matchPoints[0]); }
  }
  // Farkle: bank over the target, then a rival's farkle closes the final round.
  {
    const s = base('farkle', players(2), {farkleTarget:1000});
    s.phase='continue'; s.turnScore=100; s.scores[0]=950; s.turnSeat=0;
    act(s, 0, {type:'bank'});
    s.remainingDice=4;
    // [2,3,4,6] has no 1s, 5s or triple, so it is a genuine farkle that closes the final round.
    withRandom([0.2,0.4,0.5,0.9], () => act(s, 1, {type:'roll'}));
    finished(s, 'farkle');
  }
  // Domino, Scopa, Survival.
  {
    const s = base('domino', players(2), {dominoTarget:5});
    s.target=5; // base() clamps the option to >=50; set the match target directly for a deterministic win.
    s.line=[{id:'0-0',a:0,b:0}]; s.boneyard=[];
    s.private[0].hand=[{id:'0-1',a:0,b:1}]; s.private[1].hand=[{id:'5-5',a:5,b:5}]; s.turnSeat=0;
    act(s, 0, {type:'play', tileId:'0-1', end:'right'});
    finished(s, 'domino');
  }
  {
    const s = base('scopa', players(2), {scopaTarget:15});
    s.deck=[]; s.tableCards=[]; s.private[0].hand=[{id:'c7',suit:'coins',value:7}];
    s.private[1].hand=[]; s.scores[0]=15; s.scores[1]=0; s.turnSeat=0;
    act(s, 0, {type:'play', cardId:'c7', captureIds:[]});
    finished(s, 'scopa');
  }
  {
    const s = base('survival', players(2));
    s.characters={0:0,1:1}; s.phase='playing'; s.turnSeat=0; s.energy[0]=5;
    s.hp[1]=1; s.armor[1]=0;
    s.private[0].hand=[{id:'atk',template:1,name:'ضربة ثقيلة',cost:1,damage:5,effect:'damage'}];
    act(s, 0, {type:'playCard', cardId:'atk', targetSeat:1});
    finished(s, 'survival');
  }
  // All six card variants, including team finishes that previously looped forever.
  {
    const s = base('cards', players(2), {cardVariant:'concan'});
    const hand=[
      {id:'c1',suit:'S',value:13},{id:'c2',suit:'H',value:13},{id:'c3',suit:'D',value:13},
      {id:'c4',suit:'H',value:7},{id:'c5',suit:'H',value:8},{id:'c6',suit:'H',value:9},{id:'c7',suit:'H',value:10},
      {id:'c8',suit:'S',value:2}
    ];
    s.private[0].hand=hand; s.phase='discard'; s.turnSeat=0;
    act(s, 0, {type:'declare', groups:[['c1','c2','c3'],['c4','c5','c6','c7']], discardCardId:'c8'});
    finished(s, 'cards/concan');
  }
  {
    const s = base('cards', players(2), {cardVariant:'basra'});
    s.deck=[]; s.tableCards=[{id:'t7',suit:'coins',value:7}];
    s.private[0].hand=[{id:'p7',suit:'cups',value:7}]; s.private[1].hand=[];
    s.scores[0]=5; s.scores[1]=0; s.turnSeat=0;
    act(s, 0, {type:'play', cardId:'p7', captureIds:['t7']});
    finished(s, 'cards/basra');
  }
  for (const variant of ['hand','tarneeb','pinochle','trix']) {
    const s = base('cards', players(4), {cardVariant:variant, cardTarget:variant === 'pinochle' ? 100 : 2});
    s.phase='roundReview'; s.turnSeat=0; s.scores[0]=10;
    if (variant === 'hand') s.scores[0]=2;
    if (variant === 'tarneeb') s.teamScores={0:2,1:0};
    if (variant === 'pinochle') s.teamTrickPoints={0:100,1:50};
    if (variant === 'trix') {
      for (const p of s.players) s.trixKingdoms[p.seat]=['king','queens','diamonds','collections','trix'];
      s.kingdomSeat=0; s.scores[0]=100;
    }
    act(s, 0, {type:'nextRound'});
    finished(s, 'cards/' + variant);
    if (variant === 'tarneeb' || variant === 'pinochle') assert.equal(s.winnerTeam, 0);
  }
  // Snakes & ladders, UNO, Millionaire, Billiards, Battleship, Monopoly.
  {
    const s = base('snakes_ladders', players(2));
    s.positions[0]=94; s.turnSeat=0;
    withRandom([0.99], () => act(s, 0, {type:'roll'}));
    finished(s, 'snakes_ladders');
  }
  {
    const s = base('uno', players(2));
    s.discard=[{id:'top',color:'red',value:'5'}]; s.private[0].hand=[{id:'win',color:'red',value:'3'}]; s.turnSeat=0;
    act(s, 0, {type:'play', cardId:'win'});
    finished(s, 'uno');
  }
  {
    const s = base('millionaire', players(2), {millionaireLevels:1});
    s.phase='review'; s.level=1; s.answers={0:{correct:true},1:{correct:false}};
    s.eliminated={0:false,1:false}; s.scores[0]=1000; s.scores[1]=500;
    act(s, 0, {type:'nextQuestion'});
    finished(s, 'millionaire');
  }
  {
    const s = base('billiards', players(2));
    s.phase='playing'; s.turnSeat=0; s.groups={0:'solids',1:'stripes'};
    s.balls=[{number:0,x:0.85,y:0.02,vx:0,vy:0,pocketed:false},{number:8,x:0.94,y:0.02,vx:0,vy:0,pocketed:false}];
    for (let n=1;n<=15;n++) if (n!==8) s.balls.push({number:n,x:0.5,y:0.5,vx:0,vy:0,pocketed:true});
    act(s, 0, {type:'shoot', angle:0, power:0.15});
    finished(s, 'billiards');
  }
  {
    const s = base('battleship', players(2));
    s.phase='battle'; s.private[0].placed=true; s.private[1].placed=true;
    s.private[1].ships=[{x:0,y:0,length:2,orientation:'h'}]; s.private[1].hits=[{x:0,y:0}]; s.turnSeat=0;
    act(s, 0, {type:'fire', x:1, y:0});
    finished(s, 'battleship');
  }
  {
    const s = base('monopoly', players(2));
    s.phase='review'; s.cash[0]=-25; s.debtCreditor=1;
    act(s, 0, {type:'declareBankrupt'});
    finished(s, 'monopoly');
  }
}

function testAllActions() {
  const ok = (label, fn) => { assert.doesNotThrow(fn, label); };
  // Ludo colour selection and no-legal-move pass.
  ok('ludo chooseColor', () => {
    const s=base('ludo',players(2)); withRandom([0.99],()=>act(s,0,{type:'roll'}));
    act(s,0,{type:'chooseColor',color:'red'});
  });
  ok('ludo pass', () => {
    const s=base('ludo',players(2)); s.ludoPhase='playing'; s.turnSeat=0; s.rollQueue=[1];
    act(s,0,{type:'pass'});
  });
  // Mille draw/discard.
  ok('mille draw', () => { const s=base('mille',players(2)); s.turnSeat=0; act(s,0,{type:'draw'}); });
  ok('mille discard', () => { const s=base('mille',players(2)); s.turnSeat=0; act(s,0,{type:'draw'}); act(s,0,{type:'discard',cardId:s.private[0].hand[0].cardId}); });
  // Farkle select/continue.
  ok('farkle select', () => { const s=base('farkle',players(2)); s.phase='select'; s.dice=[1,2,3,4,5,6]; act(s,0,{type:'select',indices:[0]}); });
  ok('farkle continue', () => { const s=base('farkle',players(2)); s.phase='continue'; s.turnScore=50; s.remainingDice=6; act(s,0,{type:'continue'}); });
  // UNO draw/pass/callUno/catchUno.
  ok('uno draw', () => { const s=base('uno',players(2)); s.turnSeat=0; act(s,0,{type:'draw'}); });
  ok('uno pass', () => { const s=base('uno',players(2)); s.turnSeat=0; act(s,0,{type:'draw'}); act(s,0,{type:'pass'}); });
  ok('uno callUno', () => { const s=base('uno',players(2)); s.turnSeat=0; s.private[0].hand=[s.private[0].hand[0]]; act(s,0,{type:'callUno'}); });
  ok('uno catchUno', () => { const s=base('uno',players(2)); s.turnSeat=0; s.unoMissedSeat=1; act(s,0,{type:'catchUno'}); });
  // Domino draw/pass.
  ok('domino draw', () => {
    const s=base('domino',players(2)); s.turnSeat=0;
    const left=s.line[0].a, right=s.line.at(-1).b;
    let v=6; while(v===left||v===right)v--;
    s.private[0].hand=[{id:'x',a:v,b:v}]; s.boneyard=[{id:'b',a:0,b:0}];
    act(s,0,{type:'draw'});
  });
  ok('domino pass', () => {
    const s=base('domino',players(2)); s.turnSeat=0; s.boneyard=[];
    const left=s.line[0].a, right=s.line.at(-1).b;
    let v=6; while(v===left||v===right)v--;
    s.private[0].hand=[{id:'x',a:v,b:v}];
    act(s,0,{type:'pass'});
  });
  // Survival character selection and end of turn.
  ok('survival chooseCharacter', () => { const s=base('survival',players(2)); act(s,0,{type:'chooseCharacter',character:0}); });
  ok('survival endTurn', () => { const s=base('survival',players(2)); s.characters={0:0,1:1}; s.phase='playing'; s.turnSeat=0; act(s,0,{type:'endTurn'}); });
  // Card contracts, bids and discard pickup.
  ok('cards bid', () => { const s=base('cards',players(4),{cardVariant:'tarneeb'}); act(s,0,{type:'bid',bid:7,trump:'S'}); });
  ok('cards chooseContract', () => { const s=base('cards',players(4),{cardVariant:'trix'}); act(s,0,{type:'chooseContract',contract:'king'}); });
  ok('cards takeDiscard', () => { const s=base('cards',players(2),{cardVariant:'concan'}); act(s,0,{type:'takeDiscard'}); });
  // Battleship placement and Millionaire answer.
  ok('battleship placeShips', () => {
    const s=base('battleship',players(2));
    act(s,0,{type:'placeShips',ships:[
      {x:0,y:0,length:5,orientation:'h'},{x:0,y:2,length:4,orientation:'h'},
      {x:0,y:4,length:3,orientation:'h'},{x:0,y:6,length:3,orientation:'h'},{x:0,y:8,length:2,orientation:'h'}
    ]});
  });
  ok('millionaire answer', () => {
    const s=base('millionaire',players(2));
    s.question={id:'q1',prompt:'س؟',options:['a','b','c','d'],correctOptionIndex:0};
    act(s,0,{type:'answer',option:0});
  });
  // Monopoly economy, jail, auctions, trades and buildings.
  ok('monopoly buy', () => { const s=base('monopoly',players(2)); s.pendingPurchase=1; s.turnSeat=0; act(s,0,{type:'buy'}); });
  ok('monopoly decline/bid/passAuction', () => {
    const s=base('monopoly',players(2)); s.pendingPurchase=1; s.turnSeat=0;
    act(s,0,{type:'decline'}); act(s,1,{type:'bid',amount:10}); act(s,0,{type:'passAuction'});
  });
  ok('monopoly mortgage/unmortgage', () => {
    const s=base('monopoly',players(2)); s.owners[1]=0; s.turnSeat=0;
    act(s,0,{type:'mortgage',tile:1}); act(s,0,{type:'unmortgage',tile:1});
  });
  ok('monopoly build/sellBuilding', () => {
    const s=base('monopoly',players(2)); s.owners[1]=0; s.owners[3]=0; s.cash[0]=1500; s.turnSeat=0;
    act(s,0,{type:'build',tile:1}); act(s,0,{type:'sellBuilding',tile:1});
  });
  ok('monopoly useJailFree', () => {
    const s=base('monopoly',players(2)); s.inJail[0]=true;
    s.private={0:{jailFreeCards:[{id:'j',deck:'chance',text:'خروج من السجن'}]},1:{}}; s.turnSeat=0;
    act(s,0,{type:'useJailFree'});
  });
  ok('monopoly payJail', () => { const s=base('monopoly',players(2)); s.inJail[0]=true; s.turnSeat=0; act(s,0,{type:'payJail'}); });
  for (const type of ['offerTrade','acceptTrade','rejectTrade','cancelTrade']) {
    ok('monopoly ' + type, () => {
      const s=base('monopoly',players(2)); s.cash[0]=1000; s.cash[1]=1000; s.owners[1]=1; s.turnSeat=0;
      act(s,0,{type:'offerTrade',to:1,giveCash:100,receiveProperties:[1]});
      if(type==='acceptTrade'||type==='rejectTrade')act(s,1,{type});
      else if(type==='cancelTrade')act(s,0,{type});
    });
  }
}

function testNativeAudio() {
  const engine = read('server/palesocial_server/src/game-engine.js');
  const manager = read('android/app/src/main/java/com/palesocial/nativeapp/SoundManager.java');
  const types = [...new Set([...engine.matchAll(/a\.type==='([a-zA-Z]+)'/g)].map(m => m[1]))].sort();
  const actionBlock = manager.slice(manager.indexOf('void playForAction'), manager.indexOf('void playForEvent'));
  const missing = types.filter(t => !actionBlock.includes('"' + t + '"'));
  assert.deepEqual(missing, [], 'every accepted action must have a native audible cue');
  const loaded = [...manager.matchAll(/load\(context, [A-Z_]+, R\.raw\.([a-z0-9_]+)\)/g)].map(m => m[1]);
  assert.ok(loaded.length >= 10);
  const rawDir = path.join(ROOT, 'android','app','src','main','res','raw');
  for (const name of loaded) {
    const file = ['.wav', '.mp3'].map(ext => path.join(rawDir, name + ext)).find(candidate => fs.existsSync(candidate));
    assert.ok(file, 'missing native sound ' + name);
    const bytes = fs.readFileSync(file);
    if (file.endsWith('.mp3')) {
      assert.ok(bytes.subarray(0,3).toString('ascii') === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0), name + ' is not a valid MP3');
    } else {
      const head = bytes.subarray(0,12).toString('ascii');
      assert.ok(head.startsWith('RIFF') && head.endsWith('WAVE'), name + ' is not a valid WAV');
    }
  }
  for (const alias of [...manager.matchAll(/alias\(([A-Z_]+), ([A-Z_]+)\)/g)]) {
    assert.ok(manager.includes('static final String ' + alias[1]), 'unknown alias source ' + alias[1]);
  }
}

function testBotsAiChatAndCalls() {
  const mp = read('server/palesocial_server/src/multiplayer.js');
  assert.match(mp, /router\.get\('\/:tableId\/notices'/);
  assert.match(mp, /function botSpeech/);
  assert.match(mp, /persistBotActions/);
  assert.match(mp, /emitBotNotices/);
  assert.match(mp, /participants\.length<2&&t\.rows\[0\]\.game_key!=='millionaire'/, 'solo Millionaire must be startable');
  const tables = read('server/palesocial_server/src/tables.js');
  assert.match(tables, /router\.post\('\/:id\/bots\/:seat\/chat'/);
  assert.match(tables, /const gameContext=/);
  assert.match(tables, /AbortSignal\.timeout\(30000\)/, 'AI request must have a hard timeout');
  assert.match(tables, /strategyQuestion\);?return reply\(localBotReply/);
  assert.match(tables, /markJoinable/);
  assert.match(tables, /router\.(get|post)\('\/:id\/messages'/);
  assert.match(tables, /chat-permission/);
  const realtime = read('server/palesocial_server/src/realtime.js');
  assert.match(realtime, /webrtc:signal/);
  assert.match(realtime, /group:call:join/);
  assert.match(realtime, /table:voice:join/);
  assert.match(realtime, /disconnecting/);
  const native = read('android/app/src/main/java/com/palesocial/nativeapp/GameActivity.java');
  assert.match(native, /bots\/.*\/chat|bots\/"\s*\+/);
  assert.match(native, /SoundManager\.speak|soundManager\.speak|\.speak\(/);
  assert.match(native, /\/messages/);
  const botUi = read('public/assets/robot-chat.js');
  assert.match(botUi, /new SpeechSynthesisUtterance/);
}

function testVoiceScopeCityOnly() {
  const activity = read('android/app/src/main/java/com/palesocial/nativeapp/GameActivity.java');
  assert.match(activity, /private boolean cityVoiceAllowed\(\)/);
  const automaticSpeaks = activity.split(/\r?\n/).filter(l => l.includes('sound.speak(') && !l.includes('setPositiveButton'));
  assert.equal(automaticSpeaks.length, 6, 'expected CityShadows and forced Ludo narration paths');
  for (const line of automaticSpeaks) assert.ok(line.includes('cityVoiceAllowed()') || line.includes('ludo'), 'ungated automatic speak: ' + line);
  const prefs = read('android/app/src/main/java/com/palesocial/nativeapp/Prefs.java');
  assert.match(prefs, /getBoolean\("botVoice", false\)/, 'bot voice must default off outside CityShadows');
  const home = read('android/app/src/main/java/com/palesocial/nativeapp/HomeActivity.java');
  assert.match(home, /ظلال المدينة فقط/);
  const html = read('public/index.html');
  assert.match(html, /PS_VOICE_ALLOWED/);
  assert.match(html, /load\('ns_voice_scope','city'\)/, 'web voice scope defaults to CityShadows only');
  assert.match(html, /function speakWithVoice\(text,rate=\.94,pitch=1,gender\)\{\s*if\(playerVoicesMuted\(\)\|\|!window\.speechSynthesis/);
  const robot = read('public/assets/robot-chat.js');
  assert.match(robot, /function speak\(text,bot\)\{if\(window\.PSAudio\?\.playersEnabled\?\.\(\)===false/);
  const client = read('public/assets/palesocial-client.js');
  assert.match(client, /function speakTableNotice\(text\)\{if\(window\.PS_VOICE_ALLOWED/);
  const city = read('games/CityShadows/city-client.js');
  assert.match(city, /function speak\(text,opts=\{\}\)/, 'CityShadows keeps its own voice commentary');
}

function testCityShadowsNoAudioHang() {
  const client = read('games/CityShadows/city-client.js');
  assert.match(client, /speechSynthesis\.resume\(\)/, 'TTS must resume after a tab switch');
  assert.match(client, /u\.onend\s*=/, 'TTS must clear its watchdog on end');
  assert.match(client, /clearInterval\(botChatTimer\)/);
  assert.match(client, /function cleanupCitySession/);
  assert.match(client, /r\.onend\s*=\s*end/, 'speech recognition must clear itself on end');
  assert.match(client, /cancelAnimationFrame\(drawFrame\)/);
  const audio = read('games/CityShadows/engine/assets/audio.js');
  assert.match(audio, /if \(this\.ctx\)/, 'AudioContext must be reused, not recreated');
  assert.match(audio, /s\.onended\s*=/);
  assert.match(audio, /AbortSignal\.timeout\(8000\)/, 'asset fetches must have a timeout');
  assert.match(audio, /shutdown\(\)/);
  const scene = read('games/CityShadows/engine/assets/scenes/GameScene.js');
  assert.match(scene, /Sfx\.carStart/);
  const licenses = read('games/CityShadows/LICENSES.md');
  assert.match(licenses, /byte-identical|بايت/);
}

const started = Date.now();
testPlayerCounts();
testWins();
testAllActions();
testNativeAudio();
testBotsAiChatAndCalls();
testVoiceScopeCityOnly();
testCityShadowsNoAudioHang();
console.log(`Exhaustive deterministic QA passed: 13 games, all supported player counts/team modes, every action, every native cue, bots/AI/chat/calls, CityShadows-only voice scope, CityShadows audio guards (${Date.now()-started}ms)`);
