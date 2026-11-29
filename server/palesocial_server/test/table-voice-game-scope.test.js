'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const clientRoot=path.resolve(root,'../..');
const html=fs.readFileSync(path.join(clientRoot,'public/index.html'),'utf8');
const robotChat=fs.readFileSync(path.join(clientRoot,'public/assets/robot-chat.js'),'utf8');
const tables=fs.readFileSync(path.join(root,'src/tables.js'),'utf8');
const multiplayer=fs.readFileSync(path.join(root,'src/multiplayer.js'),'utf8');
const realtime=fs.readFileSync(path.join(root,'src/realtime.js'),'utf8');
const rootHtml=fs.readFileSync(path.join(clientRoot,'index.html'),'utf8');

// The deployed entry point and its static mirror must stay identical.
assert.equal(html,rootHtml,'public/index.html and index.html must stay identical');

// Every game-specific control is tagged and hidden outside its own game.
assert.match(html,/function applyGameScopedUI\(\)/);
assert.match(html,/document\.querySelectorAll\('\[data-games\]'\)\.forEach/);
for(const id of ['diceChoices','dice','rollDice','colorChoice','pieceChoices'])assert.match(html,new RegExp('id="'+id+'"[^>]*data-games="ludo"'),'Ludo control '+id+' must be game-scoped');
assert.match(html,/<div class="panel" data-games="ludo"><h3>قطع اللعب<\/h3>/,'the Ludo piece panel and its buttons must be game-scoped');
assert.match(html,/id="thousandArea" data-games="mille"/);
assert.match(html,/centersBtn\.dataset\.games='ludo'/);
assert.match(html,/historyBtn\.dataset\.games='ludo'/);
assert.match(html,/menuLabel='خيارات إضافية'/);
assert.match(html,/toggle\.textContent=menuLabel/);
assert.match(html,/optionsBtn\.textContent=menuLabel/);
assert.match(html,/show\('gameOptionsToggle',!!t\?\.serverBacked&&!!started&&key!=='billiards'\)/);
assert.match(html,/page\.classList\.toggle\('mille-mode',key==='mille'\)/);
assert.match(html,/window\.PS_APPLY_GAME_UI\?\.\(\);window\.PS_BOTS_CHANGED\?\.\(\)/);
assert.match(html,/window\.PS_APPLY_GAME_UI\?\.\(\);}window\.PS_ACTIVATE_GAME_UI/);

