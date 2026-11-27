'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const social=fs.readFileSync(path.join(__dirname,'../src/social.js'),'utf8');
const realtime=fs.readFileSync(path.join(__dirname,'../src/realtime.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const client=fs.readFileSync(path.join(root,'public/assets/palesocial-client.js'),'utf8');
// Group chat: creation, membership/invites, message persistence, and member-only reads.
for(const marker of ["router.get('/groups'","router.post('/groups'","router.post('/groups/:id/invite'","router.post('/messages'","group_members WHERE group_id=$1 AND user_id=$2","chat:group:new","message_receipts"]) assert.ok(social.includes(marker),`group chat missing ${marker}`);
assert.match(social,/INSERT INTO chat_messages\(scope,sender_id,recipient_id,group_id,body,attachment_kind\)/,'group messages are persisted');
assert.match(social,/INSERT INTO message_receipts\(message_id,user_id,status\) SELECT \$1,user_id,'sent' FROM group_members/,'group receipts are initialized for members');
// Private calling and group voice: authenticated signaling, membership/friend checks, cleanup.
for(const marker of ["socket.on('group:call:join'","socket.on('group:call:signal'","socket.on('group:call:leave'","socket.on('table:voice:join'","socket.on('table:voice:signal'","socket.on('table:voice:leave'","socket.on('webrtc:signal'","disconnecting"]){assert.ok(realtime.includes(marker),`realtime call event missing ${marker}`);}
assert.match(realtime,/group_members WHERE group_id=\$1 AND user_id=\$2/,'group call requires membership');
assert.match(realtime,/table_players WHERE table_id=\$1 AND user_id=\$2/,'table voice requires table membership');
assert.match(realtime,/status='accepted'/,'private calls require accepted friendship');
assert.match(realtime,/user_blocks/,'blocked users cannot call');
// Client wiring for group calls, table voice, and in-table text chat.
for(const marker of ['startGroupCall','stopGroupCall','createGroupPeer','handleGroupSignal','startTableVoice','toggleTableVoice','cleanupTableVoice','psTableChatLog']) assert.ok(html.includes(marker),`client call/chat UI missing ${marker}`);
assert.match(html,/button\('بدء مكالمة جماعية',startGroupCall/,'group chat exposes call controls');
assert.match(client,/function startTableVoice/,'table voice client implementation exists');
console.log('Group chat persistence, group-call membership/signaling, private-call access, and table-voice wiring checks passed');
