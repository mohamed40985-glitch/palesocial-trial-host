'use strict';
// Server-side robots for authoritative multiplayer tables. A robot owns a real
// engine seat (userId = "bot:<seat>") and is driven only through engine.action(),
// so every move is validated exactly like a human move and broadcast to the room.
const engine=require('./game-engine');
const {scoreFarkleDice}=engine;

const COLORS=['red','blue','green','yellow'];
const clone=s=>JSON.parse(JSON.stringify(s));
const seatsOf=s=>(s.players||[]).map(p=>Number(p.seat)).sort((a,b)=>a-b);
function ludoTurnSeats(s){
  const seats=[];
  for(const color of COLORS){
    const player=(s.players||[]).find(p=>s.colors?.[p.seat]===color);
    if(player)seats.push(Number(player.seat));
  }
  return seats.length?seats:seatsOf(s);
}
function nextSeat(s,seat){
  const seats=s.gameKey==='ludo'?ludoTurnSeats(s):seatsOf(s);
  if(!seats.length)return seat;
  const i=Math.max(0,seats.indexOf(Number(seat)));
  return seats[(i+1+seats.length)%seats.length]||seat;
}
const handOf=(s,seat)=>s.private?.[seat]?.hand||[];
// TableEx entry squares. Ordinary red/green leave from 1 and blue/yellow from
// 27; free mode spreads the homes over displayed 1/14/27/40.
const BOT_LUDO_STARTS={red:0,green:0,blue:26,yellow:26};
const BOT_LUDO_FREE_STARTS={red:0,blue:13,green:26,yellow:39};
const BOT_LUDO_FACING={red:'blue',blue:'red',green:'yellow',yellow:'green'};
const BOT_LUDO_TEAMS={red:0,blue:1,green:1,yellow:0};
const BOT_LUDO_SAFE=[0,8,13,21,26,34,39,47];
const botLudoFree=s=>s?.settings?.ludoMode==='free'||s?.settings?.ludoModeFree===true;
function botLudoStart(s,seat){
  const color=s.colors?.[seat];
  if(botLudoFree(s))return BOT_LUDO_FREE_STARTS[color]??(seatsOf(s).indexOf(Number(seat))>=0?[0,13,26,39][seatsOf(s).indexOf(Number(seat))]:0);
  return BOT_LUDO_STARTS[color]??0;
}
function botLudoGlobal(s,seat,pos){return (botLudoStart(s,seat)+pos)%52;}
function botLudoMates(s,seat){
  if(botLudoFree(s)||!s.settings?.ludoTeams)return [Number(seat)];
  const key=BOT_LUDO_TEAMS[s.colors?.[seat]];
  return (s.players||[]).filter(p=>BOT_LUDO_TEAMS[s.colors?.[p.seat]]===key).map(p=>Number(p.seat));
}
function botLudoCaptures(s,seat,pos,roll){
  const next=pos<0?0:pos+roll;
  if(next>=52)return false;
  const cell=botLudoGlobal(s,seat,next);
  const safe=botLudoFree(s)?BOT_LUDO_SAFE.includes(cell):(Array.isArray(s.safeCells)?s.safeCells.includes(cell):BOT_LUDO_SAFE.includes(cell));
  if(safe)return false;
  const mates=botLudoMates(s,seat).map(Number),mine=s.colors?.[seat];
  return s.players.some(p=>Number(p.seat)!==Number(seat)&&!mates.includes(Number(p.seat))
    &&(botLudoFree(s)||BOT_LUDO_FACING[mine]===s.colors?.[p.seat])
    &&(s.pieces?.[p.seat]||[]).some(other=>other>=0&&other<52&&botLudoGlobal(s,p.seat,other)===cell));
}

function subsetForSum(cards,target){
  const n=Math.min(cards.length,12);
  for(let mask=1;mask<(1<<n);mask++){
    const ids=[],values=[];
    for(let i=0;i<n;i++)if(mask&(1<<i)){ids.push(cards[i].id);values.push(Number(cards[i].value)||0);}
    if(values.reduce((a,b)=>a+b,0)===target)return ids;
  }
  return null;
}