// The table microphone never announces that a robot is listening, and never restarts listening by itself.
assert.doesNotMatch(html,/سيستمع ريبوت الطاولة لسؤالك/);
assert.doesNotMatch(html,/تحدث الآن؛ سيسمعك الريبوت/);
assert.doesNotMatch(html,/setTimeout\(startTableBotListening/);
assert.doesNotMatch(html,/aria-label','المايك مفعّل؛ تحدث ليسمعك ريبوت الطاولة/);
assert.match(html,/if\(!SR\|\|tableBotRecognition\|\|!activeTableVoiceId\|\|tableVoiceMuted\|\|!tableChatBot\(\)\)return;/);
assert.match(html,/function recordSpoken\(text\)/);
assert.doesNotMatch(html,/id="dice"[^>]*aria-live/);
assert.doesNotMatch(html,/id="centersPanel"[^>]*aria-live/);
assert.match(html,/function logMove\(s\)\{[^}]*announceGameEvent\(s\)/,'routine move events must reach TalkBack through the aria-live announcer');
assert.match(html,/function speakSystemNotice\(text\)\{screenRead\(text\);\}/,'table notices must use screen-reader delivery, not app TTS');
assert.doesNotMatch(html,/function speakSystemNotice\(text\)\{[^}]*speakWithVoice/, 'ordinary game notices must not be narrated by the app');
assert.match(html,/function pieceSummary\(p\)/,'centers show one concise summary per player');
assert.match(html,/beep\(p===table\.players\[localSeat\(\)\]/,'win sound follows the local server seat');
assert.match(html,/playOutcome\(winner===localSeat\(\)\)/);
assert.match(html,/if\(winner>=0\)beep\(winner===localSeat\(\)/);
assert.match(html,/if\(m\.sender_id!==me\?\.id\)speakSpokenMessage\(m\.body\)/);
assert.ok(html.includes("socket.on('chat:table:new',m=>{if(m.sender_id!==me?.id)speakSpokenMessage(m.body);});"),'incoming table messages must not be appended to the table chat log');
assert.ok(html.includes('if(m.sender_id&&window.PS_USER?.id&&m.sender_id!==window.PS_USER.id)return;'),'saved table history must hide other players from the table chat log');
for(const event of ['join','leave','owner','replace'])assert.ok(html.includes("d.event==='"+event+"'"),'spoken notice for '+event+' must be wired');
assert.match(html,/if\(!cfg\.turnConfigured\)console\.warn/);

// A single named bot answers automatically; with several bots no bot is chosen until the user selects one by name.
assert.match(html,/function tableChatBot\(\)\{const bots=tableBots\(\)/);
assert.match(html,/if\(bots\.length>1&&!chosen\)return null/);
assert.match(html,/const bot=chosen\|\|bots\[0\]/);
assert.match(html,/window\.PS_BOT_SUBMIT\(text,bot\.seat\)/);
assert.match(html,/window\.PS_TABLE_MIC_SPEAK=async/);
assert.match(robotChat,/window\.PS_SELECT_BOT=seat=>/);
assert.match(robotChat,/window\.PS_BOT_SUBMIT=async\(text,seat\)=>/);
assert.match(robotChat,/window\.PS_SELECTED_BOT_SEAT=activeSeat/);
assert.match(robotChat,/activeSeat=n;window\.PS_SELECTED_BOT_SEAT=activeSeat/);
assert.match(robotChat,/botRows\.find\(b=>Number\(b\.seat\)===Number\(activeSeat\)\)/);
assert.doesNotMatch(robotChat,/اختر الريبوت بالاسم|psBotSelect|تتحدث الآن مع/);
assert.match(robotChat,/window\.PS_TABLE_MIC_SPEAK\?\.\(\)/);
assert.doesNotMatch(robotChat,/الصوت يعمل/);
assert.doesNotMatch(robotChat,/مايك الطاولة/);
assert.match(robotChat,/aria-label="رسالة الطاولة"/);
assert.doesNotMatch(robotChat,/function toggleMic\(/);
assert.doesNotMatch(robotChat,/new SR\(\)/);

// A robot seat can be replaced by a real player during an active game; presence events carry a name.
assert.match(tables,/router\.post\('\/:id\/replace-bot'/);
assert.doesNotMatch(tables,/طوال الجولة|طوال الجلسة|قلت ريبوت|يا ريبوت/,'bot replies must not claim session-long name/robot triggering');
assert.match(tables,/event:'replace',username:u\.rows\[0\]\.username/);
assert.match(tables,/event:'join',username:req\.user\.username/);
assert.match(tables,/event:'leave',username:req\.user\.username/);
assert.match(tables,/notice=\{event:'owner',username:newOwner\.rows\[0\]\?\.username/);
assert.match(html,/\/api\/tables\/'\+table\.id\+'\/replace-bot'/);
assert.match(html,/استبدال الريبوت بـ /);

// Two seats (humans and/or robots) can play every authoritative game; four-seat card variants fall back to Concan.
assert.match(multiplayer,/if\(participants\.length===2\)settings\.cardVariant='concan'/);
assert.match(multiplayer,/هذا النوع من الشدة يحتاج أربعة مقاعد/);
assert.match(multiplayer,/engine\.base\(t\.rows\[0\]\.game_key,participants,settings\)/);
assert.match(multiplayer,/if\(!humans\.length\|\|\(participants\.length<2&&t\.rows\[0\]\.game_key!=='millionaire'\)\)/);

// Join directory: public tables only, real counts, one-line rows, long-press names and TalkBack-safe back.
assert.match(tables,/player_names/,'table list must expose player names for the long-press screen');
assert.match(html,/function publicJoinTables\(rows\)\{return \(rows\|\|\[\]\)\.filter\(t=>t\.visibility==='public'\);\}/);
assert.match(html,/const label=name\+' المالك '\+\(t\.owner\|\|'مالك الطاولة'\)\+' اللاعبون '\+Number\(t\.player_count\|\|0\)/);
assert.match(html,/el\('button',label,'panel join-row'\)/);
assert.match(html,/setTimeout\(openPlayers,550\)/);
assert.match(html,/button\('رجوع',joinBack,'join-back'\)/);
assert.match(html,/current==='joinPage'&&typeof window\.PS_JOIN_BACK==='function'/);
assert.match(html,/Array\.isArray\(table\.player_names\)/);

// Chat composer stays visible; TalkBack stops and live announcements are muted while composing.
assert.match(html,/\.ps-message-view \.chat-compose\{position:sticky;bottom:0/);
assert.match(html,/#chatConversation \.chat-compose\{position:sticky;bottom:0/);
assert.match(html,/function isComposer\(target\)/);
assert.match(html,/input\.addEventListener\('focus',stopTalkBack\)/);
assert.match(html,/silenceLogsWhileTyping\(true\)/);
assert.match(html,/currentLog\.scrollTop=currentLog\.scrollHeight/);

// Spectators hear sanitized move speech and never receive private engine state or table voice membership.
assert.match(multiplayer,/\/:tableId\/public-state/);
assert.match(multiplayer,/function emitMoveNotice\(io,tableId,notice\)\{if\(io\)io\.to\('table:'\+tableId\)\.emit\('game:move-announced',notice\);\}/);
assert.doesNotMatch(multiplayer,/game:move-announced[^\n]*engine\.view/,'public move notices must not include engine.view state');
assert.match(html,/socket\.on\('game:move-announced',d=>\{if\(window\.table\?\.id!==d\.tableId\|\|!d\.speech\)return;/);
assert.match(html,/\/api\/multiplayer\/'\+t\.id\+'\/public-state/);
assert.ok(realtime.includes("socket.on('table:spectate'"),'client spectator join must be authorized');
assert.ok(realtime.includes("socket.join('table:'+tableId)"));
const spectateStart=realtime.indexOf("socket.on('table:spectate'"),voiceStart=realtime.indexOf("socket.on('table:voice:join'");
assert.ok(spectateStart>=0&&voiceStart>spectateStart,'spectate and table-voice handlers must both exist');
assert.ok(!realtime.slice(spectateStart,voiceStart).includes('tablevoice:'),'spectators must never join the table voice room');

console.log('Game-scoped options, single-mic bot routing, spoken table events, join/chat/call UI and spectator privacy tests passed');
