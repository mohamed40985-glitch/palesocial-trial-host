'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const clientRoot=path.resolve(root,'../..');
const html=fs.readFileSync(path.join(clientRoot,'public/index.html'),'utf8');
const robotChat=fs.readFileSync(path.join(clientRoot,'public/assets/robot-chat.js'),'utf8');
const palesocialClient=fs.readFileSync(path.join(clientRoot,'public/assets/palesocial-client.js'),'utf8');
const billiards=fs.readFileSync(path.join(clientRoot,'games/Billiards/Billiardo-Test-v73.html'),'utf8');
const tables=fs.readFileSync(path.join(root,'src/tables.js'),'utf8');
const multiplayer=fs.readFileSync(path.join(root,'src/multiplayer.js'),'utf8');
const {base}=require('../src/game-engine');

// Per-table bot visibility: platform controls and the bot panel are gated by supported games.
assert.match(html,/const BOT_TABLE_GAMES=new Set\(\['mille','ludo','farkle','domino','scopa','survival','cards','snakes','snakes_ladders','uno','monopoly','billiards'\]\);/,'Billiards must allow adding Tala as a table companion');
assert.match(html,/named=\[\.\.\]\.find\(|named=bots\.find\(|يلزم اختيار الريبوت بالاسم/,'voice must wake by bot name');
assert.equal((html.match(/if\(!BOT_TABLE_GAMES\.has\(t\.gameKey\)\)/g)||[]).length,2,'both bot buttons must reject unsupported tables');
assert.match(html,/b\.hidden=!owner\|\|\(id==='gameOptionsToggle'&&table\.gameKey==='billiards'\)/);
assert.match(robotChat,/const BOT_TABLE_GAMES=new Set\(\['mille','ludo','farkle','domino','scopa','survival','cards','snakes','snakes_ladders','uno','monopoly','billiards'\]\);/,'Tala and the other table bots must be available on Billiards');
assert.match(robotChat,/palesocial_table_bot_seat/,'the named bot selection must persist for the session');
assert.match(robotChat,/panel\.dataset\.games=\[\.\.\.BOT_TABLE_GAMES\]\.join\(' '\)/,'the Set must be spread before joining the data-games allowlist');
assert.doesNotMatch(robotChat,/BOT_TABLE_GAMES\.join\(/,'calling Set.prototype.join crashes the companion panel');
assert.match(robotChat,/panel\.hidden=!visible;panel\.style\.display=visible\?'':'none'/);
assert.match(robotChat,/#psRobotChat\[hidden\]\{display:none!important\}/);
assert.match(robotChat,/SpeechSynthesisUtterance/);
assert.match(robotChat,/window\.PS_TABLE_MIC_SPEAK\?\.\(\)/);
assert.match(html,/SpeechRecognition/);

// Billiards wizard: orientation -> five modes -> felt -> immediate start.
for(const mode of ['8ball','9ball','10ball','straight','blackball'])assert.ok(html.includes("['"+mode+"','"),'wizard must offer mode '+mode);
assert.match(html,/b\.dataset\.billMode=value/);
assert.match(html,/data-bill-orientation="landscape"/);
assert.match(html,/data-bill-orientation="portrait"/);
assert.match(html,/b\.dataset\.billFelt=value/);
assert.ok(html.includes("['#08734f','"),'wizard must offer the classic green felt');
assert.match(html,/wrap\.classList\.remove\('hidden'\)/,'wizard must actually become visible');
assert.match(html,/await startMultiplayerGame\(\{settings:\{billiardsOrientation:.*billiardsMode:.*billiardsFelt:/s);
assert.match(html,/body:JSON\.stringify\(\{options:options\.settings\|\|\{\}\}\)/,'start must pass wizard options to the server');
assert.match(html,/if\(t\.gameKey==='billiards'&&!t\.serverStarted\)\{window\.PS_OPEN_BILLIARDS_WIZARD\?\.\(\);return;\}/);
assert.match(html,/const felt=\/\^#\[0-9a-f\]\{6\}\$\/i\.test/,'table colour from the wizard must be rendered');
assert.match(html,/state\.orientation==='portrait'/,'portrait choice must affect the rendered table');
assert.doesNotMatch(html,/async async function/,'client must parse without doubled async');

// Standalone Billiards: two humans can start with no robot, while robots remain optional.
assert.match(billiards,/<button id="addHuman">إضافة لاعب<\/button>/);
assert.match(billiards,/\$\('addHuman'\)\.onclick=\(\)=>\{if\(typeof serverBacked!=='undefined'&&serverBacked\)return say\('لإضافة لاعب حقيقي، أرسل له دعوة للانضمام إلى الطاولة من المنصة\.'\);addHumanPlayer\(\);\}/);
assert.doesNotMatch(billiards,/أضف ريبوتاً واحدًا على الأقل/);
assert.match(billiards,/humanCount>=2/);
assert.match(billiards,/id="orientationBack" class="secondary hidden"|class="secondary hidden" id="orientationBack"/);

// Authoritative start seats every participant: humans and server-owned robots.
assert.match(multiplayer,/function billiardsStartOptions\(options\)/);
assert.match(multiplayer,/const \{driveBots\}=require\('\.\/bot-driver'\)/);
assert.match(multiplayer,/const humans=participants\.filter\(p=>!p\.is_bot&&p\.user_id\)/);
assert.match(multiplayer,/if\(!humans\.length\|\|\(participants\.length<2&&t\.rows\[0\]\.game_key!=='millionaire'\)\)/);
assert.match(multiplayer,/engine\.base\(t\.rows\[0\]\.game_key,participants,settings\)/);
assert.match(multiplayer,/يلزم لاعب حقيقي واحد على الأقل وريبوت/);
assert.match(tables,/const BOT_GAMES=new Set\(\['mille','ludo','farkle','domino','scopa','survival','cards','snakes','snakes_ladders','uno','monopoly','billiards'\]\);/,'server must accept bots on Billiards tables');
assert.match(multiplayer,/Object\.assign\(settings,billiardsStartOptions\(settings\)\)/);
const players=[{seat:0,user_id:'u1',display_name:'A'},{seat:1,user_id:'u2',display_name:'B'}];
const state=base('billiards',players,{billiardsMode:'blackball',billiardsFelt:'#145b9a',billiardsOrientation:'portrait'});
assert.equal(state.players.length,2,'authoritative Billiards must start with two humans');
assert.equal(state.mode,'blackball');
assert.equal(state.felt,'#145b9a');
assert.equal(state.orientation,'portrait');
assert.equal(state.tableLayout,'standard-blackball');
const botState=base('ludo',[{seat:0,user_id:'u1',display_name:'A'},{seat:1,user_id:null,is_bot:true,display_name:'ريبوت 1'}],{});
assert.equal(botState.players[1].isBot,true,'robot must own a real engine seat');
assert.equal(botState.players[1].userId,'bot:1','robot actions must use a server-owned identity');

// Named bots speak; they never claim to be text-only.
assert.match(tables,/if\(!BOT_GAMES\.has\(t\.rows\[0\]\.game_key\)\)/);
assert.match(tables,/أستطيع التحدث صوتياً عبر ميكروفون جهازك/);
assert.match(tables,/أسمعك وأرد عليك بالصوت/);
assert.doesNotMatch(tables,/أجيب هنا بالنصوص المكتوبة فقط/);
assert.doesNotMatch(tables,/لا أتوفر على ميزة التحدث الصوتي/);
assert.match(tables,/gameKey==='billiards'[\s\S]{0,400}لا تستخدم كلمات النرد أو الحجر أو البيت أو قطع اللودو/, 'billiards bot prompt must forbid Ludo wording');
assert.match(tables,/gameContext\+' أنت ريبوت ذكي/, 'game context must reach the AI system prompt');

// Table microphone speech reaches a bot and its answer is spoken; remote audio is unlocked on mobile.
assert.match(html,/function replyTableBotByVoice\(text\)/);
assert.match(html,/bots\.find\(b=>\{const n=String\(b\.name\|\|b\.display_name\|\|''\);/,'mic must wake the bot by its name');
assert.match(html,/sessionStorage\.setItem\('palesocial_table_bot_seat'/,'woken assistant remains selected for the session');
assert.match(html,/\/bots\/'\+bot\.seat\+'\/chat'/);
assert.match(html,/function startTableBotListening\(\)/);
assert.match(html,/function speakTableBotAnswer\(text,bot\)/);
assert.match(palesocialClient,/async function attachRemoteAudio\(id,stream,label\)/);
assert.match(palesocialClient,/function unlockCallAudio\(\)/);
assert.match(palesocialClient,/audio\[data-remote-call\]/);

console.log('Table bots, voice replies, two-human Billiards, and start wizard tests passed');
