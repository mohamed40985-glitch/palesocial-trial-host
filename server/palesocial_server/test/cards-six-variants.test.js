'use strict';
const assert=require('node:assert/strict');
const {base,action,view}=require('../src/game-engine');
const four=Array.from({length:4},(_,i)=>({seat:i,user_id:'u'+i,display_name:'P'+i}));
const suit=['S','H','D','C'];
for(const variant of ['tarneeb','trix','hand','concan','basra','pinochle']){
 const s=base('cards',four,{cardVariant:variant});
 assert.equal(s.variant,variant);assert.equal(s.players.length,4);
 for(const p of four)assert.ok(view(s,p.seat).private.hand.length>0);
}
// Tarneeb: complete bidding with a legal contract and pass sequence.
{
 const s=base('cards',four,{cardVariant:'tarneeb'});
 action(s,0,'u0',{type:'bid',bid:7,trump:'S'});
 action(s,1,'u1',{type:'pass'});action(s,2,'u2',{type:'pass'});action(s,3,'u3',{type:'pass'});
 assert.equal(s.phase,'playing');assert.equal(s.trumpSuit,'S');assert.equal(s.turnSeat,0);
}
// Trix: the kingdom owner can select a contract and the first legal seven can be played.
{
 const s=base('cards',four,{cardVariant:'trix'});
 s.private[0].hand=[{id:'sevenH',suit:'H',value:7}];
 for(let seat=1;seat<4;seat++)s.private[seat].hand=[{id:'x'+seat,suit:suit[seat],value:3}];
 action(s,0,'u0',{type:'chooseContract',contract:'trix'});
 action(s,0,'u0',{type:'play',cardId:'sevenH'});
 assert.equal(s.trixBoard.H.length,1);assert.equal(s.turnSeat,1);
}
// Hand and Pinochle both complete a four-player trick and advance to the winner.
for(const variant of ['hand','pinochle']){
 const s=base('cards',four,{cardVariant:variant});
 for(let seat=0;seat<4;seat++)s.private[seat].hand=[{id:variant+seat,suit:'S',value:2+seat}];
 for(let seat=0;seat<4;seat++)action(s,seat,'u'+seat,{type:'play',cardId:variant+seat});
 assert.equal(s.trick.length,0);assert.equal(s.trickScores[3],1);assert.equal(s.phase,'roundReview');assert.equal(s.turnSeat,0);
}
// Concan: draw, discard, then declare with seven melded cards and one discard.
{
 const s=base('cards',four,{cardVariant:'concan'});action(s,0,'u0',{type:'draw'});assert.equal(s.private[0].hand.length,8);
 const h=s.private[0].hand;s.private[0].hand=[{id:'a1',suit:'H',value:3},{id:'a2',suit:'H',value:4},{id:'a3',suit:'H',value:5},{id:'b1',suit:'S',value:8},{id:'b2',suit:'D',value:8},{id:'b3',suit:'C',value:8},{id:'b4',suit:'H',value:8},{id:'x',suit:'S',value:2}];
 const result=action(s,0,'u0',{type:'declare',groups:[['a1','a2','a3'],['b1','b2','b3','b4']],discardCardId:'x'});
 assert.equal(result.won,true);assert.equal(s.phase,'finished');assert.equal(s.winnerSeat,0);void h;
}
// Hand: complete a round and award one point per won trick.
{
 const s=base('cards',four,{cardVariant:'hand'});
 for(let seat=0;seat<4;seat++)s.private[seat].hand=Array.from({length:13},(_,i)=>({id:'h'+seat+'-'+i,suit:'S',value:2+seat}));
 for(let trick=0;trick<13;trick++){for(let k=0;k<4;k++){const seat=s.turnSeat,card=s.private[seat].hand[0];action(s,seat,'u'+seat,{type:'play',cardId:card.id});}}
 assert.equal(s.phase,'roundReview');assert.equal(s.scores[3],13);assert.equal(s.lastHandResult.tricks[3],13);
}
// Pinochle: score trick cards for the winning partnership and award ten for the last trick.
{
 const s=base('cards',four,{cardVariant:'pinochle'});
 for(let seat=0;seat<4;seat++)s.private[seat].hand=Array.from({length:12},(_,i)=>({id:'p'+seat+'-'+i,suit:'S',value:[9,10,11,14][seat]}));
 for(let trick=0;trick<12;trick++){for(let k=0;k<4;k++){const seat=s.turnSeat,card=s.private[seat].hand[0];action(s,seat,'u'+seat,{type:'play',cardId:card.id});}}
 assert.equal(s.phase,'roundReview');assert.equal(s.teamTrickPoints[0],0);assert.equal(s.teamTrickPoints[1],286);assert.equal(s.scores[1],286);assert.equal(s.scores[3],286);assert.equal(s.lastPinochleResult.lastTrickBonus,10);
}
// Basra: capture a matching-value table card and keep the turn state consistent.
{
 const s=base('cards',four,{cardVariant:'basra'});s.private[0].hand=[{id:'play7',suit:'H',value:7}];s.tableCards=[{id:'table7',suit:'D',value:7}];
 const r=action(s,0,'u0',{type:'play',cardId:'play7',captureIds:['table7']});assert.equal(r.captured,1);assert.equal(s.captured[0].length,2);assert.equal(s.tableCards.length,0);
}
console.log('Six card variants: initialization and core move regression tests passed');