function farkleIndices(dice){
  const list=Array.isArray(dice)?dice:[];
  const ones=list.map((v,i)=>({v:Number(v),i})).filter(x=>x.v===1||x.v===5).map(x=>x.i);
  if(ones.length)return ones;
  for(const v of [2,3,4,6]){const same=list.map((x,i)=>({v:Number(x),i})).filter(x=>x.v===v).map(x=>x.i);if(same.length>=3)return same;}
  return [];
}

function monopolyCandidates(s,seat){
  const list=[];
  const offer=s.tradeOffer;
  if(offer&&Number(offer.to)===Number(seat))list.push({type:'rejectTrade'});
  if(s.pendingPurchase!==null&&s.pendingPurchase!==undefined){
    const price=[60,100,120,140,150,160,180,200,220,240,260,280,300,320,350,400][Number(s.pendingPurchase)]||0;
    if((s.cash?.[seat]||0)>=price)list.push({type:'buy'});
    list.push({type:'decline'});
  }
  if(s.auction){
    const bid=Number(s.auction.highBid||0)+1;
    if((s.cash?.[seat]||0)>=bid)list.push({type:'bid',amount:bid});
    list.push({type:'passAuction'});
  }
  if(s.inJail?.[seat]){
    if((s.private?.[seat]?.jailFreeCards||[]).length)list.push({type:'useJailFree'});
    if((s.cash?.[seat]||0)>=50)list.push({type:'payJail'});
  }
  if(s.phase==='review'&&(s.cash?.[seat]||0)<0){
    for(const [tile,owner] of Object.entries(s.owners||{}))if(Number(owner)===Number(seat)&&!s.mortgaged?.[tile])list.push({type:'mortgage',tile:Number(tile)});
  }
  list.push({type:'roll'});
  return list;
}

function cardCandidates(s,seat){
  const hand=handOf(s,seat),list=[];
  if(s.phase==='roundReview')return [{type:'nextRound'}];
  if(s.variant==='tarneeb'&&s.phase==='bidding')return [{type:'bid',bid:Math.min(13,Math.max(7,Number(s.highestBid?.bid||6)+1)),trump:'S'},{type:'pass'}];
  if(s.variant==='trix'&&s.phase==='contractSelect')return ['king','queens','diamonds','collections','trix'].filter(x=>!(s.trixKingdoms?.[seat]||[]).includes(x)).map(contract=>({type:'chooseContract',contract}));
  if(s.variant==='concan'&&s.phase==='draw')return [{type:'draw'},{type:'takeDiscard'}];
  if(s.variant==='concan'&&s.phase==='discard')return hand.map(c=>({type:'discard',cardId:c.id}));
  if(s.variant==='concan'&&s.phase==='declare')return [{type:'declare'}];
  if(s.variant==='basra'||s.variant==='hand'||s.variant==='pinochle'||s.variant==='tarneeb'||s.variant==='trix'){
    for(const c of hand)list.push({type:'play',cardId:c.id});
    if(s.variant==='hand'&&s.phase==='bidding')list.push({type:'pass'});
  }
  list.push({type:'pass'});
  return list;
}

function milleCandidates(s,seat){
  const hand=handOf(s,seat),list=[];
  if(s.phase==='roundReview')return [{type:'nextRound'}];
  if(s.phase!=='playing')return list;
  if(s.pendingAttack?.target===Number(seat))for(const c of hand)if(c.type==='safety')list.push({type:'play',cardId:c.cardId||c.id});
  if(!s.drawn?.[seat])list.push({type:'draw'});
  for(const c of hand)list.push({type:'play',cardId:c.cardId||c.id});
  for(const c of hand)list.push({type:'discard',cardId:c.cardId||c.id});
  return list;
}

