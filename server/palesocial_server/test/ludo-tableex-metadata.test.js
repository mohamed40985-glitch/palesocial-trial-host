'use strict';
const assert=require('node:assert/strict');
const {base,action}=require('../src/game-engine');
const {moveNoticeDetails}=require('../src/move-notice-metadata');

const players=[{seat:0,user_id:'u1',display_name:'A'},{seat:1,user_id:'u2',display_name:'B'}];
function ready(colors={0:'red',1:'blue'},turnSeat=0){
  const s=base('ludo',players);
  s.ludoPhase='playing';s.colors=colors;s.turnSeat=turnSeat;
  return s;
}
function withDice(values,fn){
  const restore=Math.random;let i=0;
  Math.random=()=>values[i++]/6-0.0001;
  try{return fn();}finally{Math.random=restore;}
}

// TableEx-style entry squares: red/green leave from 1, blue/yellow from 27.
{
  const s=ready();s.pieces[0][0]=0;
  const result=withDice([4],()=>action(s,0,'u1',{type:'roll'}));
  assert.match(result.announcement,/تم نقل أحمر 1 من المربع 1 لمربع 5/);
  assert.equal(result.appliedMoves[0].fromSquare,'المربع 1');
  assert.equal(result.appliedMoves[0].toSquare,'المربع 5');
  assert.equal(result.cue,'move');
  assert.equal(result.appliedMoves[0].capture,false);
  assert.deepEqual(result.appliedMoves[0].captured,[]);
  const details=moveNoticeDetails('roll',result);
  assert.equal(details.cue,'move');
  assert.equal(details.captured,false);
  assert.equal(details.announcement,result.announcement);
  assert.equal(details.fromSquare,'المربع 1');
  assert.equal(details.toSquare,'المربع 5');
  assert.equal(details.appliedMoves.length,1);
  assert.equal(details.appliedMoves[0].cue,'move');
  assert.equal(s.lastMove.cue,'move');
}
{
  const s=ready({0:'red',1:'blue'},1);s.pieces[1][0]=0;
  const result=withDice([1],()=>action(s,1,'u2',{type:'roll'}));
  assert.match(result.announcement,/تم نقل أزرق 1 من المربع 27 لمربع 28/);
  assert.equal(result.appliedMoves[0].fromSquare,'المربع 27');
  assert.equal(result.appliedMoves[0].toSquare,'المربع 28');
  const details=moveNoticeDetails('roll',result);
  assert.equal(details.fromSquare,'المربع 27');
  assert.equal(details.toSquare,'المربع 28');
}
{
  const s=ready({0:'red',1:'green'},1);s.pieces[1][0]=0;
  const result=withDice([1],()=>action(s,1,'u2',{type:'roll'}));
  assert.match(result.announcement,/تم نقل أخضر 1 من المربع 1 لمربع 2/);
}
{
  const s=ready({0:'red',1:'yellow'},1);s.pieces[1][0]=0;
  const result=withDice([1],()=>action(s,1,'u2',{type:'roll'}));
  assert.match(result.announcement,/تم نقل أصفر 1 من المربع 27 لمربع 28/);
}

// Free mode spreads the homes over displayed squares 1, 14, 27 and 40.
{
  const four=[0,1,2,3].map(seat=>({seat,user_id:'u'+seat,display_name:'P'+seat}));
  const colorNames={0:'red',1:'blue',2:'green',3:'yellow'};
  const expected={0:['المربع 1','المربع 2'],1:['المربع 14','المربع 15'],2:['المربع 27','المربع 28'],3:['المربع 40','المربع 41']};
  for(let seat=0;seat<4;seat++){
    const s=base('ludo',four,{ludoMode:'free'});
    assert.equal(s.settings.ludoMode,'free');
    assert.equal(s.safeCells.length,8,'safe squares are always active in free mode');
    s.ludoPhase='playing';s.colors=Object.fromEntries([0,1,2,3].map(i=>[i,colorNames[i]]));s.turnSeat=seat;s.pieces[seat][0]=0;
    const result=withDice([1],()=>action(s,seat,'u'+seat,{type:'roll'}));
    assert.equal(result.appliedMoves[0].fromSquare,expected[seat][0],'seat '+seat+' start');
    assert.equal(result.appliedMoves[0].toSquare,expected[seat][1],'seat '+seat+' next square');
  }
  // Three players can only play Free mode.
  const three=base('ludo',four.slice(0,3),{ludoTeams:true,ludoSafe:false});
  assert.equal(three.settings.ludoMode,'free');
  assert.equal(three.settings.ludoTeams,false);
  assert.equal(three.safeCells.length,8);
}

// Each audible Ludo event carries explicit public metadata for web and native clients.
{
  const s=ready();
  const rolled=withDice([4],()=>action(s,0,'u1',{type:'roll'}));
  assert.equal(rolled.rollSpeech,'A رمى النرد 4');
  assert.equal(rolled.cue,'roll');
  assert.equal(moveNoticeDetails('roll',rolled).cue,'roll');
}
{
  const s=ready();s.pieces[0][0]=0;s.pieces[1][0]=27;
  const result=withDice([1],()=>action(s,0,'u1',{type:'roll'}));
  assert.equal(result.cue,'capture');
  assert.equal(result.appliedMoves[0].capture,true);
  assert.equal(result.captured,true);
  assert.equal(result.appliedMoves[0].captured.length,1);
  const details=moveNoticeDetails('roll',result);
  assert.equal(details.cue,'capture');
  assert.equal(details.captured,true);
  assert.equal(s.lastMove.cue,'capture');
}
{
  const s=ready();
  withDice([6],()=>action(s,0,'u1',{type:'roll'}));
  s.rolling=false;
  const result=action(s,0,'u1',{type:'move',piece:0});
  assert.equal(result.cue,'houseOpen');
  const details=moveNoticeDetails('move',result);
  assert.equal(details.fromSquare,'المربع 1');
  assert.equal(details.cue,'houseOpen');
}
{
  const s=ready();s.pieces[0][0]=57;
  const result=withDice([1],()=>action(s,0,'u1',{type:'roll'}));
  assert.equal(result.cue,'houseFinish');
  const details=moveNoticeDetails('roll',result);
  assert.equal(details.toSquare,'النهاية');
  assert.equal(details.cue,'houseFinish');
}
{
  const s=ready();s.rollQueue=[2];s.rolling=false;
  const result=action(s,0,'u1',{type:'pass'});
  assert.equal(result.cue,'turn');
  assert.equal(moveNoticeDetails('pass',result).cue,'turn');
}
{
  const s=ready();s.ludoPhase='awaitColor';s.colorSeat=0;s.rolls=[6];
  const result=action(s,0,'u1',{type:'chooseColor',color:'red'});
  assert.equal(result.cue,'houseOpen');
  assert.equal(moveNoticeDetails('chooseColor',result).cue,'houseOpen');
}
{
  const details=moveNoticeDetails('start',{cue:'start'});
  assert.equal(details.cue,'start');
  assert.deepEqual(details.appliedMoves,[]);
}

console.log('Ludo TableEx entry squares and explicit sound/announcement metadata tests passed');
