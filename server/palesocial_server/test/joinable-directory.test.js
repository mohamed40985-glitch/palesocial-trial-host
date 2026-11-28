'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const tables=fs.readFileSync(path.join(root,'src/tables.js'),'utf8');

const source=tables.match(/function markJoinable\(rows\)\{[\s\S]*?\n\}/);
assert.ok(source,'markJoinable() must exist in tables.js');
const markJoinable=new Function(source[0]+'; return markJoinable;')();

const rows=[
  {game_key:'ludo',visibility:'public',status:'waiting',joined:false,has_present_member:true,player_count:1,bot_count:0,max_players:4},
  {game_key:'ludo',visibility:'public',status:'finished',joined:false,has_present_member:true,player_count:1,bot_count:0,max_players:4},
  {game_key:'uno',visibility:'public',status:'playing',joined:false,has_present_member:true,player_count:1,bot_count:0,max_players:4},
  {game_key:'scopa',visibility:'private',status:'waiting',joined:false,has_present_member:true,player_count:1,bot_count:0,max_players:4},
  {game_key:'cards',visibility:'public',status:'waiting',joined:true,has_present_member:true,player_count:1,bot_count:0,max_players:4},
  {game_key:'domino',visibility:'public',status:'waiting',joined:false,has_present_member:true,player_count:3,bot_count:1,max_players:4},
  {game_key:'mille',visibility:'public',status:'waiting',joined:false,has_present_member:false,player_count:1,bot_count:0,max_players:4}
];
const marked=markJoinable(rows);
assert.equal(marked.filter(r=>r.canJoinNow).length,1,'only one table is genuinely joinable');
assert.equal(marked[0].canJoinNow,true);
assert.equal(marked[1].canJoinNow,false,'finished tables are excluded');
assert.equal(marked[2].canJoinNow,false,'started tables are excluded from the create-table join list');
assert.equal(marked[3].canJoinNow,false,'private tables are excluded');
assert.equal(marked[4].canJoinNow,false,'already joined tables are excluded');
assert.equal(marked[5].canJoinNow,false,'full tables are excluded');
assert.equal(marked[6].canJoinNow,false,'tables without an online human are excluded');

assert.ok(tables.includes("router.get('/joinable-counts'"),'per-game count endpoint must exist');
assert.ok(tables.includes("t.status='waiting' AND t.visibility='public'"));
assert.ok(tables.includes("COALESCE(t.state->>'phase','') <> 'finished'"));
assert.ok(tables.includes("p.table_id=t.id AND p.user_id=$1"));
assert.ok(tables.includes("(SELECT count(*) FROM table_players p WHERE p.table_id=t.id) < t.max_players"));
assert.ok(tables.includes('markJoinable(mine.rows)'));
assert.ok(tables.includes('markJoinable(q.rows)'));
console.log('joinable per-game directory tests passed');
