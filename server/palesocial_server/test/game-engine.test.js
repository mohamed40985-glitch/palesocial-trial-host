'use strict';
const assert=require('node:assert/strict');
const {base,view,action,scoreFarkleDice,hasScoringDice}=require('../src/game-engine');
const players=[{seat:0,user_id:'u1',display_name:'A'},{seat:1,user_id:'u2',display_name:'B'}];
for(const key of ['ludo','mille','farkle','scopa','uno','domino','billiards','battleship','millionaire','survival']){
 const s=base(key,players);assert.equal(s.gameKey,key);assert.equal(s.players.length,2);assert.ok(view(s,0).private);
}

// Ludo: the server owns every roll, colour choice and token movement.
function ludoReady(){const ludo=base('ludo',players);ludo.ludoPhase='playing';ludo.colors={0:'red',1:'blue'};ludo.turnSeat=0;return ludo;}
function withRolls(values,fn){const restore=Math.random;let i=0;Math.random=()=>values[i++]/6-0.0001;try{return fn();}finally{Math.random=restore;}}
{
  const ludo=base('ludo',players);assert.deepEqual(ludo.pieces[0],[-1,-1,-1,-1]);
  withRolls([6],()=>{
   const rolled=action(ludo,0,'u1',{type:'roll'});
   assert.equal(rolled.rolled,6);assert.equal(rolled.needsColor,true);assert.equal(ludo.ludoPhase,'awaitColor');
   assert.throws(()=>action(ludo,0,'u1',{type:'move',piece:0}),/اختر اللون أولاً/);
   assert.throws(()=>action(ludo,0,'u1',{type:'move',piece:9}),/اختر اللون أولاً/);
   const chosen=action(ludo,0,'u1',{type:'chooseColor',color:'red'});
   assert.equal(chosen.chosen,true);assert.equal(ludo.ludoPhase,'playing');assert.match(chosen.announcement,/اختار الأحمر/);
   assert.throws(()=>action(ludo,1,'u2',{type:'roll'}),/ليس دورك/);
  });
}
{
  // 6 gives another roll; no token may be played until the sequence finishes.
  const ludo=ludoReady();
  withRolls([6,4],()=>{
   action(ludo,0,'u1',{type:'roll'});assert.equal(ludo.rolling,true);
   assert.throws(()=>action(ludo,0,'u1',{type:'move',piece:0}),/اكتملت رميات النرد/);
   const second=action(ludo,0,'u1',{type:'roll'});
   assert.deepEqual(ludo.rolls,[6,4]);assert.deepEqual(ludo.rollQueue,[6,4]);assert.equal(ludo.rolling,false);
   assert.deepEqual(ludo.pieces[0],[-1,-1,-1,-1],'non-six must not auto-play before the six');
   action(ludo,0,'u1',{type:'move',piece:0});assert.equal(ludo.pieces[0][0],4);
   assert.deepEqual(ludo.rollQueue,[]);
   assert.match(second.announcement,/رمى النرد 4/);
  });
}
{
  // After a consumed six, the extra roll starts a fresh sequence.
  const fresh=ludoReady();
  withRolls([6,4,2],()=>{
    action(fresh,0,'u1',{type:'roll'});
    action(fresh,0,'u1',{type:'roll'});
    action(fresh,0,'u1',{type:'move',piece:0});
    assert.equal(fresh.rolling,true,'extra roll pending');
    assert.deepEqual(fresh.rollQueue,[]);
    const extraRoll=action(fresh,0,'u1',{type:'roll'});
    assert.equal(extraRoll.rolled,2);
    assert.deepEqual(fresh.rollQueue,[],'extra roll must not replay previously consumed dice');
    assert.equal(fresh.pieces[0][0],6);
  });
}
{
  // 6 6 1: both sixes must be played before the 1.
  const ludo=ludoReady();
  withRolls([6,6,1],()=>{
   action(ludo,0,'u1',{type:'roll'});action(ludo,0,'u1',{type:'roll'});const last=action(ludo,0,'u1',{type:'roll'});
   assert.deepEqual(ludo.rolls,[6,6,1]);assert.deepEqual(ludo.rollQueue,[6,6,1]);assert.equal(ludo.rolling,false);
   action(ludo,0,'u1',{type:'move',piece:0});assert.deepEqual(ludo.rollQueue,[6,1]);
   action(ludo,0,'u1',{type:'move',piece:1});assert.deepEqual(ludo.rollQueue,[1]);
   const played=action(ludo,0,'u1',{type:'move',piece:0});assert.deepEqual(ludo.rollQueue,[]);assert.ok(played.announcement);
   assert.match(last.announcement,/رمى النرد 1/);
  });
  // A single 4 with one open house moves only that house and announces it.
  const single=ludoReady();single.pieces[0][0]=0;
  withRolls([4],()=>{
   const moved=action(single,0,'u1',{type:'roll'});
   assert.equal(single.pieces[0][0],4);assert.deepEqual(single.pieces[0].slice(1),[-1,-1,-1]);
    assert.match(moved.announcement,/تم نقل أحمر 1 من المربع 1 لمربع 5/);
  });
}
{
  const ludo=ludoReady();ludo.pieces[0][0]=0;ludo.pieces[1][0]=27;
  withRolls([1],()=>{
   const moved=action(ludo,0,'u1',{type:'roll'});
   assert.equal(moved.applied.filter(x=>x.captured?.length).length,1);assert.equal(ludo.pieces[1][0],-1);assert.equal(ludo.pieces[0][0],1);assert.match(moved.announcement,/أعاد أزرق 1 إلى القاعدة/);
   assert.equal(ludo.turnSeat,0);assert.throws(()=>action(ludo,1,'u2',{type:'roll'}),/ليس دورك/);
  });
}
{
  const ludo=ludoReady();ludo.pieces[0][0]=57;
  withRolls([1],()=>{
   const won=action(ludo,0,'u1',{type:'roll'});
   assert.equal(won.applied[0].won,false);assert.equal(ludo.pieces[0][0],58);assert.equal(ludo.finished[0],1);
   assert.equal(ludo.phase,'playing');assert.equal(ludo.turnSeat,1);
  });
}
{
  const ludo=ludoReady();
  withRolls([6,6,6],()=>{
   action(ludo,0,'u1',{type:'roll'});action(ludo,0,'u1',{type:'roll'});const third=action(ludo,0,'u1',{type:'roll'});
   assert.equal(third.forfeited,true);assert.equal(ludo.turnSeat,1);assert.deepEqual(ludo.rolls,[]);
   assert.deepEqual(ludo.rollQueue,[]);assert.match(ludo.lastAnnouncement,/ثلاث ستات/);
  });
}
{
  const ludo=ludoReady();ludo.pieces[0][0]=0;ludo.pieces[0][1]=1;
  withRolls([2],()=>{
   action(ludo,0,'u1',{type:'roll'});const v=view(ludo,0);
   for(const key of ['ludoPhase','colorSeat','colors','rolls','rollQueue','rolling','extraRoll','lastAnnouncement'])assert.ok(key in v,key+' must be public');
   assert.deepEqual(v.rolls,[2]);assert.equal(v.ludoPhase,'playing');
  });
}
{const mono=base('monopoly',players);assert.equal(mono.chanceDeck.length,16);assert.equal(mono.communityDeck.length,16);assert.equal(mono.cash[0],1500);mono.positions[0]=39;const restore=Math.random;try{Math.random=()=>0;const move=action(mono,0,'u1',{type:'roll'});assert.equal(move.roll,2);assert.equal(mono.pendingPurchase,1);assert.throws(()=>action(mono,1,'u2',{type:'roll'}),/ليس دورك/);action(mono,0,'u1',{type:'buy'});assert.equal(mono.owners[1],0);assert.equal(mono.cash[0],1640);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=39;mono.owners[1]=1;const restore=Math.random;try{Math.random=()=>0;const move=action(mono,0,'u1',{type:'roll'});assert.equal(move.rent,2);assert.equal(mono.cash[0],1698);assert.equal(mono.cash[1],1502);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=39;const restore=Math.random;try{Math.random=()=>0;action(mono,0,'u1',{type:'roll'});action(mono,0,'u1',{type:'decline'});assert.ok(mono.auction);assert.equal(mono.turnSeat,1);action(mono,1,'u2',{type:'bid',amount:100});assert.equal(mono.auction.highBidder,1);action(mono,0,'u1',{type:'passAuction'});assert.equal(mono.auction,null);assert.equal(mono.owners[1],1);assert.equal(mono.cash[1],1400);assert.equal(mono.lastEvent.type,'auctionWon');}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.owners[1]=0;const before=mono.cash[0];const mort=action(mono,0,'u1',{type:'mortgage',tile:1});assert.equal(mort.value,30);assert.equal(mono.cash[0],before+30);assert.equal(mono.mortgaged[1],true);const unmort=action(mono,0,'u1',{type:'unmortgage',tile:1});assert.equal(unmort.cost,33);assert.equal(mono.mortgaged[1],undefined);}
{const mono=base('monopoly',players);mono.positions[0]=39;const restore=Math.random;try{Math.random=()=>0;action(mono,0,'u1',{type:'roll'});action(mono,0,'u1',{type:'decline'});action(mono,1,'u2',{type:'passAuction'});const result=action(mono,0,'u1',{type:'passAuction'});assert.equal(result.unsold,true);assert.equal(mono.owners[1],undefined);assert.equal(mono.auction,null);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.owners[6]=mono.owners[8]=mono.owners[9]=0;const before=mono.cash[0];action(mono,0,'u1',{type:'build',tile:6});assert.equal(mono.houses[6],1);assert.throws(()=>action(mono,0,'u1',{type:'build',tile:6}),/بالتساوي/);action(mono,0,'u1',{type:'build',tile:8});action(mono,0,'u1',{type:'build',tile:9});action(mono,0,'u1',{type:'build',tile:6});assert.equal(mono.houses[6],2);assert.equal(mono.cash[0],before-200);const sold=action(mono,0,'u1',{type:'sellBuilding',tile:6});assert.equal(sold.level,1);assert.equal(mono.cash[0],before-175);assert.throws(()=>action(mono,0,'u1',{type:'mortgage',tile:6}),/بيع جميع منازل/);}
{const mono=base('monopoly',players);mono.positions[0]=4;mono.owners[6]=1;mono.houses[6]=1;const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(result.rent,30);assert.equal(mono.cash[1],1500+30);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.owners[1]=mono.owners[3]=0;mono.houses[1]=mono.houses[3]=4;const hotel=action(mono,0,'u1',{type:'build',tile:1});assert.equal(hotel.built,'hotel');assert.equal(mono.houses[1],5);const sold=action(mono,0,'u1',{type:'sellBuilding',tile:1});assert.equal(sold.sold,'hotel');assert.equal(mono.houses[1],4);}
{const mono=base('monopoly',players);mono.positions[0]=39;mono.owners[1]=1;mono.mortgaged[1]=true;const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(result.rent,0);assert.equal(mono.cash[1],1500);}finally{Math.random=restore;}}
// Monopoly player-to-player trading: the recipient may accept/reject outside
// their turn, cash and titles transfer atomically, and encumbered/built groups
// cannot be traded by this implementation.
{const mono=base('monopoly',players);mono.owners[1]=0;mono.owners[3]=1;const offer=action(mono,0,'u1',{type:'offerTrade',to:1,giveCash:100,receiveCash:50,giveProperties:[1],receiveProperties:[3]});assert.equal(offer.offered,true);assert.equal(mono.turnSeat,0);assert.throws(()=>action(mono,0,'u1',{type:'roll'}),/عرض التبادل/);const accepted=action(mono,1,'u2',{type:'acceptTrade'});assert.equal(accepted.trade,'accepted');assert.equal(mono.owners[1],1);assert.equal(mono.owners[3],0);assert.equal(mono.cash[0],1450);assert.equal(mono.cash[1],1550);assert.equal(mono.tradeOffer,null);}
{const mono=base('monopoly',players);mono.owners[1]=0;action(mono,0,'u1',{type:'offerTrade',to:1,giveProperties:[1]});assert.throws(()=>action(mono,0,'u1',{type:'acceptTrade'}),/موجّه/);assert.equal(action(mono,1,'u2',{type:'rejectTrade'}).trade,'rejected');assert.equal(mono.owners[1],0);}
{const mono=base('monopoly',players);mono.owners[1]=0;mono.mortgaged[1]=true;assert.throws(()=>action(mono,0,'u1',{type:'offerTrade',to:1,giveProperties:[1]}),/مرهون/);mono.mortgaged[1]=false;mono.owners[3]=0;mono.houses[1]=1;assert.throws(()=>action(mono,0,'u1',{type:'offerTrade',to:1,giveProperties:[1]}),/مباني/);}
// Monopoly bankruptcy: creditor receives the debtor's titles, buildings and
// mortgages are cleared, and the bankrupt seat is skipped in future turns.
{const mono=base('monopoly',players);mono.cash[0]=-25;mono.phase='review';mono.debtCreditor=1;mono.owners[1]=0;mono.owners[3]=0;mono.houses[1]=2;mono.mortgaged[3]=true;const result=action(mono,0,'u1',{type:'declareBankrupt'});assert.equal(result.bankrupt,true);assert.equal(mono.bankrupt[0],true);assert.equal(mono.owners[1],1);assert.equal(mono.owners[3],1);assert.equal(mono.houses[1],undefined);assert.equal(mono.mortgaged[3],undefined);assert.equal(mono.cash[0],0);assert.equal(mono.phase,'finished');assert.equal(mono.winnerSeat,1);assert.throws(()=>action(mono,0,'u1',{type:'roll'}),/انتهت اللعبة/);}
// A bank debt returns properties to the bank; with one active player left,
// the server ends the match and declares that player the winner.
{const mono=base('monopoly',players);mono.cash[0]=-100;mono.phase='review';mono.debtCreditor=null;mono.owners[6]=0;const result=action(mono,0,'u1',{type:'declareBankrupt'});assert.equal(result.bankrupt,true);assert.equal(mono.owners[6],undefined);assert.equal(mono.phase,'finished');assert.equal(mono.winnerSeat,1);}
// A debtor may liquidate an owned asset before declaring bankruptcy; once
// the balance is non-negative, the review phase closes and the next turn begins.
{const mono=base('monopoly',players);mono.cash[0]=-20;mono.phase='review';mono.debtCreditor=1;mono.owners[1]=0;const result=action(mono,0,'u1',{type:'mortgage',tile:1});assert.equal(result.debtCleared,true);assert.equal(mono.cash[0],10);assert.equal(mono.phase,'playing');assert.equal(mono.turnSeat,1);}
// Monopoly Chance and Community Chest decks: card effects, movement, rent,
// repairs and jail-free cards are resolved by the authoritative server.
{const mono=base('monopoly',players);mono.positions[0]=5;mono.chanceDeck=[{id:'chance-cash',text:'اجمع 50',type:'collect',amount:50}];const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(result.cardText,'اجمع 50');assert.equal(mono.cash[0],1550);assert.equal(mono.chanceDeck.length,0);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=5;mono.chanceDeck=[{id:'chance-property',text:'تقدم إلى عقار',type:'move',to:6}];const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(mono.positions[0],6);assert.equal(mono.pendingPurchase,6);assert.equal(result.landing.purchasePrice,100);assert.equal(mono.turnSeat,0);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=0;mono.communityDeck=[{id:'community-jail',text:'اذهب إلى السجن',type:'jail'}];const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(result.jailed,true);assert.equal(mono.positions[0],10);assert.equal(mono.inJail[0],true);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=34;mono.owners[5]=1;mono.chanceDeck=[{id:'chance-station',text:'أقرب محطة بإيجار مضاعف',type:'nearest',tileType:'station',multiplier:2}];const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(mono.positions[0],5);assert.equal(result.landing.rent,50);assert.equal(mono.cash[0],1650);assert.equal(mono.cash[1],1550);}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=5;mono.chanceDeck=[{id:'chance-jf',text:'بطاقة خروج من السجن',type:'jailFree'}];const restore=Math.random;try{Math.random=()=>0;action(mono,0,'u1',{type:'roll'});assert.equal(mono.private[0].jailFree,1);mono.inJail[0]=true;mono.turnSeat=0;const released=action(mono,0,'u1',{type:'useJailFree'});assert.equal(released.byCard,true);assert.equal(mono.private[0].jailFree,0);assert.equal(mono.inJail[0],false);assert.equal(mono.chanceDeck[0].id,'chance-jf');}finally{Math.random=restore;}}
{const mono=base('monopoly',players);mono.positions[0]=5;mono.houses[1]=2;mono.houses[3]=5;mono.chanceDeck=[{id:'chance-repair',text:'إصلاحات',type:'repairs',house:25,hotel:100}];const restore=Math.random;try{Math.random=()=>0;const result=action(mono,0,'u1',{type:'roll'});assert.equal(result.repairCost,150);assert.equal(mono.cash[0],1350);}finally{Math.random=restore;}}

assert.throws(()=>base('cards',players),/اختر نوع الشدة/);
const four=Array.from({length:4},(_,i)=>({seat:i,user_id:'u'+(i+1),display_name:'P'+i}));
for(const variant of ['tarneeb','trix','hand','concan','basra','pinochle']){const cs=base('cards',four,{cardVariant:variant});assert.equal(cs.variant,variant);assert.ok(cs.private[0].hand.length>0);assert.notDeepEqual(view(cs,0).private.hand,view(cs,1).private.hand);}
assert.throws(()=>base('cards',players,{cardVariant:'unknown'}),/اختر نوع الشدة/);
const concan=base('cards',players,{cardVariant:'concan'});assert.equal(concan.phase,'draw');action(concan,0,'u1',{type:'draw'});assert.equal(concan.phase,'discard');assert.equal(concan.private[0].hand.length,8);
// Concan: after drawing the eighth card, a valid seven-card meld plus one discard can actually finish the round.
{const c=base('cards',players,{cardVariant:'concan'});c.phase='discard';c.private[0].hand=[{id:'a1',suit:'H',value:3},{id:'a2',suit:'H',value:4},{id:'a3',suit:'H',value:5},{id:'b1',suit:'S',value:8},{id:'b2',suit:'D',value:8},{id:'b3',suit:'C',value:8},{id:'c1',suit:'H',value:8},{id:'discard-me',suit:'D',value:2}];const win=action(c,0,'u1',{type:'declare',groups:[['a1','a2','a3'],['b1','b2','b3','c1']],discardCardId:'discard-me'});assert.equal(win.won,true);assert.equal(c.phase,'finished');assert.equal(c.winnerSeat,0);assert.equal(c.private[0].hand.length,0);assert.equal(c.discard.at(-1).id,'discard-me');}
{const c=base('cards',players,{cardVariant:'concan'});c.phase='discard';c.private[0].hand=[{id:'a1',suit:'H',value:3},{id:'a2',suit:'H',value:4},{id:'a3',suit:'H',value:5},{id:'b1',suit:'S',value:8},{id:'b2',suit:'D',value:8},{id:'b3',suit:'C',value:8},{id:'c1',suit:'S',value:10},{id:'discard-me',suit:'D',value:2}];assert.throws(()=>action(c,0,'u1',{type:'declare',groups:[['a1','a2','a3'],['b1','b2','b3','c1']],discardCardId:'a1'}),/تقسيم سبع أوراق/);c.private[0].hand.find(x=>x.id==='c1').value=10;assert.throws(()=>action(c,0,'u1',{type:'declare',groups:[['a1','a2','a3'],['b1','b2','b3','c1']],discardCardId:'discard-me'}),/مجموعات متطابقة صحيحة/); }
const basra=base('cards',players,{cardVariant:'basra'});assert.equal(basra.tableCards.length,4);
const trick=base('cards',four,{cardVariant:'hand'});const lead=trick.private[0].hand[0];action(trick,0,'u1',{type:'play',cardId:lead.id});assert.equal(trick.trick.length,1);

const u=base('uno',players);const hand=u.private[0].hand;assert.ok(hand.length===7);assert.deepEqual(view(u,1).private.hand,u.private[1].hand);assert.notDeepEqual(view(u,1).private.hand,u.private[0].hand);assert.ok(!('correctOptionIndex' in (view({...base('millionaire',players),question:{prompt:'q',options:['a','b','c','d'],correctOptionIndex:2}},0).question)));
const ninePlayers=Array.from({length:9},(_,i)=>({seat:i,user_id:'n'+i,display_name:'N'+i}));const milleNine=base('mille',ninePlayers);assert.equal(milleNine.players.length,9);for(const p of ninePlayers)assert.equal(milleNine.private[p.seat].hand.length,6);assert.ok(milleNine.deck.length>0);
const f=base('farkle',players);const dice=[1,5,2,3,4,6];f.dice=dice;f.phase='select';const result=action(f,0,'u1',{type:'select',indices:[0,1]});assert.equal(result.points,15);assert.equal(f.turnScore,15);assert.throws(()=>{const pending=base('farkle',players);pending.phase='select';pending.turnScore=100;action(pending,0,'u1',{type:'bank'});},/تحتاج|تثبيت/);
assert.equal(scoreFarkleDice([1,2,3,4,5,6]),150);
assert.equal(scoreFarkleDice([2,2,3,3,4,4]),150);
assert.equal(scoreFarkleDice([2,2,2,2]),40);assert.equal(scoreFarkleDice([1,1,1]),75);assert.equal(scoreFarkleDice([5,5]),10);assert.equal(scoreFarkleDice([1,5]),15);
assert.equal(scoreFarkleDice([2,3,4]),0);
assert.equal(hasScoringDice([1,2,3,4,5,6]),true);
assert.equal(hasScoringDice([2,2,3,3,4,4]),true);
assert.equal(hasScoringDice([2,3,4,6,6,6]),true);
assert.equal(hasScoringDice([2,3,4,6,6,4]),false);
const d=base('domino',players);assert.equal(d.line.length,1);assert.equal(d.turnSeat,1-d.openingSeat);const active=d.turnSeat,uid=active===0?'u1':'u2';d.line=[{id:'0-0',a:0,b:0}];d.private[active].hand=[{id:'0-1',a:0,b:1}];action(d,active,uid,{type:'play',tileId:'0-1',end:'right'});assert.equal(d.line.length,2);
const dominoOpening=base('domino',players);assert.equal(dominoOpening.line.length,1);const activeOpening=dominoOpening.turnSeat,activeUid=activeOpening===0?'u1':'u2';dominoOpening.line=[{id:'0-0',a:0,b:0}];dominoOpening.private[activeOpening].hand=[{id:'0-1',a:0,b:1}];assert.throws(()=>action(dominoOpening,activeOpening,activeUid,{type:'draw'}),/لديك قطعة قابلة للعب/);assert.throws(()=>action(dominoOpening,activeOpening,activeUid,{type:'pass'}),/يجب سحب قطعة/);
const m=base('mille',players);m.private[0].hand=[{cardId:'right',id:'right',name:'حق المرور',type:'safety',value:'roll'},{cardId:'dist',id:'100',name:'مسافة 100',type:'distance',value:100}];assert.throws(()=>action(m,0,'u1',{type:'play',cardId:'right'}),/اسحب بطاقة/);assert.equal(m.carStarted[0],false);action(m,0,'u1',{type:'draw'});action(m,0,'u1',{type:'play',cardId:'right'});assert.equal(m.carStarted[0],true);assert.ok(m.safeties[0].includes('roll'));action(m,0,'u1',{type:'draw'});action(m,0,'u1',{type:'play',cardId:'dist'});assert.equal(m.miles[0],100);
const finishMille=base('mille',players,{milleTarget:1000});finishMille.carStarted[0]=true;finishMille.miles[0]=900;finishMille.drawn[0]=true;finishMille.played200[0]=1;finishMille.private[0].hand=[{cardId:'last100',id:'100',name:'مسافة 100',type:'distance',value:100}];const winMove=action(finishMille,0,'u1',{type:'play',cardId:'last100'});assert.equal(winMove.matchWon,true);assert.equal(finishMille.phase,'finished');assert.equal(finishMille.winnerSeat,0);assert.throws(()=>action(finishMille,0,'u1',{type:'draw'}),/انتهت اللعبة/);
const million=base('millionaire',players);million.question={id:'q1',prompt:'سؤال تجريبي',options:['أ','ب','ج','د'],correctOptionIndex:2};const hiddenAnswerResult=action(million,0,'u1',{type:'answer',option:2});assert.deepEqual(hiddenAnswerResult,{answered:true});action(million,1,'u2',{type:'answer',option:0});assert.equal(million.phase,'review');assert.equal(view(million,0).question.correctOptionIndex,2);
const millionHidden=base('millionaire',players);millionHidden.question={id:'q',prompt:'q',options:['a','b','c','d'],correctOptionIndex:0};action(millionHidden,0,'u1',{type:'answer',option:0});assert.deepEqual(view(millionHidden,1).answers,{});
const five=Array.from({length:5},(_,i)=>({seat:i,user_id:'u'+(i+1),display_name:'P'+i}));const scopaFive=base('scopa',five);assert.equal(scopaFive.players.length,5);assert.equal(scopaFive.tableCards.length,5);
const ships=base('battleship',players);ships.private[0].ships=[{x:0,y:0,length:5,orientation:'h'}];assert.equal(view(ships,1).private.ships.length,0);
const uno2=base('uno',players);action(uno2,0,'u1',{type:'draw'});assert.ok(uno2.drawnCardId[0]);assert.equal(view(uno2,1).private.drawnCardId,undefined);action(uno2,0,'u1',{type:'pass'});assert.equal(uno2.turnSeat,1);const penalty=base('uno',players);penalty.pendingDraw=2;const before=penalty.private[0].hand.length;action(penalty,0,'u1',{type:'draw'});assert.equal(penalty.private[0].hand.length,before+2);assert.equal(penalty.turnSeat,1);

// Scopa: any matching-value card may be captured; the engine must not force
// the first matching card merely because it appears first in the table array.
const scopaMatch=base('scopa',players);
scopaMatch.private[0].hand=[{id:'seven-play',suit:'cups',value:7}];
scopaMatch.private[1].hand=[{id:'other',suit:'clubs',value:2}];
scopaMatch.tableCards=[{id:'seven-first',suit:'coins',value:7},{id:'seven-second',suit:'swords',value:7}];
const scopaCapture=action(scopaMatch,0,'u1',{type:'play',cardId:'seven-play',captureIds:['seven-second']});
assert.equal(scopaCapture.captured,1);
assert.ok(scopaMatch.captured[0].some(c=>c.id==='seven-second'));
assert.ok(scopaMatch.tableCards.some(c=>c.id==='seven-first'));

// UNO: when the draw pile is empty, recycle the discard pile except its top card.
const unoRecycle=base('uno',players);
unoRecycle.deck=[];
unoRecycle.discard=[{id:'old-discard',color:'blue',value:'3'},{id:'top-discard',color:'green',value:'5'}];
const recycleResult=action(unoRecycle,0,'u1',{type:'draw'});
assert.equal(recycleResult.drawn,1);
assert.equal(unoRecycle.discard.length,1);
assert.equal(unoRecycle.discard[0].id,'top-discard');
assert.equal(unoRecycle.private[0].hand.length,8);

// UNO: +4 cannot be played while the player holds a card of the current color.
const unoDrawFour=base('uno',players);
unoDrawFour.discard=[{id:'red-top',color:'red',value:'6'}];
unoDrawFour.private[0].hand=[{id:'draw-four',color:'wild',value:'draw4'},{id:'red-card',color:'red',value:'2'}];
assert.throws(()=>action(unoDrawFour,0,'u1',{type:'play',cardId:'draw-four',color:'blue'}),/اللون الحالي/);
assert.equal(unoDrawFour.private[0].hand.length,2);


// Millionaire: keep the answer hidden while answering, reveal it at review.
const millionReveal=base('millionaire',players);
millionReveal.question={id:'reveal-q',prompt:'سؤال',options:['أ','ب','ج','د'],correctOptionIndex:1};
assert.equal(view(millionReveal,0).question.correctOptionIndex,undefined);
millionReveal.phase='review';
assert.equal(view(millionReveal,0).question.correctOptionIndex,1);


// UNO: declare UNO as part of the play that leaves one card; the next player
// can catch a missed declaration and draw the two-card penalty.
const unoCall=base('uno',players);
unoCall.discard=[{id:'blue-top',color:'blue',value:'4'}];
unoCall.private[0].hand=[{id:'blue-play',color:'blue',value:'7'},{id:'last-card',color:'red',value:'2'}];
action(unoCall,0,'u1',{type:'play',cardId:'blue-play',callUno:true});
assert.equal(unoCall.private[0].hand.length,1);
assert.equal(unoCall.private[0].calledUno,true);
assert.equal(unoCall.unoMissedSeat,null);
const unoCatch=base('uno',players);
unoCatch.discard=[{id:'blue-top-2',color:'blue',value:'4'}];
unoCatch.private[0].hand=[{id:'blue-play-2',color:'blue',value:'7'},{id:'last-card-2',color:'red',value:'2'}];
const beforeCatch=unoCatch.private[0].hand.length;
action(unoCatch,0,'u1',{type:'play',cardId:'blue-play-2'});
assert.equal(unoCatch.unoMissedSeat,0);
const catchResult=action(unoCatch,1,'u2',{type:'catchUno'});
assert.equal(catchResult.penalty,2);
assert.equal(unoCatch.private[0].hand.length,beforeCatch+1);
assert.equal(unoCatch.unoMissedSeat,null);


// Survival Arena: allow the active player to choose any living opponent,
// reject self/eliminated targets, and make blindness cancel the next attack.
const survivalPlayers = [
 {seat:0,user_id:'u1',display_name:'A'},
 {seat:1,user_id:'u2',display_name:'B'},
 {seat:2,user_id:'u3',display_name:'C'}
];
const survivalTarget = base('survival',survivalPlayers);
survivalTarget.phase='playing';
survivalTarget.characters={0:0,1:1,2:2};
survivalTarget.private[0].hand=[{id:'poison-test',name:'سم',cost:2,damage:1,effect:'poison'}];
survivalTarget.energy[0]=3;
const poisonResult=action(survivalTarget,0,'u1',{type:'playCard',cardId:'poison-test',targetSeat:2});
assert.equal(poisonResult.target,2);
assert.equal(survivalTarget.effects[2].poison,2);
survivalTarget.private[0].hand=[{id:'invalid-target',name:'ضربة',cost:1,damage:1,effect:'damage'}];
assert.throws(()=>action(survivalTarget,0,'u1',{type:'playCard',cardId:'invalid-target',targetSeat:0}),/اختر خصماً/);
const survivalBlind=base('survival',survivalPlayers);
survivalBlind.phase='playing';survivalBlind.characters={0:0,1:1,2:2};
survivalBlind.private[0].hand=[{id:'blind-test',name:'عمى',cost:2,damage:0,effect:'blind'}];
survivalBlind.energy[0]=3;
action(survivalBlind,0,'u1',{type:'playCard',cardId:'blind-test',targetSeat:1});
assert.equal(survivalBlind.effects[1].weak,1);
survivalBlind.turnSeat=1;
survivalBlind.private[1].hand=[{id:'attack-after-blind',name:'ضربة',cost:1,damage:5,effect:'damage'}];
survivalBlind.energy[1]=3;
const blindResult=action(survivalBlind,1,'u2',{type:'playCard',cardId:'attack-after-blind',targetSeat:2});
assert.equal(blindResult.damage,4);
assert.equal(blindResult.result,undefined);
assert.equal(survivalBlind.hp[2],20);assert.equal(survivalBlind.armor[2],1);

assert.equal(survivalBlind.effects[1].weak,undefined);
// Survival Arena parity: Weak and Blind both reduce the next attack by one;
// Break deals its printed damage through the normal armor-first pipeline.
for(const effect of ['weak','blind']){
 const st=base('survival',survivalPlayers);st.phase='playing';st.characters={0:0,1:1,2:2};st.private[0].hand=[{id:'debuff-'+effect,name:effect,cost:1,damage:0,effect}];st.energy[0]=2;action(st,0,'u1',{type:'playCard',cardId:'debuff-'+effect,targetSeat:1});st.turnSeat=1;st.private[1].hand=[{id:'weakened-hit',name:'hit',cost:1,damage:2,effect:'damage'}];st.energy[1]=2;const beforeArmor=st.armor[2];const hit=action(st,1,'u2',{type:'playCard',cardId:'weakened-hit',targetSeat:2});assert.equal(hit.damage,1);assert.equal(st.armor[2],beforeArmor-1);
}
{
 const st=base('survival',survivalPlayers);st.phase='playing';st.characters={0:0,1:1,2:2};st.armor[1]=5;st.private[0].hand=[{id:'break-card',name:'كسر الدرع',cost:1,damage:3,effect:'break'}];st.energy[0]=2;action(st,0,'u1',{type:'playCard',cardId:'break-card',targetSeat:1});assert.equal(st.armor[1],2);assert.equal(st.hp[1],20);
}
// Scopa's final partial deal must be distributed evenly to all five players.
const scopaFair=base('scopa',Array.from({length:5},(_,i)=>({seat:i,user_id:'f'+i,display_name:'F'+i})));
scopaFair.tableCards=[];
scopaFair.deck=Array.from({length:5},(_,i)=>({id:'last-'+i,suit:'coins',value:i+1}));
scopaFair.private[0].hand=[{id:'last-play',suit:'cups',value:10}];
for(let i=1;i<5;i++)scopaFair.private[i].hand=[];
action(scopaFair,0,'f0',{type:'play',cardId:'last-play',captureIds:[]});
assert.deepEqual(scopaFair.players.map(p=>scopaFair.private[p.seat].hand.length),[1,1,1,1,1]);


console.log('game engine tests passed');

// Battleship: ships must not overlap or touch, including diagonally; the
// opponent must never receive the fleet layout in their private view.
const fleetGood = [
 {x:0,y:0,length:5,orientation:'h'},
 {x:0,y:2,length:4,orientation:'h'},
 {x:0,y:4,length:3,orientation:'h'},
 {x:5,y:4,length:3,orientation:'h'},
 {x:0,y:6,length:2,orientation:'h'}
];
const fleetTouching = [
 {x:0,y:0,length:5,orientation:'h'},
 {x:0,y:1,length:4,orientation:'h'},
 {x:0,y:4,length:3,orientation:'h'},
 {x:5,y:4,length:3,orientation:'h'},
 {x:0,y:6,length:2,orientation:'h'}
];
const shipRules = base('battleship',players);
assert.throws(()=>action(shipRules,0,'u1',{type:'placeShips',ships:fleetTouching}),/مربع فارغ/);
action(shipRules,0,'u1',{type:'placeShips',ships:fleetGood});
assert.equal(shipRules.private[0].placed,true);
assert.equal(shipRules.phase,'placement');
assert.equal(view(shipRules,1).private.ships.length,0);
action(shipRules,1,'u2',{type:'placeShips',ships:fleetGood});
assert.equal(shipRules.phase,'battle');
assert.throws(()=>action(shipRules,0,'u1',{type:'placeShips',ships:fleetGood}),/انتهت/);

// Domino: reject a tile that does not match the selected open end, and do not
// let a player draw/pass while a legal move is already available.
const dominoRules = base('domino',players);
dominoRules.line=[{id:'line',a:1,b:2}];dominoRules.turnSeat=0;
dominoRules.private[0].hand=[{id:'bad-tile',a:4,b:5},{id:'good-tile',a:2,b:6}];
assert.throws(()=>action(dominoRules,0,'u1',{type:'play',tileId:'bad-tile',end:'right'}),/لا يطابق/);
assert.throws(()=>action(dominoRules,0,'u1',{type:'draw'}),/لديك قطعة قابلة/);
action(dominoRules,0,'u1',{type:'play',tileId:'good-tile',end:'right'});
assert.equal(dominoRules.line.at(-1).b,6);

// Battleship: reject duplicate shots and switch turns only after a valid shot.
const battleTurns = base('battleship',players);
action(battleTurns,0,'u1',{type:'placeShips',ships:fleetGood});
action(battleTurns,1,'u2',{type:'placeShips',ships:fleetGood});
const firstShot = action(battleTurns,0,'u1',{type:'fire',x:0,y:0});
assert.equal(firstShot.hit,true);
assert.equal(battleTurns.turnSeat,1);
action(battleTurns,1,'u2',{type:'fire',x:9,y:9});
assert.equal(battleTurns.turnSeat,0);
assert.throws(()=>action(battleTurns,0,'u1',{type:'fire',x:0,y:0}),/سابقاً/);
assert.equal(battleTurns.turnSeat,0);

// Battleship: both seats receive the public shot history, but never the
// opponent's hidden fleet. A completed ship is announced without exposing
// any unhit ship coordinates.
const battlePublic = base('battleship',players);
action(battlePublic,0,'u1',{type:'placeShips',ships:fleetGood});
action(battlePublic,1,'u2',{type:'placeShips',ships:fleetGood});
const publicHit = action(battlePublic,0,'u1',{type:'fire',x:0,y:0});
assert.equal(publicHit.hit,true);
assert.equal(view(battlePublic,0).shotHistory.length,1);
assert.equal(view(battlePublic,1).shotHistory[0].seat,0);
assert.equal(view(battlePublic,0).private.ships.length,5);
assert.equal(Object.hasOwn(view(battlePublic,0).shotHistory[0],'ships'),false);

// Battleship: sinking the final remaining ship cell ends the game and
// identifies the sunk ship length in the public event.
const battleWin = base('battleship',players);
action(battleWin,0,'u1',{type:'placeShips',ships:[{x:0,y:0,length:5,orientation:'h'},{x:0,y:2,length:4,orientation:'h'},{x:0,y:4,length:3,orientation:'h'},{x:5,y:4,length:3,orientation:'h'},{x:0,y:6,length:2,orientation:'h'}]});
action(battleWin,1,'u2',{type:'placeShips',ships:[{x:0,y:0,length:5,orientation:'h'},{x:0,y:2,length:4,orientation:'h'},{x:0,y:4,length:3,orientation:'h'},{x:5,y:4,length:3,orientation:'h'},{x:0,y:6,length:2,orientation:'h'}]});
const allEnemyCells=[[0,0],[1,0],[2,0],[3,0],[4,0],[0,2],[1,2],[2,2],[3,2],[0,4],[1,4],[2,4],[5,4],[6,4],[7,4],[0,6],[1,6]];
for(let i=0;i<allEnemyCells.length;i++){
 const [x,y]=allEnemyCells[i];
 const shot=action(battleWin,0,'u1',{type:'fire',x,y});
 if(i===4){assert.equal(shot.sunk,true);assert.equal(shot.sunkLength,5);assert.equal(battleWin.phase,'battle');}
 if(battleWin.phase!=='finished')action(battleWin,1,'u2',{type:'fire',x:i<10?9:8,y:i<10?i:i-10});
}
assert.equal(battleWin.phase,'finished');
assert.equal(battleWin.winnerSeat,0);

// Domino: a blocked round with equal lowest pip totals is a draw, not an
// arbitrary win for whichever seat happens to appear first in the array.
const dominoDraw = base('domino',players);
dominoDraw.boneyard=[];
dominoDraw.line=[{id:'blocked-line',a:1,b:2}];dominoDraw.turnSeat=0;
dominoDraw.private[0].hand=[{id:'p0-a',a:5,b:6}];
dominoDraw.private[1].hand=[{id:'p1-a',a:4,b:7}];
action(dominoDraw,0,'u1',{type:'pass'});
action(dominoDraw,1,'u2',{type:'pass'});
assert.equal(dominoDraw.phase,'roundReview');
assert.deepEqual(dominoDraw.winnerSeats,[0,1]);
assert.equal(dominoDraw.winnerSeat,null);
assert.equal(dominoDraw.draw,true);

// Scopa and Basra: after all players finish a hand and the next packet is
// dealt, the turn advances to the player after the last move (not the same
// player who just emptied their hand).
const scopaDealTurn = base('scopa',players);
scopaDealTurn.tableCards=[{id:'scopa-table',suit:'cups',value:5}];
scopaDealTurn.private[0].hand=[{id:'scopa-capture',suit:'coins',value:5}];
scopaDealTurn.private[1].hand=[{id:'scopa-lay',suit:'swords',value:2}];
scopaDealTurn.deck=Array.from({length:6},(_,i)=>({id:'scopa-deal-'+i,suit:'clubs',value:i+1}));
action(scopaDealTurn,0,'u1',{type:'play',cardId:'scopa-capture',captureIds:['scopa-table']});
action(scopaDealTurn,1,'u2',{type:'play',cardId:'scopa-lay'});
assert.equal(scopaDealTurn.private[0].hand.length,3);
assert.equal(scopaDealTurn.private[1].hand.length,3);
assert.equal(scopaDealTurn.turnSeat,0);

const basraDealTurn = base('cards',players,{cardVariant:'basra'});
basraDealTurn.tableCards=[{id:'basra-table',suit:'S',value:9}];
basraDealTurn.private[0].hand=[{id:'basra-lay-a',suit:'H',value:2}];
basraDealTurn.private[1].hand=[{id:'basra-lay-b',suit:'D',value:3}];
basraDealTurn.deck=Array.from({length:8},(_,i)=>({id:'basra-deal-'+i,suit:'C',value:(i%13)+1}));
action(basraDealTurn,0,'u1',{type:'play',cardId:'basra-lay-a'});
action(basraDealTurn,1,'u2',{type:'play',cardId:'basra-lay-b'});
assert.equal(basraDealTurn.private[0].hand.length,4);
assert.equal(basraDealTurn.private[1].hand.length,4);
assert.equal(basraDealTurn.turnSeat,0);

// Basra: a jack sweeps the whole table without requiring clients to list each
// table card, while ordinary captures leave unrelated cards in place.
const basraJack = base('cards', players, {cardVariant:'basra'});
basraJack.private[0].hand = [{id:'jack-sweep',suit:'S',value:11}];
basraJack.private[1].hand = [{id:'opponent-card',suit:'H',value:4}];
basraJack.tableCards = [
 {id:'jack-target-a',suit:'D',value:2},
 {id:'jack-target-b',suit:'C',value:5},
 {id:'jack-target-c',suit:'H',value:9}
];
const jackResult = action(basraJack,0,'u1',{type:'play',cardId:'jack-sweep'});
assert.equal(jackResult.swept,true);
assert.equal(jackResult.captured,3);
assert.equal(basraJack.tableCards.length,0);
assert.equal(basraJack.captured[0].length,4);
assert.equal(basraJack.scores[0],10);

const basraPartial = base('cards', players, {cardVariant:'basra'});
basraPartial.private[0].hand = [{id:'basra-five',suit:'S',value:5}];
basraPartial.private[1].hand = [{id:'basra-other',suit:'H',value:4}];
basraPartial.tableCards = [
 {id:'basra-target-five',suit:'D',value:5},
 {id:'basra-unrelated',suit:'C',value:8}
];
const partialResult = action(basraPartial,0,'u1',{type:'play',cardId:'basra-five',captureIds:['basra-target-five']});
assert.equal(partialResult.captured,1);
assert.equal(basraPartial.tableCards.length,1);
assert.equal(basraPartial.tableCards[0].id,'basra-unrelated');
assert.equal(basraPartial.scores[0],0);

// Basra: at the end of the final deal, leftover table cards go to the last
// player who captured.
const basraLastCapture = base('cards', players, {cardVariant:'basra'});
basraLastCapture.deck=[];
basraLastCapture.private[0].hand=[{id:'last-capture-card',suit:'S',value:6}];
basraLastCapture.private[1].hand=[{id:'last-lay-card',suit:'H',value:3}];
basraLastCapture.tableCards=[{id:'last-target',suit:'D',value:6}];
action(basraLastCapture,0,'u1',{type:'play',cardId:'last-capture-card',captureIds:['last-target']});
action(basraLastCapture,1,'u2',{type:'play',cardId:'last-lay-card'});
assert.equal(basraLastCapture.phase,'finished');
assert.equal(basraLastCapture.tableCards.length,0);
assert.ok(basraLastCapture.captured[0].some(c=>c.id==='last-lay-card'));
assert.equal(basraLastCapture.winnerSeat,0);


const basraDraw = base('cards', players, {cardVariant:'basra'});
basraDraw.deck=[];
basraDraw.private[0].hand=[{id:'draw-lay-a',suit:'S',value:2}];
basraDraw.private[1].hand=[{id:'draw-lay-b',suit:'H',value:3}];
basraDraw.tableCards=[{id:'draw-table',suit:'D',value:9}];
action(basraDraw,0,'u1',{type:'play',cardId:'draw-lay-a'});
action(basraDraw,1,'u2',{type:'play',cardId:'draw-lay-b'});
assert.equal(basraDraw.phase,'finished');
assert.equal(basraDraw.winnerSeat,null);
assert.deepEqual(basraDraw.winnerSeats,[0,1]);
assert.equal(basraDraw.draw,true);


// Tarneeb: ace ranks above king, trump outranks the lead suit, and the trick
// is credited to the winning partnership (seats 1 and 3 / team index 1).
const tarneebTrick = base('cards', [
 {seat:0,user_id:'u1',display_name:'A'},
 {seat:1,user_id:'u2',display_name:'B'},
 {seat:2,user_id:'u3',display_name:'C'},
 {seat:3,user_id:'u4',display_name:'D'}
], {cardVariant:'tarneeb'});
tarneebTrick.phase='playing';
tarneebTrick.trumpSuit='S';
tarneebTrick.turnSeat=0;
tarneebTrick.private[0].hand=[{id:'lead-king',suit:'C',value:13}];
tarneebTrick.private[1].hand=[{id:'follow-ace',suit:'C',value:1}];
tarneebTrick.private[2].hand=[{id:'trump-two',suit:'S',value:2}];
tarneebTrick.private[3].hand=[{id:'trump-ace',suit:'S',value:1}];
action(tarneebTrick,0,'u1',{type:'play',cardId:'lead-king'});
action(tarneebTrick,1,'u2',{type:'play',cardId:'follow-ace'});
action(tarneebTrick,2,'u3',{type:'play',cardId:'trump-two'});
action(tarneebTrick,3,'u4',{type:'play',cardId:'trump-ace'});
assert.equal(tarneebTrick.trickWinner,3);
assert.equal(tarneebTrick.roundTeamTricks[1],1);
assert.equal(tarneebTrick.roundTeamTricks[0],0);

// Tarneeb auction: the highest bidder wins after three consecutive passes.
const tarneebAuction = base('cards', four, {cardVariant:'tarneeb'});
action(tarneebAuction,0,'u1',{type:'bid',bid:7,trump:'S'});
action(tarneebAuction,1,'u2',{type:'bid',bid:9,trump:'H'});
action(tarneebAuction,2,'u3',{type:'pass'});
action(tarneebAuction,3,'u4',{type:'pass'});
const auctionEnd = action(tarneebAuction,0,'u1',{type:'pass'});
assert.equal(auctionEnd.auctionComplete,true);
assert.deepEqual(tarneebAuction.contract,{seat:1,bid:9,team:1});
assert.equal(tarneebAuction.trumpSuit,'H');
assert.equal(tarneebAuction.turnSeat,1);

// Tarneeb: if all four players pass without a bid, redeal and rotate
// the opening bidder instead of leaving the auction stuck.
const tarneebAllPass=base('cards',four,{cardVariant:'tarneeb'});
for(const [seat,user] of [[0,'u1'],[1,'u2'],[2,'u3']]){
 const pass=action(tarneebAllPass,seat,user,{type:'pass'});
 assert.equal(pass.redealt,undefined);
}
const redeal=action(tarneebAllPass,3,'u4',{type:'pass'});
assert.equal(redeal.redealt,true);
assert.equal(tarneebAllPass.phase,'bidding');
assert.equal(tarneebAllPass.turnSeat,1);
assert.equal(tarneebAllPass.auctionStartSeat,1);
assert.equal(tarneebAllPass.highestBid,null);
assert.equal(tarneebAllPass.consecutivePasses,0);
for(const p of four)assert.equal(tarneebAllPass.private[p.seat].hand.length,13);

// Tarneeb: contract scoring is based on the declaring team's tricks, not
// raw individual trick totals. A failed contract subtracts the bid value.
const tarneebContract = base('cards', four, {cardVariant:'tarneeb'});
const openingBid = action(tarneebContract,0,'u1',{type:'bid',bid:8,trump:'S'});
assert.equal(openingBid.auctionContinues,true);
assert.equal(tarneebContract.phase,'bidding');
assert.equal(tarneebContract.turnSeat,1);
assert.throws(()=>action(tarneebContract,1,'u2',{type:'bid',bid:8,trump:'H'}),/أعلى من أعلى مزايدة/);
action(tarneebContract,1,'u2',{type:'pass'});
action(tarneebContract,2,'u3',{type:'pass'});
const closedAuction=action(tarneebContract,3,'u4',{type:'pass'});
assert.equal(closedAuction.auctionComplete,true);
assert.equal(tarneebContract.phase,'playing');
assert.equal(tarneebContract.turnSeat,0);
assert.deepEqual(tarneebContract.contract,{seat:0,bid:8,team:0});
tarneebContract.roundTeamTricks={0:6,1:6};
tarneebContract.private[0].hand=[];
tarneebContract.private[1].hand=[];
tarneebContract.private[2].hand=[];
tarneebContract.private[3].hand=[{id:'t3-last',suit:'S',value:2}];
tarneebContract.trick=[
 {seat:0,card:{id:'t0-open',suit:'H',value:2}},
 {seat:1,card:{id:'t1-open',suit:'H',value:3}},
 {seat:2,card:{id:'t2-open',suit:'H',value:4}}
];
tarneebContract.turnSeat=3;
action(tarneebContract,3,'u4',{type:'play',cardId:'t3-last'});
assert.equal(tarneebContract.phase,'roundReview');
assert.deepEqual(tarneebContract.lastContractResult,{team:0,bid:8,tricks:6,success:false,delta:-8});
assert.equal(tarneebContract.teamScores[0],-8);
assert.equal(tarneebContract.teamScores[1],0);

// Trix: the kingdom owner chooses one of the five contracts before play.
const trixKingdom=base('cards',four,{cardVariant:'trix'});
assert.equal(trixKingdom.phase,'contractSelect');
assert.equal(trixKingdom.kingdomSeat,0);
assert.throws(()=>action(trixKingdom,1,'u2',{type:'chooseContract',contract:'queens'}),/ليس دورك/);
assert.throws(()=>action(trixKingdom,0,'u1',{type:'chooseContract',contract:'invalid'}),/عقداً صحيحاً/);
action(trixKingdom,0,'u1',{type:'chooseContract',contract:'queens'});
assert.equal(trixKingdom.phase,'playing');
assert.equal(trixKingdom.trixContract,'queens');
// Trix: penalty contracts score the cards captured by each trick winner.
const trixQueens=base('cards',four,{cardVariant:'trix'});
action(trixQueens,0,'u1',{type:'chooseContract',contract:'queens'});
const qcards=[
 {id:'q0',suit:'S',value:2},
 {id:'q1',suit:'S',value:3},
 {id:'q2',suit:'S',value:4},
 {id:'q3',suit:'S',value:12}
];
for(let seat=0;seat<4;seat++)trixQueens.private[seat].hand=[qcards[seat]];
for(let seat=0;seat<4;seat++)action(trixQueens,seat,'u'+(seat+1),{type:'play',cardId:qcards[seat].id});
assert.equal(trixQueens.phase,'roundReview');
assert.equal(trixQueens.scores[3],-25);
assert.equal(trixQueens.lastTrixResult.contract,'queens');
// Trix: the Trix contract opens suits with sevens and then extends a sequence.
const trixSequence=base('cards',four,{cardVariant:'trix'});
action(trixSequence,0,'u1',{type:'chooseContract',contract:'trix'});
const sequenceCards=[
 {id:'s0',suit:'S',value:7},
 {id:'s1',suit:'S',value:8},
 {id:'s2',suit:'S',value:9},
 {id:'s3',suit:'S',value:10}
];
for(let seat=0;seat<4;seat++)trixSequence.private[seat].hand=[sequenceCards[seat]];
for(let seat=0;seat<4;seat++)action(trixSequence,seat,'u'+(seat+1),{type:'play',cardId:sequenceCards[seat].id});
assert.equal(trixSequence.phase,'roundReview');
assert.deepEqual(trixSequence.scores,{0:200,1:150,2:100,3:50});
assert.equal(trixSequence.trixBoard.S.length,4);

// Trix: king, diamonds and collections contracts apply their penalties to
// the player who wins the trick containing the scoring cards.
for (const [contract,cards,expected,winner] of [
  ['king',[{id:'k0',suit:'S',value:2},{id:'k1',suit:'S',value:3},{id:'k2',suit:'S',value:4},{id:'k3',suit:'H',value:13}],-75,2],
  ['diamonds',[{id:'d0',suit:'D',value:2},{id:'d1',suit:'D',value:3},{id:'d2',suit:'D',value:4},{id:'d3',suit:'D',value:5}],-40,3],
  ['collections',[{id:'c0',suit:'S',value:2},{id:'c1',suit:'S',value:3},{id:'c2',suit:'S',value:4},{id:'c3',suit:'S',value:5}],-15,3]
]) {
  const game=base('cards',four,{cardVariant:'trix'});
  action(game,0,'u1',{type:'chooseContract',contract});
  for(let seat=0;seat<4;seat++)game.private[seat].hand=[cards[seat]];
  for(let seat=0;seat<4;seat++)action(game,seat,'u'+(seat+1),{type:'play',cardId:cards[seat].id});
  assert.equal(game.phase,'roundReview');
  assert.equal(game.scores[winner],expected);
}
// Trix: each kingdom owner must play all five contracts before the
// kingdom rotates to the next player; a contract cannot be repeated.
const trixRotate=base('cards',four,{cardVariant:'trix'});
const kingdomContracts=['king','queens','diamonds','collections','trix'];
for(let i=0;i<kingdomContracts.length;i++){
 action(trixRotate,0,'u1',{type:'chooseContract',contract:kingdomContracts[i]});
 trixRotate.phase='contractSelect';
 assert.throws(()=>action(trixRotate,0,'u1',{type:'chooseContract',contract:kingdomContracts[i]}),/لعبته سابقاً/);
 trixRotate.phase='roundReview';
 const advanced=action(trixRotate,0,'u1',{type:'nextRound'});
 if(i<4){assert.equal(advanced.kingdomSeat,0);assert.equal(trixRotate.turnSeat,0);}
}
assert.equal(trixRotate.trixKingdoms[0].length,5);
assert.equal(trixRotate.kingdomSeat,1);
assert.equal(trixRotate.turnSeat,1);
assert.equal(trixRotate.phase,'contractSelect');
// A full four-player kingdom cycle ends only after every player has used
// each of the five contracts exactly once.
const trixFullKingdom=base('cards',four,{cardVariant:'trix'});
for(const p of four)trixFullKingdom.trixKingdoms[p.seat]=[...kingdomContracts];
trixFullKingdom.kingdomSeat=3;
trixFullKingdom.phase='roundReview';
const kingdomEnd=action(trixFullKingdom,0,'u1',{type:'nextRound'});
assert.equal(kingdomEnd.finished,true);
assert.equal(trixFullKingdom.phase,'finished');
assert.equal(trixFullKingdom.trixKingdomComplete,true);

// Trix: after each contract, the kingdom owner (not an arbitrary seat)
// controls the transition to the next contract. This applies to both
// penalty tricks and the sequential Trix contract.
const trixOwnerTurn=base('cards',four,{cardVariant:'trix'});
trixOwnerTurn.kingdomSeat=2;
trixOwnerTurn.turnSeat=2;
action(trixOwnerTurn,2,'u3',{type:'chooseContract',contract:'queens'});
const ownerCards=[
 {id:'ot0',suit:'S',value:2},
 {id:'ot1',suit:'S',value:3},
 {id:'ot2',suit:'S',value:4},
 {id:'ot3',suit:'S',value:12}
];
for(let seat=0;seat<4;seat++)trixOwnerTurn.private[seat].hand=[ownerCards[seat]];
trixOwnerTurn.turnSeat=0;
for(let seat=0;seat<4;seat++)action(trixOwnerTurn,seat,'u'+(seat+1),{type:'play',cardId:ownerCards[seat].id});
assert.equal(trixOwnerTurn.phase,'roundReview');
assert.equal(trixOwnerTurn.turnSeat,2);
assert.throws(()=>action(trixOwnerTurn,0,'u1',{type:'nextRound'}),/ليس دورك/);
const ownerAdvance=action(trixOwnerTurn,2,'u3',{type:'nextRound'});
assert.equal(ownerAdvance.kingdomSeat,2);
assert.equal(trixOwnerTurn.phase,'contractSelect');

const trixSequenceOwner=base('cards',four,{cardVariant:'trix'});
trixSequenceOwner.kingdomSeat=1;
trixSequenceOwner.turnSeat=1;
action(trixSequenceOwner,1,'u2',{type:'chooseContract',contract:'trix'});
const ownerSequenceCards=[
 {id:'os0',suit:'S',value:7},
 {id:'os1',suit:'S',value:8},
 {id:'os2',suit:'S',value:9},
 {id:'os3',suit:'S',value:10}
];
for(let seat=0;seat<4;seat++)trixSequenceOwner.private[seat].hand=[ownerSequenceCards[seat]];
trixSequenceOwner.turnSeat=0;
for(let seat=0;seat<4;seat++)action(trixSequenceOwner,seat,'u'+(seat+1),{type:'play',cardId:ownerSequenceCards[seat].id});
assert.equal(trixSequenceOwner.phase,'roundReview');
assert.equal(trixSequenceOwner.turnSeat,1);
assert.equal(action(trixSequenceOwner,1,'u2',{type:'nextRound'}).kingdomSeat,1);

// Full Trix match: run all five distinct contracts for each of four owners.
// The match must rotate 0 -> 1 -> 2 -> 3 and finish after exactly 20 contracts.
const trixTwenty=base('cards',four,{cardVariant:'trix'});
let contractsCount=0;
for(let owner=0;owner<4;owner++){
 for(const contract of kingdomContracts){
  assert.equal(trixTwenty.phase,'contractSelect');
  assert.equal(trixTwenty.kingdomSeat,owner);
  trixTwenty.turnSeat=owner;
  action(trixTwenty,owner,'u'+(owner+1),{type:'chooseContract',contract});
  contractsCount++;
  trixTwenty.phase='roundReview';
  trixTwenty.turnSeat=owner;
  const transition=action(trixTwenty,owner,'u'+(owner+1),{type:'nextRound'});
  if(owner<3&&contract==='trix')assert.equal(transition.kingdomSeat,owner+1);
 }
}
assert.equal(contractsCount,20);
assert.equal(trixTwenty.phase,'finished');
assert.equal(trixTwenty.trixKingdomComplete,true);
assert.equal(trixTwenty.trixKingdoms[0].length,5);
assert.equal(trixTwenty.trixKingdoms[1].length,5);
assert.equal(trixTwenty.trixKingdoms[2].length,5);
assert.equal(trixTwenty.trixKingdoms[3].length,5);
assert.deepEqual(trixTwenty.winnerSeats,[0,1,2,3]);



// Security regression checks: the server engine must reject off-turn and
// impersonated actions, and must never expose another player's private hand
// or hidden Battleship fleet through a player-specific view.
for (const key of ['uno','domino','scopa','mille','billiards']) {
 const guarded=base(key,players);if(key==='domino')guarded.turnSeat=0;
 const actionType=key==='mille'?'draw':key==='billiards'?'shoot':key==='domino'?'play':key==='scopa'?'play':'draw';
 const payload=key==='billiards'?{type:actionType,angle:20,power:0.5}:key==='domino'?{type:actionType,tileId:guarded.private[1].hand[0].id,end:'right'}:key==='scopa'?{type:actionType,cardId:guarded.private[1].hand[0].id,captureIds:[]}:key==='mille'?{type:actionType}:{type:actionType};
 assert.throws(()=>action(guarded,1,'u2',payload),/ليس دورك/);
 assert.throws(()=>action(guarded,0,'forged-user',payload),/لست لاعباً/);
}
const hiddenFleet=base('battleship',players);
hiddenFleet.private[0].ships=[{x:0,y:0,length:5,orientation:'h'}];
hiddenFleet.private[1].ships=[{x:0,y:2,length:4,orientation:'h'}];
assert.deepEqual(view(hiddenFleet,0).private.ships,hiddenFleet.private[0].ships);
assert.ok(!JSON.stringify(view(hiddenFleet,0)).includes('"y":2,"length":4'));
assert.deepEqual(view(hiddenFleet,1).private.ships,hiddenFleet.private[1].ships);
assert.ok(!JSON.stringify(view(hiddenFleet,1)).includes('"y":0,"length":5'));
const turnGuardBilliards=base('billiards',players);
assert.throws(()=>action(turnGuardBilliards,1,'u2',{type:'shoot',angle:45,power:0.5}),/ليس دورك/);
assert.equal(turnGuardBilliards.shots.length,0);

// Billiards: server initializes a complete 8-ball rack, simulates a shot,
// persists ball positions and enforces the minimum/maximum power bounds.
const poolGame=base('billiards',players);
assert.equal(poolGame.balls.length,16);
assert.equal(poolGame.balls.filter(b=>!b.pocketed).length,16);
assert.throws(()=>action(poolGame,0,'u1',{type:'shoot',angle:0,power:0}),/بيانات الضربة/);
assert.throws(()=>action(poolGame,0,'u1',{type:'shoot',angle:0,power:1.1}),/بيانات الضربة/);
const poolShot=action(poolGame,0,'u1',{type:'shoot',angle:0,power:0.65});
assert.ok(poolShot.shot.shotId);
assert.equal(poolGame.balls.length,16);
assert.ok(poolGame.balls.every(b=>Number.isFinite(b.x)&&Number.isFinite(b.y)));
assert.ok(poolGame.shots.length===1);
assert.ok(poolGame.turnSeat===0||poolGame.turnSeat===1);
assert.equal(view(poolGame,0).balls.length,16);

// Survival Arena server engine: players choose unique private characters,
// the server owns card decks/energy/effects, and only the active player acts.
const surv=base('survival',players);
assert.equal(surv.phase,'characterSelect');
assert.throws(()=>action(surv,0,'u1',{type:'playCard',cardId:'forged'}),/اختر شخصيتك/);
assert.equal(action(surv,1,'u2',{type:'chooseCharacter',character:3}).chosen,true);
assert.equal(action(surv,0,'u1',{type:'chooseCharacter',character:0}).allChosen,true);
assert.equal(surv.phase,'playing');
assert.equal(surv.private[0].hand.length,3);
assert.equal(surv.private[1].hand.length,3);
assert.equal(surv.hp[0],20);assert.equal(surv.armor[1],5);
assert.ok(!JSON.stringify(view(surv,0)).includes(surv.private[1].hand[0].id));
assert.deepEqual(view(surv,0).private.hand,surv.private[0].hand);
assert.ok(!('deck' in view(surv,0).private));
assert.ok(!JSON.stringify(view(surv,0)).includes(surv.private[1].deck[0].id));
assert.throws(()=>action(surv,1,'u2',{type:'endTurn'}),/ليس دورك/);
// Force a known attack card into the active player's hand to test authoritative damage.
surv.energy[0]=10;surv.energyMax[0]=10;surv.private[0].hand=[{id:'server-card-1',name:'ضربة ثقيلة',cost:3,damage:5,effect:'damage'}];
const attack=action(surv,0,'u1',{type:'playCard',cardId:'server-card-1'});
assert.equal(attack.target,1);assert.equal(attack.damage,5);assert.equal(surv.armor[1],0);assert.equal(surv.hp[1],20);
// A two-turn poison is applied by the server at the victim's turn start.
surv.private[0].hand=[{id:'server-card-2',name:'سم',cost:2,damage:1,effect:'poison'}];
action(surv,0,'u1',{type:'playCard',cardId:'server-card-2'});
action(surv,0,'u1',{type:'endTurn'});
assert.equal(surv.turnSeat,1);assert.equal(surv.hp[1],19);assert.equal(surv.effects[1].poison,1);
assert.throws(()=>action(surv,0,'u1',{type:'endTurn'}),/ليس دورك/);
assert.throws(()=>action(surv,1,'u2',{type:'playCard',cardId:'not-in-hand'}),/ليست في يدك/);
// A defeated player is eliminated and the surviving player wins.
surv.hp[0]=1;surv.armor[0]=0;surv.effects[0]={burn:1};
const finishSurv=action(surv,1,'u2',{type:'endTurn'});
assert.equal(surv.phase,'finished');assert.equal(surv.winnerSeat,1);
assert.equal(finishSurv.finished,true);
// Survival: enforce the documented 2-10 player range and verify armor-break
// and vulnerability effects are resolved by the authoritative server.
const tenSurvivalPlayers=Array.from({length:10},(_,i)=>({seat:i,user_id:'surv'+i,display_name:'Survivor '+i}));
const survTen=base('survival',tenSurvivalPlayers);
assert.equal(survTen.players.length,10);
assert.throws(()=>base('survival',[players[0]]),/من لاعبين إلى عشرة/);
for(const p of tenSurvivalPlayers)action(survTen,p.seat,p.user_id,{type:'chooseCharacter',character:p.seat%9});
assert.equal(survTen.phase,'playing');
survTen.energy[0]=10;survTen.energyMax[0]=10;survTen.armor[1]=5;survTen.private[0].hand=[{id:'break-armor',name:'كسر الدرع',cost:2,damage:3,effect:'break'}];
action(survTen,0,'surv0',{type:'playCard',cardId:'break-armor'});
assert.equal(survTen.armor[1],2);assert.equal(survTen.hp[1],20);
survTen.energy[0]=10;survTen.private[0].hand=[{id:'weak-card',name:'إضعاف',cost:1,damage:0,effect:'weak'}];
action(survTen,0,'surv0',{type:'playCard',cardId:'weak-card'});
assert.equal(survTen.effects[1].weak,1);
survTen.turnSeat=1;survTen.energy[1]=10;survTen.private[1].hand=[{id:'follow-hit',name:'ضربة',cost:1,damage:2,effect:'damage'}];
action(survTen,1,'surv1',{type:'playCard',cardId:'follow-hit',targetSeat:2});
assert.equal(survTen.armor[2],4);assert.equal(survTen.hp[2],20);assert.equal(survTen.effects[1].weak,undefined);

// Snakes & Ladders: server rolls the die, resolves ladders/snakes, rejects
// client-supplied results, enforces turns, and requires an exact finish.
const sl=base('snakes_ladders',players);
const slLegacyAlias=base('snakes',players);
assert.equal(slLegacyAlias.gameKey,'snakes_ladders');
assert.equal(slLegacyAlias.target,100);
const aliasRoll=Math.random;try{Math.random=()=>0;const aliasResult=action(slLegacyAlias,0,'u1',{type:'roll'});assert.equal(aliasResult.roll,1);assert.equal(slLegacyAlias.positions[0],1);}finally{Math.random=aliasRoll;}
assert.equal(sl.positions[0],0);
assert.equal(sl.target,100);
assert.throws(()=>action(sl,0,'u1',{type:'move',roll:6,to:99}),/حركة الثعابين والسلالم/);
const monopolyRandomRestore=Math.random;
try{
 Math.random=()=>0; // server die = 1
 const firstSl=action(sl,0,'u1',{type:'roll'});
 assert.equal(firstSl.roll,1);assert.equal(sl.positions[0],1);assert.equal(sl.turnSeat,1);
 assert.throws(()=>action(sl,0,'u1',{type:'roll'}),/ليس دورك/);
 sl.positions[1]=6;Math.random=()=>1/6; // die = 2, ladder 8 -> 31
 const ladderMove=action(sl,1,'u2',{type:'roll'});
 assert.equal(ladderMove.event,'ladder');assert.equal(sl.positions[1],31);
 sl.turnSeat=0;sl.positions[0]=98;Math.random=()=>0;
 const snakeMove=action(sl,0,'u1',{type:'roll'});
 assert.equal(snakeMove.to,80);assert.equal(snakeMove.event,'snake');assert.equal(sl.phase,'playing');
 sl.turnSeat=0;sl.positions[0]=94;Math.random=()=>5/6;
 const winMove=action(sl,0,'u1',{type:'roll'});
 assert.equal(winMove.to,100);assert.equal(sl.phase,'finished');assert.equal(sl.winnerSeat,0);
} finally {Math.random=monopolyRandomRestore;}
const slView=view(base('snakes_ladders',players),0);
assert.ok(!slView.private.hand);


// Mille Bornes parity: use the platform's 113-card catalogue, enforce the
// speed cap and 200-mile limit, support coup-fourré and persistent match points.
{
 const m=base('mille',players);assert.equal(m.deck.length+m.players.reduce((n,p)=>n+m.private[p.seat].hand.length,0),113);
 m.carStarted[0]=true;m.speedLimit[0]=true;m.drawn[0]=true;m.private[0].hand=[{cardId:'fast75',id:'75',name:'75',type:'distance',value:75}];
 assert.throws(()=>action(m,0,'u1',{type:'play',cardId:'fast75'}),/50 ميلاً/);
 m.speedLimit[0]=false;m.played200[0]=2;m.private[0].hand=[{cardId:'third200',id:'200',name:'200',type:'distance',value:200}];
 assert.throws(()=>action(m,0,'u1',{type:'play',cardId:'third200'}),/شاحناً توربينياً/);
}
{
 const m=base('mille',players);m.carStarted[1]=true;m.private[0].hand=[{cardId:'attack',id:'accident',name:'حادث',type:'hazard',value:'accident'}];m.drawn[0]=true;
 action(m,0,'u1',{type:'play',cardId:'attack'});assert.equal(m.pendingAttack.target,1);assert.ok(m.problems[1].includes('accident'));assert.equal(m.turnSeat,1);
 m.private[1].hand=[{cardId:'ace',id:'ace',name:'سائق ماهر',type:'safety',value:'accident'}];
 const counter=action(m,1,'u2',{type:'play',cardId:'ace'});assert.equal(counter.coupFourre,true);assert.equal(counter.points,400);assert.equal(m.pendingAttack,null);assert.ok(m.safeties[1].includes('accident'));assert.equal(m.problems[1].includes('accident'),false);assert.equal(m.turnSeat,1);
}
{
 const four=Array.from({length:4},(_,i)=>({seat:i,user_id:'m'+i,display_name:'M'+i}));
 const m=base('mille',four,{milleTeams:true,milleTeamCount:2,milleTarget:5000});assert.equal(m.teamOf[0],0);assert.equal(m.teamOf[2],0);assert.equal(m.teamOf[1],1);
 m.carStarted[0]=true;m.miles[0]=900;m.drawn[0]=true;m.played200[0]=1;m.private[0].hand=[{cardId:'finish100',id:'100',name:'100',type:'distance',value:100}];
 const round=action(m,0,'m0',{type:'play',cardId:'finish100'});assert.equal(round.phase,'roundReview');assert.equal(m.teamMatchPoints[0],1000);
 action(m,3,'m3',{type:'nextRound'});assert.equal(m.round,2);assert.equal(m.phase,'playing');assert.equal(m.teamMatchPoints[0],1000);assert.equal(m.matchPoints[2],1000);
 assert.throws(()=>base('mille',Array.from({length:5},(_,i)=>({seat:i,user_id:'x'+i,display_name:'X'})),{milleTeams:true,milleTeamCount:2}),/تشكيلة فرق ألف ميل/);
}

// Right-of-way removes a stop and speed limit but cannot make a car move
// while another unresolved problem remains.
{
 const m=base('mille',players);m.problems[0]=['roll','accident'];m.speedLimit[0]=true;m.carStarted[0]=false;m.drawn[0]=true;m.private[0].hand=[{cardId:'right-way',id:'right',name:'حق المرور',type:'safety',value:'roll'}];
 action(m,0,'u1',{type:'play',cardId:'right-way'});assert.equal(m.speedLimit[0],false);assert.deepEqual(m.problems[0],['accident']);assert.equal(m.carStarted[0],false);
}

// Mille optional direction/skip cards use a dedicated turn direction, separate
// from each driver's forward/reverse mileage gear.
{
 const three=[{seat:0,user_id:'a',display_name:'A'},{seat:1,user_id:'b',display_name:'B'},{seat:2,user_id:'c',display_name:'C'}];
 const m=base('mille',three,{milleReverse:true,milleSkip:true});assert.equal(m.deck.length+18,115);
 m.drawn[0]=true;m.private[0].hand=[{cardId:'reverse',id:'reverse',name:'عكس الاتجاه',type:'reverse',value:0}];
 action(m,0,'a',{type:'play',cardId:'reverse'});assert.equal(m.turnDirection,-1);assert.equal(m.turnSeat,2);
 m.drawn[2]=true;m.private[2].hand=[{cardId:'skip',id:'skipTurn',name:'تخطي',type:'skip',value:0}];
 action(m,2,'c',{type:'play',cardId:'skip'});assert.equal(m.turnSeat,0);
 const simple=base('mille',players,{milleExtras:false});assert.equal(simple.deck.length+12,105);
}

// Mille's normal green-light remedy removes a stop but does not remove a
// separate speed-limit hazard; only the dedicated remedy or right-of-way does.
{
 const m=base('mille',players);m.speedLimit[0]=true;m.carStarted[0]=false;m.problems[0]=['roll'];m.drawn[0]=true;m.private[0].hand=[{cardId:'green',id:'roll',name:'انطلق',type:'remedy',value:'roll'}];
 action(m,0,'u1',{type:'play',cardId:'green'});assert.equal(m.carStarted[0],true);assert.equal(m.speedLimit[0],true);assert.deepEqual(m.problems[0],[]);
 m.turnSeat=0;m.drawn[0]=true;m.private[0].hand=[{cardId:'75limited',id:'75',name:'75',type:'distance',value:75}];assert.throws(()=>action(m,0,'u1',{type:'play',cardId:'75limited'}),/50 ميلاً/);
}

// Domino Double-Six: start with the highest double (or highest pip tile),
// score rounds to 150 by default, and continue the match instead of ending
// after the first hand.
{
 const d=base('domino',players);assert.equal(d.line.length,1);assert.ok(d.openingSeat===0||d.openingSeat===1);
 assert.equal(d.private[d.openingSeat].hand.length,6);assert.equal(d.boneyard.length,14);assert.equal(d.target,150);
 d.line=[{id:'0-0',a:0,b:0}];d.boneyard=[];d.private[0].hand=[{id:'0-1',a:0,b:1}];d.private[1].hand=[{id:'2-3',a:2,b:3}];d.turnSeat=0;
 const wonRound=action(d,0,'u1',{type:'play',tileId:'0-1',end:'right'});
 assert.equal(wonRound.roundFinished,true);assert.equal(d.phase,'roundReview');assert.equal(d.scores[0],5);assert.equal(d.round,1);
 const next=action(d,1,'u2',{type:'nextRound'});assert.equal(next.started,true);assert.equal(d.phase,'playing');assert.equal(d.round,2);assert.equal(d.line.length,1);assert.equal(d.scores[0],5);
}
{
 const d=base('domino',players);d.line=[{id:'0-0',a:0,b:0}];d.boneyard=[];d.private[0].hand=[{id:'2-2',a:2,b:2}];d.private[1].hand=[{id:'3-3',a:3,b:3}];d.turnSeat=0;
 action(d,0,'u1',{type:'pass'});const blocked=action(d,1,'u2',{type:'pass'});
 assert.equal(blocked.phase,'roundReview');assert.equal(d.roundResult.reason,'blocked');assert.equal(d.roundWinnerSeat,0);assert.equal(d.scores[0],6);
}

// Domino match winner is decided by cumulative round score, not by the first hand.
{
 const d=base('domino',players,{dominoTarget:50});d.line=[{id:'0-0',a:0,b:0}];d.private[0].hand=[{id:'0-1',a:0,b:1}];d.private[1].hand=[{id:'6-4a',a:6,b:4},{id:'6-4b',a:6,b:4},{id:'6-4c',a:6,b:4},{id:'6-4d',a:6,b:4},{id:'6-4e',a:6,b:4}];d.turnSeat=0;
 const result=action(d,0,'u1',{type:'play',tileId:'0-1',end:'right'});assert.equal(result.phase,'finished');assert.equal(d.winnerSeat,0);assert.equal(d.scores[0],50);
}

// Release regressions: Farkle must complete a final round after the target is reached.
{
 const f=base('farkle',players,{farkleTarget:100,farkleFirst:0,farkleLater:0});
 f.phase='continue';f.turnScore=100;f.remainingDice=5;
 const first=action(f,0,'u1',{type:'bank'});
 assert.equal(first.finalRound,true);assert.equal(f.phase,'roll');assert.equal(f.finalRoundSeat,0);assert.deepEqual(f.finalRoundRemaining,[1]);assert.equal(f.turnSeat,1);
 f.phase='continue';f.turnScore=100;f.turnSeat=1;
 const last=action(f,1,'u2',{type:'bank'});
 assert.equal(last.finished,true);assert.equal(f.phase,'finished');assert.deepEqual(f.winnerSeats,[0,1]);assert.equal(f.draw,true);
}
{
 const f=base('farkle',players,{farkleTarget:100,farkleFirst:0,farkleLater:0});
 f.scores[0]=120;f.finalRoundSeat=0;f.finalRoundRemaining=[1];f.turnSeat=1;f.phase='roll';f.turnScore=40;
 const restore=Math.random;try{const rolls=[.2,.4,.6,.9,.2,.4];let i=0;Math.random=()=>rolls[i++];const bust=action(f,1,'u2',{type:'roll'});assert.equal(bust.farkle,true);assert.equal(f.phase,'finished');assert.equal(f.winnerSeat,0);assert.equal(f.scores[1],0);}finally{Math.random=restore;}
}
// Survival energy theft is carried to the target's next refill instead of
// disappearing when their turn starts and refills their energy bar.
{
 const s=base('survival',players);for(const p of players)action(s,p.seat,p.user_id,{type:'chooseCharacter',character:p.seat});
 s.energy[0]=3;s.energyMax[0]=3;s.private[0].hand=[{id:'steal-energy',name:'سرقة طاقة',cost:1,damage:0,effect:'steal'}];
 action(s,0,'u1',{type:'playCard',cardId:'steal-energy',targetSeat:1});
 assert.equal(s.energyPenalty[1],1);assert.equal(s.energy[0],3);
 action(s,0,'u1',{type:'endTurn'});
 assert.equal(s.turnSeat,1);assert.equal(s.energy[1],0);assert.equal(s.energyPenalty[1],0);
}
// Scopa must not permit a discard when a valid sum-capture exists.
{
 const s=base('scopa',players);s.private[0].hand=[{id:'five-card',suit:'cups',value:5}];
 s.tableCards=[{id:'two-card',suit:'coins',value:2},{id:'three-card',suit:'swords',value:3}];
 assert.throws(()=>action(s,0,'u1',{type:'play',cardId:'five-card',captureIds:[]}),/يمكنك التقاط مجموعة/);
 const result=action(s,0,'u1',{type:'play',cardId:'five-card',captureIds:['two-card','three-card']});
 assert.equal(result.captured,2);assert.equal(s.tableCards.length,0);
}

console.log('security regression tests passed');