function botCandidates(s,bot){
  const seat=Number(bot.seat),hand=handOf(s,seat);
  switch(s.gameKey){
    case 'ludo':{
      const list=[];
      if(s.ludoPhase==='awaitColor'&&Number(s.colorSeat)===seat)list.push({type:'chooseColor',color:COLORS.find(c=>!Object.values(s.colors||{}).includes(c))||'red'});
      if(s.ludoPhase==='colorSelect'||s.rolling===true||(s.ludoPhase==='playing'&&!s.rollQueue?.length))list.push({type:'roll'});
      if(s.ludoPhase==='playing'&&!s.rolling&&s.rollQueue?.length){
        const roll=Number(s.rollQueue[0]);
        const score=x=>{
          if(x.pos<0)return roll===6?200:0;
          const next=x.pos+roll;
          let value=next===58?180:0;
          if(botLudoCaptures(s,seat,x.pos,roll))value+=400;
          return value+x.pos;
        };
        const moves=(s.pieces?.[seat]||[]).map((pos,i)=>({pos,i}))
          .filter(x=>x.pos<0?roll===6:x.pos+roll<=58)
          .sort((a,b)=>score(b)-score(a));
        for(const m of moves)list.push({type:'move',piece:m.i});
        list.push({type:'pass'});
      }
      return list;
    }
    case 'billiards':{
      const cue=(s.balls||[]).find(b=>b.number===0&&!b.pocketed);
      const targets=(s.balls||[]).filter(b=>b.number>0&&b.number!==8&&!b.pocketed);
      let angle=0;
      if(cue&&targets.length){targets.sort((a,b)=>Math.hypot(a.x-cue.x,a.y-cue.y)-Math.hypot(b.x-cue.x,b.y-cue.y));angle=Math.atan2(targets[0].y-cue.y,targets[0].x-cue.x)*180/Math.PI;}
      return [{type:'shoot',angle,power:0.58},{type:'shoot',angle:(angle+15)%360,power:0.8},{type:'shoot',angle:0,power:0.45}];
    }
    case 'snakes_ladders':return [{type:'roll'}];
    case 'battleship':{
      if(s.phase==='placement'&&!s.private?.[seat]?.placed)return [{type:'placeShips',ships:[{x:0,y:0,length:5,orientation:'h'},{x:0,y:2,length:4,orientation:'h'},{x:0,y:4,length:3,orientation:'h'},{x:0,y:6,length:3,orientation:'h'},{x:0,y:8,length:2,orientation:'h'}]}];
      if(s.phase==='battle'){
        const used=new Set([...(s.private?.[seat]?.hits||[]),...(s.private?.[seat]?.misses||[])].map(c=>c.x+','+c.y));
        for(let y=0;y<10;y++)for(let x=0;x<10;x++)if(!used.has(x+','+y))return [{type:'fire',x,y}];
      }
      return [];
    }
    case 'millionaire':
      // Robots answer the open question on their own; only the table owner
      // advances to the next question, exactly as for human players.
      if(s.phase==='question'&&!s.answers?.[seat]&&!s.eliminated?.[seat])return [{type:'answer',option:Math.floor(Math.random()*4)}];
      return [];
    case 'farkle':{
      if(s.phase==='roll'||s.phase==='continue')return [{type:'roll'}];
      if(s.phase==='select'){
        const indices=farkleIndices(s.dice);
        const list=indices.length?[{type:'select',indices}]:[];
        for(let i=0;i<(s.dice||[]).length;i++)list.push({type:'select',indices:[i]});
        return list;
      }
      if(s.phase==='continue')return [];
      return [];
    }
    case 'uno':{
      const list=[];
      if(s.unoMissedSeat!==null&&s.unoMissedSeat!==undefined&&Number(s.unoMissedSeat)!==seat)list.push({type:'catchUno'});
      if(s.pendingDraw>0)return [...list,{type:'draw'}];
      if(hand.length===1)list.push({type:'callUno'});
      const drawn=s.drawnCardId?.[seat];
      const top=s.discard?.at(-1)||{};
      const topColor=top.color==='wild'?(top.chosenColor||'wild'):top.color;
      for(const c of hand){
        if(drawn&&c.id!==drawn)continue;
        if(c.color==='wild'||c.color===topColor||c.value===top.value)list.push({type:'play',cardId:c.id,color:COLORS.find(x=>x!==topColor)||'red',callUno:hand.length===2});
      }
      if(drawn)list.push({type:'pass'});
      else list.push({type:'draw'});
      return list;
    }
    case 'domino':{
      if(s.phase==='roundReview')return [{type:'nextRound'}];
      if(s.phase!=='playing')return [];
      const list=[],left=Number(s.line?.[0]?.a),right=Number(s.line?.at(-1)?.b);
      for(const t of hand){
        if(t.a===left||t.b===left)list.push({type:'play',tileId:t.id,end:'left'});
        if(t.a===right||t.b===right)list.push({type:'play',tileId:t.id,end:'right'});
      }
      list.push({type:'draw'},{type:'pass'});
      return list;
    }
    case 'scopa':{
      const list=[];
      for(const c of hand){
        const single=s.tableCards?.find(x=>Number(x.value)===Number(c.value));
        if(single){list.push({type:'play',cardId:c.id,captureIds:[single.id]});continue;}
        const subset=subsetForSum(s.tableCards||[],Number(c.value));
        list.push({type:'play',cardId:c.id,captureIds:subset||[]});
      }
      return list;
    }
    case 'survival':{
      if(s.phase==='characterSelect')return [{type:'chooseCharacter',character:0}];
      if(s.phase!=='playing')return [];
      const list=[];
      const targets=seatsOf(s).filter(x=>x!==seat&&!s.eliminated?.[x]&&(s.hp?.[x]||0)>0);
      for(const c of hand)if((s.energy?.[seat]||0)>=(c.cost||0)&&targets.length)list.push({type:'playCard',cardId:c.id,targetSeat:targets[0]});
      list.push({type:'endTurn'});
      return list;
    }
    case 'monopoly':return monopolyCandidates(s,seat);
    case 'cards':return cardCandidates(s,seat);
    case 'mille':return milleCandidates(s,seat);
    default:return [];
  }
}

