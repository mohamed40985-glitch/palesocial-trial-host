'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const tables=fs.readFileSync(path.join(root,'src/tables.js'),'utf8');
const multiplayer=fs.readFileSync(path.join(root,'src/multiplayer.js'),'utf8');
const botDriver=fs.readFileSync(path.join(root,'src/bot-driver.js'),'utf8');
const engine=fs.readFileSync(path.join(root,'src/game-engine.js'),'utf8');
const {base,view}=require('../src/game-engine');

// Public join directory: active public tables with a present human; private tables need an explicit query.
assert.match(tables,/req\.query\.mine==='1'\|\|req\.query\.scope==='mine'/);
assert.match(tables,/t\.visibility='public'/);
assert.match(tables,/t\.status IN \('waiting','playing'\)/);
assert.match(tables,/has_present_member/);
assert.match(tables,/COALESCE\(t\.state->>'phase',''\) <> 'finished'/);

// A running table accepts a real member and builds the new seat from the authoritative engine.
assert.match(tables,/async function joinActiveEngineTable\(c,tableId,userId,username\)/);
assert.match(tables,/gameEngine\.base\(t\.rows\[0\]\.game_key,participants,t\.rows\[0\]\.state\?\.settings\|\|\{\}\)/);
assert.match(tables,/state\.players=\[\.\.\.\(state\.players\|\|\[\]\),seatPlayer\]/);
assert.match(tables,/if\(fresh\.private\?\.\[seat\]!==undefined\)state\.private\[seat\]=fresh\.private\[seat\]/);
assert.match(tables,/if\(t\.rows\[0\]\.status==='playing'\)/);
assert.match(tables,/status IN \('pending','accepted'\)/);
assert.match(tables,/emitJoinViews/);
assert.match(tables,/p\.isBot=false/,'a robot seat handed to a human must stop being driven by the robot driver');

// Legacy client snapshots can no longer start a game or leak raw state to the room.
assert.match(tables,/\['ludo','billiards','mille','farkle','scopa','uno','domino','cards','battleship','millionaire','survival','monopoly','snakes','snakes_ladders'\]/);
assert.doesNotMatch(tables,/emit\('table:state',\{tableId:req\.params\.id,version,state:nextState/);

// Robots are authoritative seats and all bots are driven through engine.action().
assert.match(multiplayer,/const \{driveBots\}=require\('\.\/bot-driver'\)/);
assert.match(botDriver,/engine\.action\(trial,seat,bot\.userId,action,question\)/);
const state=base('ludo',[
  {seat:0,user_id:'u1',display_name:' human '},
  {seat:1,user_id:null,is_bot:true,display_name:'ريبوت 1'}
],{});
assert.equal(state.players[1].userId,'bot:1');
assert.equal(state.players[1].isBot,true);
assert.equal(view(state,0).private[1],undefined,'the human must not receive the bot private state');

// Spectators receive board coordinates, not hidden hands or answers.
assert.match(multiplayer,/function spectatorState\(s\)/);
for(const key of ['pieces','positions','balls','pocketed','lastRoll','dice','mode','felt','orientation','tableLayout'])assert.ok(multiplayer.includes("'"+key+"'"),'spectator board field '+key+' must be exposed');
assert.doesNotMatch(multiplayer,/out\.private=[^;]*s\.private/,'spectators must not receive private hands');

console.log('active table join, robot seats, and spectator board tests passed');