function driveBots(initialState,maxSteps=18,options={}){
  let s=initialState,steps=0;const notices=[];
  const botSeats=()=>seatsOf(s).filter(seat=>(s.players||[]).some(p=>Number(p.seat)===seat&&p.isBot));
  while(steps<maxSteps&&s?.phase!=='finished'){
    // Millionaire has no turn order: every robot answers the current question.
    let seat=Number(s.turnSeat);
    if(s.gameKey==='millionaire')seat=botSeats().find(x=>s.phase==='question'&&!s.answers?.[x]&&!s.eliminated?.[x]);
    else if(s.gameKey==='survival'&&s.phase==='characterSelect')seat=botSeats().find(x=>s.characters?.[x]===undefined);
    const bot=(s.players||[]).find(p=>Number(p.seat)===seat&&p.isBot);
    if(!bot)break;
    let acted=false;
    for(const action of botCandidates(s,bot)){
      const trial=clone(s);
      try{
        const question=typeof options.questionFor==='function'?options.questionFor(action,trial):undefined;
        const result=engine.action(trial,seat,bot.userId,action,question);
        s=trial;acted=true;
        notices.push({seat,userId:bot.userId,name:bot.displayName||bot.username||'ريبوت',type:action.type,result,announcement:result?.announcement||trial.lastAnnouncement||''});
        break;
      }catch(_){}
    }
    if(!acted){
      if(s.gameKey==='millionaire')break;
      const seats=seatsOf(s);
      const following=nextSeat(s,seat);
      s.turnSeat=following===seat?(seats.find(x=>x!==seat)??seat):following;
      notices.push({seat,userId:bot.userId,name:bot.displayName||bot.username||'ريبوت',type:'pass',result:{passed:true,forced:true},announcement:(bot.displayName||bot.username||'ريبوت')+' مرّر دوره.'});
    }
    steps++;
  }
  return {state:s,steps,notices};
}

module.exports={driveBots,botCandidates};
