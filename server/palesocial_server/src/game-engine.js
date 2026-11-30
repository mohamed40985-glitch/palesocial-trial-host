'use strict';
const crypto = require('crypto');
const pick = a => a[Math.floor(Math.random()*a.length)];
const shuffle = a => { const x=[...a]; for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]];} return x; };
const MILLE_DEFS=[
 ['25','25 ميل','🛣️','distance',25,10],['50','50 ميل','🛣️','distance',50,10],['75','75 ميل','🚗','distance',75,10],['100','100 ميل','🏎️','distance',100,12],['200','200 ميل','🏁','distance',200,4],
 ['turbo','شاحن توربيني','⚡','remedy','turbo',3],['gearReverse','تعشيق الرجوع للخلف','↩️','remedy','gearReverse',2],['gearForward','تعشيق السير للأمام','➡️','remedy','gearForward',3],
 ['roll','انطلق / الضوء الأخضر','🟢','remedy','roll',6],['repair','إصلاح المحرك','🔧','remedy','accident',6],['gas','تعبئة الوقود','⛽','remedy','gas',6],['spare','تبديل الإطار','🛞','remedy','flat',6],['limitEnd','نهاية تحديد السرعة','🏁','remedy','limit',6],
 ['stop','توقف','🛑','hazard','roll',5],['accident','حادث','💥','hazard','accident',5],['gasOut','نفاد الوقود','🪫','hazard','gas',5],['flat','ثقب الإطار','🛞','hazard','flat',5],['limit','تحديد السرعة','🚧','hazard','limit',5],
 ['ace','سائق ماهر','🏆','safety','accident',1],['tank','خزان إضافي','🛢️','safety','gas',1],['proof','إطارات مانعة للثقب','🛡️','safety','flat',1],['right','حق المرور','⭐','safety','roll',1]
];
const cardDeck = (options={}) => {const defs=MILLE_DEFS.filter(x=>options.milleExtras!==false||!['turbo','gearReverse','gearForward'].includes(x[0]));const cards=defs.flatMap(([id,name,emoji,type,value,count])=>Array.from({length:count},()=>({cardId:crypto.randomUUID(),id,name,emoji,type,value})));if(options.milleSkip)cards.push({cardId:crypto.randomUUID(),id:'skipTurn',name:'تخطي دور',emoji:'⏭️',type:'skip',value:0});if(options.milleReverse)cards.push({cardId:crypto.randomUUID(),id:'reverse',name:'اتجاه معاكس',emoji:'🔄',type:'reverse',value:0});return shuffle(cards);};
const unoDeck = () => { const d=[]; for(const color of ['red','blue','green','yellow']) { for(let n=0;n<=9;n++){d.push({id:crypto.randomUUID(),color,value:String(n)});if(n)d.push({id:crypto.randomUUID(),color,value:String(n)});} for(const value of ['skip','reverse','draw2'])d.push({id:crypto.randomUUID(),color,value}); } for(let i=0;i<4;i++)d.push({id:crypto.randomUUID(),color:'wild',value:'wild'},{id:crypto.randomUUID(),color:'wild',value:'draw4'});return shuffle(d); };
const dominoDeck = () => shuffle(Array.from({length:7},(_,a)=>Array.from({length:7-a},(_,j)=>({id:`${a}-${a+j}`,a,b:a+j}))).flat());
const scopaDeck = () => shuffle(['coins','cups','swords','clubs'].flatMap(s=>Array.from({length:10},(_,i)=>({id:crypto.randomUUID(),suit:s,value:i+1}))));
const standardDeck = () => shuffle(['S','H','D','C'].flatMap(s=>Array.from({length:13},(_,i)=>({id:crypto.randomUUID(),suit:s,value:i+1}))));
const pinochleDeck = () => shuffle(['S','H','D','C'].flatMap(s=>[9,10,11,12,13,14].flatMap(value=>[0,1].map(copy=>({id:crypto.randomUUID(),suit:s,value,copy})))));
const CARD_VARIANTS = new Set(['tarneeb','trix','hand','concan','basra','pinochle']);
const cardRank = c => Number(c.value)===1?14:Number(c.value);
const PINOCHLE_TRICK_POINTS = {9:0,10:10,11:2,12:3,13:4,14:11};
function startTrick(s){s.trick=[];s.trickLeadSuit=null;s.trickNo=(s.trickNo||0)+1;}
function finishTrick(s){const lead=s.trick[0], trump=s.trumpSuit;let best=lead;for(const play of s.trick.slice(1)){const c=play.card,b=best.card;const wins=(c.suit===b.suit&&cardRank(c)>cardRank(b))||(c.suit===trump&&b.suit!==trump);if(wins)best=play;}const winner=best.seat;s.trickScores[winner]=(s.trickScores[winner]||0)+1;if(s.variant==='trix'&&s.trixCapturedCards){s.trixCapturedCards[winner].push(...s.trick.map(x=>x.card));}if(s.variant==='tarneeb'){const winnerIndex=s.players.findIndex(p=>p.seat===winner);const team=winnerIndex%2;s.roundTeamTricks[team]=(s.roundTeamTricks[team]||0)+1;}if(s.variant==='hand')s.scores[winner]=(s.scores[winner]||0)+1;if(s.variant==='pinochle'){const winnerIndex=s.players.findIndex(p=>p.seat===winner),team=winnerIndex%2;const cardPoints=s.trick.reduce((sum,x)=>sum+(PINOCHLE_TRICK_POINTS[Number(x.card.value)]||0),0);s.teamTrickPoints=s.teamTrickPoints||{0:0,1:0};s.teamTrickPoints[team]=(s.teamTrickPoints[team]||0)+cardPoints;for(const p of s.players)s.scores[p.seat]=s.teamTrickPoints[s.players.findIndex(x=>x.seat===p.seat)%2]||0;}s.trickWinner=winner;s.turnSeat=winner;startTrick(s);if(s.players.every(p=>!s.private[p.seat].hand.length)){s.phase='roundReview';s.turnSeat=s.players[0].seat;if(s.variant==='tarneeb'&&s.contract){const team=Number(s.contract.team);const tricks=s.roundTeamTricks[team]||0;const delta=tricks>=s.contract.bid?s.contract.bid:-s.contract.bid;s.teamScores[team]=(s.teamScores[team]||0)+delta;s.lastContractResult={team,bid:s.contract.bid,tricks,success:tricks>=s.contract.bid,delta};}if(s.variant==='hand')s.lastHandResult={tricks:{...s.trickScores},scores:{...s.scores}};if(s.variant==='pinochle'){const lastTeam=s.players.findIndex(p=>p.seat===winner)%2;s.teamTrickPoints[lastTeam]=(s.teamTrickPoints[lastTeam]||0)+10;for(const p of s.players)s.scores[p.seat]=s.teamTrickPoints[s.players.findIndex(x=>x.seat===p.seat)%2]||0;s.lastPinochleResult={teamPoints:{...s.teamTrickPoints},lastTrickBonus:10};}if(s.variant==='trix'){s.turnSeat=s.kingdomSeat;}if(s.variant==='trix'&&s.trixContract&&s.trixContract!=='trix'){const delta={};for(const p of s.players){const cards=s.trixCapturedCards[p.seat]||[];let points=0;if(s.trixContract==='king')points-=cards.filter(c=>c.suit==='H'&&Number(c.value)===13).length*75;else if(s.trixContract==='queens')points-=cards.filter(c=>Number(c.value)===12).length*25;else if(s.trixContract==='diamonds')points-=cards.filter(c=>c.suit==='D').length*10;else if(s.trixContract==='collections')points-=(s.trickScores[p.seat]||0)*15;delta[p.seat]=points;s.scores[p.seat]=(s.scores[p.seat]||0)+points;}s.lastTrixResult={contract:s.trixContract,delta};}}}
const fail = (message, code=400) => Object.assign(new Error(message),{status:code});


const LUDO_STARTS=[0,13,26,39];
// TableEx entry squares (zero-based): ordinary red/green 0 and blue/yellow 26;
// free mode red 0, blue 13, green 26, yellow 39 — shown as 1/14/27/40.
const LUDO_COLOR_STARTS={red:0,green:0,blue:26,yellow:26};
const LUDO_FREE_STARTS={red:0,blue:13,green:26,yellow:39};
const LUDO_FACING={red:'blue',blue:'red',green:'yellow',yellow:'green'};
const LUDO_TEAM_COLOR_KEYS={red:0,blue:1,green:1,yellow:0};
const LUDO_SAFE=new Set([0,8,13,21,26,34,39,47]);
const LUDO_COLORS=['red','blue','green','yellow'];
const LUDO_COLOR_NAMES={red:'الأحمر',blue:'الأزرق',green:'الأخضر',yellow:'الأصفر'};
const LUDO_COLOR_SHORT={red:'أحمر',blue:'أزرق',green:'أخضر',yellow:'أصفر'};
function ludoIsFree(s){return s?.settings?.ludoMode==='free'||s?.settings?.ludoModeFree===true;}
function ludoTeamsEnabled(s){return !ludoIsFree(s)&&(s?.settings?.ludoTeams===true||s?.settings?.teams===true)&&Number(s?.players?.length)===4;}
function stateTeamMates(s,seat){
  if(!ludoTeamsEnabled(s))return [Number(seat)];
  const color=s?.colors?.[seat];
  if(color&&LUDO_TEAM_COLOR_KEYS[color]!==undefined){
    const key=LUDO_TEAM_COLOR_KEYS[color];
    return (s.players||[]).filter(p=>LUDO_TEAM_COLOR_KEYS[s.colors?.[p.seat]]===key).map(p=>Number(p.seat));
  }
  const team=s?.teamOf?.[seat];
  if(team===undefined)return [Number(seat)];
  return (s.players||[]).filter(p=>Number(s.teamOf?.[p.seat])===Number(team)).map(p=>Number(p.seat));
}
function ludoWinPieces(s){return Number(s?.settings?.ludoWinPieces)||4;}
function ludoIsSafe(s,cell){if(ludoIsFree(s))return LUDO_SAFE.has(cell);const cells=s?.safeCells;return Array.isArray(cells)?cells.includes(cell):LUDO_SAFE.has(cell);}
function ludoTeamDone(s,seat){const target=ludoWinPieces(s);return stateTeamMates(s,seat).every(teamSeat=>Number(s.finished[teamSeat])>=target);}
function ludoTurnOrder(s){
  const colors=s?.colors||{},order=[];
  for(const color of ['red','blue','green','yellow']){
    const p=(s.players||[]).find(p=>colors[p.seat]===color);
    if(p)order.push(Number(p.seat));
  }
  return order.length?order:(s.players||[]).map(p=>Number(p.seat)).sort((a,b)=>a-b);
}
function ludoNextSeat(s,from){
  const seats=ludoTurnOrder(s);if(!seats.length)return from;
  const at=Math.max(0,seats.indexOf(Number(from)));
  for(let n=1;n<=seats.length;n++){const seat=seats[(at+n)%seats.length];if(!ludoTeamDone(s,seat))return seat;}
  return from;
}
function ludoStart(s,seat){
  const color=s?.colors?.[seat];
  if(ludoIsFree(s))return Number.isInteger(LUDO_FREE_STARTS[color])?LUDO_FREE_STARTS[color]:(LUDO_STARTS[seat]??0);
  return Number.isInteger(LUDO_COLOR_STARTS[color])?LUDO_COLOR_STARTS[color]:(LUDO_STARTS[seat]??0);
}
function ludoGlobal(s,seat,pos){return (ludoStart(s,seat)+pos)%52;}
function ludoColorShort(s,seat){return LUDO_COLOR_SHORT[s?.colors?.[seat]]||'لاعب';}
function ludoRollQueue(values){const list=Array.isArray(values)?values:[];return [...list.filter(v=>v===6),...list.filter(v=>v!==6)];}
function ludoKillOpen(s,seat){return !s?.settings?.forcedCapture||s?.killOpen?.[seat]===true;}
function ludoCanKillColor(s,seat,targetSeat){
  if(Number(targetSeat)===Number(seat))return false;
  if(stateTeamMates(s,seat).map(Number).includes(Number(targetSeat)))return false;
  if(ludoIsFree(s))return true;
  return LUDO_FACING[s?.colors?.[seat]]===s?.colors?.[targetSeat];
}
function ludoLegal(s,seat,roll){
  const dice=Number.isInteger(roll)?roll:s.dice;if(!Number.isInteger(dice))return [];
  return (s.pieces?.[seat]||[]).map((pos,i)=>{
    const raw=pos<0?(dice===6?0:-1):pos+dice;
    // Mandatory kill keeps the safe zone shut: a move that would stop on the
    // player's entry square is wrapped back onto that square instead.
    const wrapped=ludoKillOpen(s,seat)?-1:(pos>=0&&pos<52&&raw>=52?raw%52:-1);
    return {piece:i,from:pos,to:wrapped>=0?wrapped:raw};
  }).filter(x=>x.to>=0&&x.to<=58&&(x.from>=0||dice===6));
}
function ludoWouldCapture(s,seat,piece,roll){
  const legal=ludoLegal(s,seat,roll).find(x=>Number(x.piece)===Number(piece));
  if(!legal||legal.to<0||legal.to>=52)return false;
  const cell=ludoGlobal(s,seat,legal.to);
  if(ludoIsSafe(s,cell))return false;
  const groups=new Map();
  for(const p of s.players||[]){
    if(!ludoCanKillColor(s,seat,p.seat))continue;
    for(const other of s.pieces?.[p.seat]||[]){
      if(other>=0&&other<52&&ludoGlobal(s,p.seat,other)===cell)groups.set(Number(p.seat),(groups.get(Number(p.seat))||0)+1);
    }
  }
  return [...groups.values()].some(count=>count>0&&(!ludoIsFree(s)||count<2));
}
function ludoName(s,seat){return s.players.find(p=>Number(p.seat)===Number(seat))?.username||'لاعب';}
function ludoSquare(s,seat,next){if(next===58)return 'النهاية';if(next>=52)return 'مسار النهاية '+(next-51);return 'المربع '+(ludoGlobal(s,seat,next)+1);}
function ludoDestination(s,seat,next){if(next===58)return 'للنهاية';if(next>=52)return 'لمسار النهاية '+(next-51);return 'لمربع '+(ludoGlobal(s,seat,next)+1);}
function ludoApplyMove(s,seat,piece,roll){
 if(!Number.isInteger(piece)||piece<0||piece>3)throw fail('اختر حجراً صحيحاً');
 const chosen=ludoLegal(s,seat,roll).find(x=>Number(x.piece)===Number(piece));
 if(!chosen)throw fail('هذه الحركة غير قانونية');
 const pos=s.pieces[seat][piece],raw=pos<0?0:pos+roll,next=chosen.to,returned=next!==raw;
 let captured=[];
 if(next>=0&&next<52){
  const cell=ludoGlobal(s,seat,next);
  if(!ludoIsSafe(s,cell)){
   const groups=new Map();
   for(const p of s.players||[]){
    if(!ludoCanKillColor(s,seat,p.seat))continue;
    const list=(s.pieces[p.seat]||[]).map((other,i)=>({other,i})).filter(x=>x.other>=0&&x.other<52&&ludoGlobal(s,p.seat,x.other)===cell);
    if(ludoIsFree(s)&&list.length>=2)continue;
    for(const x of list){s.pieces[p.seat][x.i]=-1;captured.push({seat:Number(p.seat),piece:x.i});}
   }
  }
 }
 s.pieces[seat][piece]=next;if(next===58&&!returned)s.finished[seat]++;
 const safeOpened=captured.length>0&&!!s.settings?.forcedCapture&&s.killOpen?.[seat]!==true;
 if(captured.length&&s.settings?.forcedCapture)s.killOpen[seat]=true;
 const cue=captured.length?'capture':(returned?'houseReturn':(pos<0?'houseOpen':(next===58?'houseFinish':'move')));
 s.lastMove={seat,piece,from:pos,to:next,roll,captured,cue,returned};
 const won=!returned&&s.finished[seat]===ludoWinPieces(s);
 if(won){
  const mates=stateTeamMates(s,seat);
  if(mates.every(teamSeat=>Number(s.finished[teamSeat])>=ludoWinPieces(s))){s.phase='finished';s.winnerSeat=seat;s.winnerTeam=ludoTeamsEnabled(s)?LUDO_TEAM_COLOR_KEYS[s.colors?.[seat]]:null;s.winnerSeats=mates.slice();}
 }
 const color=ludoColorShort(s,seat),pieceNo=piece+1;
 const from=pos<0?'من البيت':'من '+ludoSquare(s,seat,pos);
 const verb=returned?'تم إرجاع ':'تم نقل ';
 const tail=ludoDestination(s,seat,next);
 const capturedText=captured.length?' وأعاد '+captured.map(x=>ludoColorShort(s,x.seat)+' '+(x.piece+1)).join(' و')+' إلى القاعدة.':'';
 const returnedText=returned?'؛ عاد إلى المسار لأن المنطقة الآمنة مغلقة.':'';
 const openedText=safeOpened?' المنطقة الآمنة مفتوحة الآن.':'';
 const announcement=verb+color+' '+pieceNo+' '+from+' '+tail+'.'+capturedText+returnedText+openedText;
 return {moved:true,seat,piece,roll,from:pos,to:next,captured,capture:captured.length>0,cue,returned,safeOpened,fromSquare:ludoSquare(s,seat,Math.max(0,pos)),toSquare:ludoSquare(s,seat,next),won,announcement};
}
function ludoResolveQueue(s,seat){
 const applied=[];
 while(s.phase==='playing'&&Array.isArray(s.rollQueue)&&s.rollQueue.length){
  const roll=s.rollQueue[0],legal=ludoLegal(s,seat,roll);
  if(!legal.length){s.rollQueue.shift();applied.push({skipped:roll,announcement:ludoName(s,seat)+' لا يملك حركة قانونية للرقم '+roll+'؛ تم تجاوزه.'});continue;}
  // A lone non-six result with one legal house moves automatically only after all sixes have been played; sixes stay clickable.
  if(roll===6||s.rollQueue.length!==1||legal.length!==1)break;
  applied.push(ludoApplyMove(s,seat,legal[0].piece,roll));s.rollQueue.shift();
 }
 return applied;
}
function ludoFinishQueue(s,seat,captured){
 if(s.phase==='finished')return {finished:true,winnerSeat:s.winnerSeat};
 if(s.rollQueue?.length)return {continueTurn:true};
 const extra=!!s.extraRoll;s.rolling=false;
 if(extra){s.rolling=true;s.extraRoll=false;s.turnHadSix=false;s.rolls=[];s.dice=null;return {extraTurn:true,turnSeat:seat};}
 s.turnSeat=ludoNextSeat(s,seat);s.sixStreak[seat]=0;s.turnHadSix=false;s.extraRoll=false;s.rolls=[];s.lastRoll=null;s.dice=null;
 return {turnPassed:true,turnSeat:s.turnSeat};
}
function ludoForfeit(s,seat,roll){
 s.rolls=[];s.rollQueue=[];s.rolling=false;s.sixStreak[seat]=0;s.turnHadSix=false;s.extraRoll=false;s.dice=null;s.turnSeat=ludoNextSeat(s,seat);
 return {rolled:roll,seat,rollSpeech:ludoName(s,seat)+' رمى النرد '+roll,forfeited:true,cue:'turn',turnSeat:s.turnSeat,announcement:ludoName(s,seat)+' رمى ثلاث ستات متتالية؛ أُلغي دوره بالكامل.'};
}
const SURVIVAL_CHARACTERS=['الفارس','الشيطان','الساحر','الظل','الرملي','المائي','الناري','سبايدر إكس','الرياح'];
const SURVIVAL_CARDS=[['ضربة سريعة',1,2,'damage'],['ضربة ثقيلة',3,5,'damage'],['درع',2,0,'armor'],['علاج',2,-3,'heal'],['سم',2,1,'poison'],['حرق',2,2,'burn'],['تجميد',3,0,'freeze'],['إضعاف',1,0,'weak'],['تعزيز',2,0,'boost'],['سحب إضافي',1,0,'draw'],['كسر الدرع',2,3,'break'],['ضرر حقيقي',4,3,'true'],['مراوغة',2,0,'dodge'],['انعكاس',3,0,'reflect'],['هجوم مضاد',3,0,'counter'],['مشبوك',2,0,'web'],['سرقة طاقة',2,0,'steal'],['تطهير',1,0,'cleanse'],['عمى',2,0,'blind'],['ضربة شخصية',3,3,'special']];
function survivalDeck(){return shuffle(SURVIVAL_CARDS.flatMap((t,i)=>[0,1].map(copy=>({id:crypto.randomUUID(),template:i,name:t[0],cost:t[1],damage:t[2],effect:t[3]}))));}
function survivalNextActive(s,from){const seats=s.players.map(p=>p.seat).sort((a,b)=>a-b);let idx=seats.indexOf(from);for(let k=1;k<=seats.length;k++){const candidate=seats[(idx+k)%seats.length];if(!s.eliminated[candidate]&&s.hp[candidate]>0)return candidate;}return null;}
function survivalFinishIfNeeded(s){const alive=s.players.filter(p=>!s.eliminated[p.seat]&&s.hp[p.seat]>0);if(alive.length<=1){s.phase='finished';s.winnerSeat=alive[0]?.seat??null;s.draw=alive.length===0;return true;}return false;}
function survivalBeginTurn(s,seat){s.turnSeat=seat;if((s.turnCount[seat]||0)>0)s.energyMax[seat]=Math.min(10,(s.energyMax[seat]||1)+1);s.turnCount[seat]=(s.turnCount[seat]||0)+1;const capacity=s.energyMax[seat]||1;const penalty=Math.min(capacity,Math.max(0,Number(s.energyPenalty?.[seat])||0));s.energy[seat]=capacity-penalty;if(s.energyPenalty)s.energyPenalty[seat]=0;const ef=s.effects[seat]||(s.effects[seat]={});if(ef.poison){s.hp[seat]-=1;ef.poison--;}if(ef.burn){s.hp[seat]-=1;ef.burn--;}if(s.hp[seat]<=0){s.eliminated[seat]=true;if(survivalFinishIfNeeded(s))return {finished:true,winnerSeat:s.winnerSeat};const next=survivalNextActive(s,seat);return survivalBeginTurn(s,next);}let skipped=false;if(ef.freeze){delete ef.freeze;skipped=true;}if(ef.web){delete ef.web;skipped=true;}if(s.private[seat].deck?.length&&s.private[seat].hand.length<8)s.private[seat].hand.push(s.private[seat].deck.pop());if(skipped){s.lastEvent={type:'turnSkipped',seat,reason:'freeze_or_web'};if(survivalFinishIfNeeded(s))return {finished:true,winnerSeat:s.winnerSeat};const next=survivalNextActive(s,seat);return survivalBeginTurn(s,next);}return {turnSeat:seat,skipped:false};}

const MONOPOLY_TILES=[
 ['البداية','start',0],['Mediterranean Avenue','prop',60,'brown',2],['صندوق المجتمع','community',0],['Baltic Avenue','prop',60,'brown',4],['ضريبة الدخل','tax',200],['Reading Railroad','station',200,'station',25],['Oriental Avenue','prop',100,'lightblue',6],['فرصة','chance',0],['Vermont Avenue','prop',100,'lightblue',6],['Connecticut Avenue','prop',120,'lightblue',8],['السجن / زيارة','jail',0],['St. Charles Place','prop',140,'pink',10],['Electric Company','utility',150,'utility',4],['States Avenue','prop',140,'pink',10],['Virginia Avenue','prop',160,'pink',12],['Pennsylvania Railroad','station',200,'station',25],['St. James Place','prop',180,'orange',14],['صندوق المجتمع','community',0],['Tennessee Avenue','prop',180,'orange',14],['New York Avenue','prop',200,'orange',16],['موقف مجاني','free',0],['Kentucky Avenue','prop',220,'red',18],['فرصة','chance',0],['Indiana Avenue','prop',220,'red',18],['Illinois Avenue','prop',240,'red',20],['B. & O. Railroad','station',200,'station',25],['Atlantic Avenue','prop',260,'yellow',22],['Ventnor Avenue','prop',260,'yellow',22],['Water Works','utility',150,'utility',4],['Marvin Gardens','prop',280,'yellow',24],['اذهب إلى السجن','gotojail',0],['Pacific Avenue','prop',300,'green',26],['North Carolina Avenue','prop',300,'green',26],['صندوق المجتمع','community',0],['Pennsylvania Avenue','prop',320,'green',28],['Short Line Railroad','station',200,'station',25],['فرصة','chance',0],['Park Place','prop',350,'darkblue',35],['ضريبة الرفاهية','tax',100],['Boardwalk','prop',400,'darkblue',50]
];
const MONOPOLY_RENTS={1:[2,10,30,90,160,250],3:[4,20,60,180,320,450],6:[6,30,90,270,400,550],8:[6,30,90,270,400,550],9:[8,40,100,300,450,600],11:[10,50,150,450,625,750],13:[10,50,150,450,625,750],14:[12,60,180,500,700,900],16:[14,70,200,550,750,950],18:[14,70,200,550,750,950],19:[16,80,220,600,800,1000],21:[18,90,250,700,875,1050],23:[18,90,250,700,875,1050],24:[20,100,300,750,925,1100],26:[22,110,330,800,975,1150],27:[22,110,330,800,975,1150],29:[24,120,360,850,1025,1200],31:[26,130,390,900,1100,1275],32:[26,130,390,900,1100,1275],34:[28,150,450,1000,1200,1400],37:[35,175,500,1100,1300,1500],39:[50,200,600,1400,1700,2000]};
const MONOPOLY_BUILD_COST={brown:50,lightblue:50,pink:100,orange:100,red:150,yellow:150,green:200,darkblue:200};
function monopolyGroup(index){const t=MONOPOLY_TILES[index];return t&&t[1]==='prop'?MONOPOLY_TILES.map((x,i)=>x[1]==='prop'&&x[3]===t[3]?i:-1).filter(i=>i>=0):[];}
function monopolyRent(s,index,roll){const t=MONOPOLY_TILES[index],owner=s.owners[index];if(owner===undefined||s.mortgaged[index])return 0;if(t[1]==='station'){const n=MONOPOLY_TILES.filter((x,i)=>x[1]==='station'&&s.owners[i]===owner).length;return 25*Math.pow(2,Math.max(0,n-1));}if(t[1]==='utility'){const n=MONOPOLY_TILES.filter((x,i)=>x[1]==='utility'&&s.owners[i]===owner).length;return roll*(n===2?10:4);}const group=monopolyGroup(index),houses=Number(s.houses?.[index]||0);if(houses>0)return MONOPOLY_RENTS[index][houses];return (MONOPOLY_RENTS[index][0]||t[4]||0)*(group.every(i=>s.owners[i]===owner)?2:1);}
function monopolyBuildingCounts(s){const values=Object.values(s.houses||{});return {houses:values.reduce((n,v)=>n+(v>0&&v<5?v:0),0),hotels:values.filter(v=>v===5).length};}
function monopolyCardDeck(kind){
 const chance=[
  {text:'تقدم إلى البداية واجمع 200',type:'move',to:0,collectGo:true},
  {text:'تقدم إلى إلينوي أفينيو',type:'move',to:24},{text:'تقدم إلى سانت تشارلز بليس',type:'move',to:11},
  {text:'تقدم إلى أقرب محطة؛ ادفع ضعف الإيجار إذا كانت مملوكة',type:'nearest',tileType:'station',multiplier:2},
  {text:'تقدم إلى أقرب محطة؛ ادفع ضعف الإيجار إذا كانت مملوكة',type:'nearest',tileType:'station',multiplier:2},
  {text:'تقدم إلى أقرب مرفق؛ احسب الإيجار بعشرة أضعاف رمية النرد',type:'nearest',tileType:'utility',multiplier:10},
  {text:'ارجع ثلاث خانات',type:'back',steps:3},{text:'اذهب إلى السجن ولا تمر بالبداية',type:'jail'},
  {text:'تقدم إلى ريدينغ ريلرود',type:'move',to:5},{text:'تقدم إلى بوردووك',type:'move',to:39},
  {text:'تغريمك 15',type:'pay',amount:15},{text:'اربح 50 من البنك',type:'collect',amount:50},
  {text:'توزيعات أرباح: اجمع 50',type:'collect',amount:50},{text:'تأمين المباني: ادفع 25 لكل منزل و100 لكل فندق',type:'repairs',house:25,hotel:100},
  {text:'بطاقة خروج من السجن',type:'jailFree'},{text:'خطأ مصرفي لصالحك: اجمع 150',type:'collect',amount:150}
 ];
 const community=[
  {text:'تقدم إلى البداية واجمع 200',type:'move',to:0,collectGo:true},{text:'خطأ مصرفي: اجمع 200',type:'collect',amount:200},
  {text:'رسوم الطبيب: ادفع 50',type:'pay',amount:50},{text:'بيع أسهم: اجمع 50',type:'collect',amount:50},
  {text:'اذهب إلى السجن ولا تمر بالبداية',type:'jail'},{text:'إجازة: اجمع 100',type:'collect',amount:100},
  {text:'ضريبة دخل: ادفع 100',type:'pay',amount:100},{text:'عيد ميلادك: اجمع 10 من كل لاعب',type:'collectEach',amount:10},
  {text:'تأمين الحياة: اجمع 100',type:'collect',amount:100},{text:'رسوم المستشفى: ادفع 100',type:'pay',amount:100},
  {text:'رسوم المدرسة: ادفع 50',type:'pay',amount:50},{text:'استشارة: ادفع 25',type:'pay',amount:25},
  {text:'إصلاحات الشوارع: ادفع 40 لكل منزل و115 لكل فندق',type:'repairs',house:40,hotel:115},
  {text:'مسابقة جمال: اجمع 10',type:'collect',amount:10},{text:'ميراث: اجمع 100',type:'collect',amount:100},
  {text:'بطاقة خروج من السجن',type:'jailFree'}
 ];
 return shuffle((kind==='chance'?chance:community).map((card,index)=>({...card,id:kind+'-'+index})));
}
function monopolyResolveLanding(s,seat,tile,roll,depth=0){
 if(depth>5)return {tile};
 const t=MONOPOLY_TILES[tile],event={tile,name:t[0],type:t[1]};
 if(['prop','station','utility'].includes(t[1])){
  if(s.owners[tile]===undefined){s.pendingPurchase=tile;event.purchasePrice=t[2];}
  else if(s.owners[tile]!==seat){const rent=monopolyRent(s,tile,roll);s.cash[seat]-=rent;s.cash[s.owners[tile]]+=rent;event.rent=rent;event.owner=s.owners[tile];if(s.cash[seat]<0)s.debtCreditor=s.owners[tile];}
 }else if(t[1]==='tax'){s.cash[seat]-=t[2];event.tax=t[2];if(s.cash[seat]<0)s.debtCreditor=null;}
 else if(t[1]==='gotojail'){s.positions[seat]=10;s.inJail[seat]=true;event.jailed=true;}
 else if(t[1]==='chance'||t[1]==='community')return monopolyDrawCard(s,seat,t[1],roll,depth+1);
 return event;
}
function monopolyDrawCard(s,seat,kind,roll,depth=0){
 const key=kind==='chance'?'chanceDeck':'communityDeck';if(!s[key]?.length)s[key]=monopolyCardDeck(kind);
 const card=s[key].pop(),from=s.positions[seat],event={type:'card',deck:kind,cardText:card.text,cardId:card.id};
 if(card.type==='collect')s.cash[seat]+=card.amount;
 else if(card.type==='pay'){s.cash[seat]-=card.amount;if(s.cash[seat]<0)s.debtCreditor=null;event.payment=card.amount;}
 else if(card.type==='collectEach'){let total=0;for(const p of s.players)if(p.seat!==seat&&!s.bankrupt?.[p.seat]){s.cash[p.seat]-=card.amount;s.cash[seat]+=card.amount;total+=card.amount;}event.collected=total;}
 else if(card.type==='repairs'){const counts=monopolyBuildingCounts(s),cost=counts.houses*card.house+counts.hotels*card.hotel;s.cash[seat]-=cost;event.repairCost=cost;if(s.cash[seat]<0)s.debtCreditor=null;}
 else if(card.type==='jail'){s.positions[seat]=10;s.inJail[seat]=true;s.jailTurns[seat]=0;event.jailed=true;}
 else if(card.type==='jailFree'){s.private[seat].jailFreeCards=s.private[seat].jailFreeCards||[];s.private[seat].jailFreeCards.push({...card,deck:kind});s.private[seat].jailFree=s.private[seat].jailFreeCards.length;event.jailFree=true;}
 else if(card.type==='move'||card.type==='back'||card.type==='nearest'){
  let to=card.type==='move'?card.to:card.type==='back'?(from-card.steps+40)%40:from;
  if(card.type==='nearest'){for(let step=1;step<=40;step++){const candidate=(from+step)%40;if(MONOPOLY_TILES[candidate][1]===card.tileType){to=candidate;break;}}}
  if(card.type!=='back'&&to<from)s.cash[seat]+=200;
  s.positions[seat]=to;event.movedTo=to;
  const landing=monopolyResolveLanding(s,seat,to,roll,depth+1);
  if(card.multiplier===2&&landing?.rent){const extra=landing.rent;s.cash[seat]-=extra;s.cash[landing.owner]+=extra;landing.rent+=extra;}
  if(card.multiplier===10&&landing?.rent){const desired=roll*10,diff=desired-landing.rent;s.cash[seat]-=diff;s.cash[landing.owner]+=diff;landing.rent=desired;}
  event.landing=landing;
 }
 if(s.cash[seat]<0){s.phase='review';event.bankruptPending=true;}
 s.lastEvent=event;return event;
}

function base(gameKey, players, options={}){
 // Keep compatibility with tables created under the earlier short key.
 if(gameKey==='snakes')gameKey='snakes_ladders';
 const seats=players.map(p=>({seat:Number(p.seat),userId:p.user_id||(p.is_bot?'bot:'+p.seat:null),username:p.display_name||p.username||'لاعب',isBot:!!p.is_bot,displayName:p.display_name||p.username||'لاعب'}));
 if(seats.length<1) throw fail('لا يوجد لاعبون في الطاولة');
 const state={engine:'ps-mp-1',gameKey,phase:'playing',turnSeat:seats[0].seat,round:1,players:seats,createdAt:new Date().toISOString(),settings:options||{},private:{}};
 const deal=(deck,n)=>seats.forEach(p=>{state.private[p.seat]={hand:deck.splice(0,n)};});
 if(gameKey==='ludo'){
  if(seats.length<2||seats.length>4)throw fail('لودو تدعم من لاعبين إلى أربعة');
  // TableEx: three players are forced into Free mode; Free mode always has safe
  // squares and never has teams. Ordinary teams are red+yellow vs blue+green.
  const free=seats.length===3||options.ludoMode==='free'||options.ludoModeFree===true;
  const teams=!free&&seats.length===4&&(options.ludoTeams===true||options.teams===true);
  state.settings={...state.settings,ludoMode:free?'free':'normal',ludoSafe:free||options.ludoSafe!==false,ludoFast:!!options.ludoFast,ludoWinPieces:options.ludoFast?2:4,forcedCapture:!!options.forcedCapture,ludoTeams:teams};
  state.safeCells=free||options.ludoSafe!==false?[...LUDO_SAFE]:[];
  if(teams){state.teamCount=2;state.teamOf={};}
  state.phase='playing';state.turnSeat=seats[0].seat;state.pieces=Object.fromEntries(seats.map(p=>[p.seat,[-1,-1,-1,-1]]));state.finished=Object.fromEntries(seats.map(p=>[p.seat,0]));state.dice=null;state.sixStreak=Object.fromEntries(seats.map(p=>[p.seat,0]));state.lastMove=null;state.killOpen=Object.fromEntries(seats.map(p=>[p.seat,!state.settings.forcedCapture]));state.ludoPhase='colorSelect';state.colorSeat=null;state.colors={};state.pregameRoll=null;state.rolls=[];state.rollQueue=[];state.rolling=false;state.turnHadSix=false;state.extraRoll=false;state.lastAnnouncement=null;
 }
 else if(gameKey==='mille'){if(seats.length<2||seats.length>10)throw fail('ألف ميل تدعم من لاعبين إلى عشرة');const teams=milleTeamSetup(seats,options);state.teams=teams.enabled;state.teamCount=teams.count;state.teamOf=teams.teamOf;state.teamMatchPoints=teams.teamMatchPoints;state.matchPoints=Object.fromEntries(seats.map(p=>[p.seat,0]));state.matchTarget=Math.max(1000,Math.min(50000,Number(options.milleTarget)||5000));state.round=1;state.settings={...state.settings,reshuffle:options.reshuffle!==false,milleStationary:!!options.milleStationary};milleBeginRound(state,false);state.started=true;}
 else if(gameKey==='farkle'){if(seats.length<2||seats.length>6)throw fail('فاركل تدعم من لاعبين إلى ستة لاعبين');state.scores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.turnScore=0;state.dice=[];state.phase='roll';state.target=Number(options.farkleTarget)||1000;state.minimumFirst=Number.isFinite(Number(options.farkleFirst))?Number(options.farkleFirst):50;state.minimumLater=Number.isFinite(Number(options.farkleLater))?Number(options.farkleLater):30;state.finalRoundSeat=null;state.finalRoundRemaining=[];state.winnerSeats=[];}
 else if(gameKey==='scopa'){if(seats.length<2||seats.length>6)throw fail('سكوبا تدعم من لاعبين إلى ستة لاعبين');const d=scopaDeck();state.tableCards=d.splice(0,seats.length===5?5:4);deal(d,3);state.deck=d;state.scores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.captured=Object.fromEntries(seats.map(p=>[p.seat,[]]));state.scopas=Object.fromEntries(seats.map(p=>[p.seat,0]));state.lastCaptureSeat=null;state.target=Number(options.scopaTarget)||15;}
 else if(gameKey==='uno'){if(seats.length<2||seats.length>10)throw fail('أونو تحتاج من لاعبين إلى عشرة');const d=unoDeck();deal(d,7);state.deck=d;state.discard=[d.pop()];if(state.discard[0].color==='wild')state.discard[0].chosenColor=pick(['red','blue','green','yellow']);state.direction=1;state.pendingDraw=0;state.drawnCardId={};state.unoMissedSeat=null;}
 else if(gameKey==='domino'){if(seats.length<2||seats.length>4)throw fail('الدومينو تدعم من لاعبين إلى أربعة');state.scores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.target=Math.max(50,Math.min(1000,Number(options.dominoTarget)||150));state.round=1;state.winnerSeat=null;state.roundWinnerSeat=null;state.roundResult=null;dominoBeginRound(state,false);}
 else if(gameKey==='cards'){const variant=String(options.cardVariant||'').toLowerCase();if(!CARD_VARIANTS.has(variant))throw fail('اختر نوع الشدة: طرنيب أو تركس أو هاند أو كونكان أو بسرة أو بيناكل');state.variant=variant;state.scores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.target=Math.max(1,Number(options.cardTarget)||({hand:11,tarneeb:11,pinochle:100}[variant]||11));if(['tarneeb','trix','hand','pinochle'].includes(variant)){if(seats.length!==4)throw fail(variant+' تحتاج أربعة لاعبين');const d=variant==='pinochle'?pinochleDeck():standardDeck();deal(d,variant==='pinochle'?12:13);state.deck=[];state.trumpSuit=null;state.trickScores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.teamScores={0:0,1:0};state.teamTrickPoints={0:0,1:0};state.roundTeamTricks={0:0,1:0};state.contract=null;state.highestBid=null;state.consecutivePasses=0;state.auctionStartSeat=seats[0].seat;state.phase=variant==='tarneeb'?'bidding':variant==='trix'?'contractSelect':'playing';state.kingdomSeat=seats[0].seat;state.trixContract=null;state.trixCapturedCards=Object.fromEntries(seats.map(p=>[p.seat,[]]));state.trixOrder=[];state.trixBoard={S:[],H:[],D:[],C:[]};state.trixKingdoms=Object.fromEntries(seats.map(p=>[p.seat,[]]));state.trixKingdomComplete=false;startTrick(state);}else if(variant==='concan'){if(seats.length<2||seats.length>4)throw fail('كونكان تدعم من لاعبين إلى أربعة');const d=standardDeck();deal(d,7);state.deck=d;state.discard=[d.pop()];state.phase='draw';}else{if(seats.length<2||seats.length>4)throw fail('بسرة تدعم من لاعبين إلى أربعة');const d=standardDeck();state.tableCards=d.splice(0,4);deal(d,4);state.deck=d;state.captured=Object.fromEntries(seats.map(p=>[p.seat,[]]));state.lastCaptureSeat=null;state.phase='playing';}}
 else if(gameKey==='survival'){if(seats.length<2||seats.length>10)throw fail('ساحة البقاء تدعم من لاعبين إلى عشرة');state.phase='characterSelect';state.characters={};state.hp=Object.fromEntries(seats.map(p=>[p.seat,20]));state.armor=Object.fromEntries(seats.map(p=>[p.seat,5]));state.energy=Object.fromEntries(seats.map(p=>[p.seat,1]));state.energyMax=Object.fromEntries(seats.map(p=>[p.seat,1]));state.energyPenalty=Object.fromEntries(seats.map(p=>[p.seat,0]));state.turnCount=Object.fromEntries(seats.map(p=>[p.seat,0]));state.effects=Object.fromEntries(seats.map(p=>[p.seat,{}]));state.eliminated=Object.fromEntries(seats.map(p=>[p.seat,false]));state.lastEvent=null;state.private=Object.fromEntries(seats.map(p=>[p.seat,{hand:[],deck:[]} ]));}
 else if(gameKey==='monopoly'){if(seats.length<2||seats.length>6)throw fail('الاحتكار يدعم من لاعبين إلى ستة');if(options.edition&&options.edition!=='us-classic')throw fail('نسخة الاحتكار المعتمدة هي الأمريكية الكلاسيكية فقط');state.settings={...state.settings,edition:'us-classic'};state.boardEdition='us-classic';state.cash=Object.fromEntries(seats.map(p=>[p.seat,1500]));state.positions=Object.fromEntries(seats.map(p=>[p.seat,0]));state.owners={};state.mortgaged={};state.houses={};state.inJail=Object.fromEntries(seats.map(p=>[p.seat,false]));state.jailTurns=Object.fromEntries(seats.map(p=>[p.seat,0]));state.pendingPurchase=null;state.auction=null;state.tradeOffer=null;state.bankrupt=Object.fromEntries(seats.map(p=>[p.seat,false]));state.debtCreditor=null;state.lastRoll=null;state.lastEvent=null;state.chanceDeck=monopolyCardDeck('chance');state.communityDeck=monopolyCardDeck('community');state.target=MONOPOLY_TILES.length;}
 else if(gameKey==='snakes_ladders'){if(seats.length<2||seats.length>6)throw fail('الثعابين والسلالم تدعم من لاعبين إلى ستة لاعبين');state.positions=Object.fromEntries(seats.map(p=>[p.seat,0]));state.dice=null;state.lastMove=null;state.snakes={99:80,95:75,92:88,89:68,74:53,64:60,62:19,49:11,46:25,16:6};state.ladders={2:38,7:14,8:31,15:26,21:42,28:84,36:44,51:67,71:91,78:98,87:94};state.target=100;}
 else if(gameKey==='billiards'){if(![2,4].includes(seats.length))throw fail('البلياردو تدعم لاعبين اثنين أو أربعة ضمن فريقين');state.scores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.shots=[];state.mode=String(options.billiardsMode||'8ball');state.felt=String(options.billiardsFelt||'#08734f');state.orientation=String(options.billiardsOrientation||'landscape');state.tableLayout=state.mode==='blackball'?'standard-blackball':'standard-8-ball';state.phase='break';state.groups={};state.balls=initialPoolBalls();state.pocketed=[];state.foulCount=0;}
 else if(gameKey==='battleship'){if(seats.length!==2)throw fail('سفن المعارك تحتاج لاعبين اثنين');state.phase='placement';state.shots=Object.fromEntries(seats.map(p=>[p.seat,[]]));state.shotHistory=[];state.private=Object.fromEntries(seats.map(p=>[p.seat,{ships:[],hits:[],misses:[],placed:false}]));}
 else if(gameKey==='millionaire'){if(seats.length>20)throw fail('من سيربح المليون يدعم حتى 20 لاعباً');state.phase='question';state.level=1;state.maxLevel=Math.max(1,Math.min(15,Number(options.millionaireLevels)||15));state.answers={};state.eliminated=Object.fromEntries(seats.map(p=>[p.seat,false]));state.scores=Object.fromEntries(seats.map(p=>[p.seat,0]));state.question=null;}
 else throw fail('هذه اللعبة غير مفعّلة في محرك اللعب الجماعي');
 return state;
}

function initialPoolBalls(){
 const balls=[{number:0,x:0.25,y:0.5,vx:0,vy:0,pocketed:false}];
 const rack=[1,9,2,10,8,3,11,4,12,5,13,6,14,7,15];let k=0;
 for(let row=0;row<5;row++)for(let col=0;col<=row;col++){const number=rack[k++];balls.push({number,x:0.70+row*0.023,y:0.5+(col-row/2)*0.027,vx:0,vy:0,pocketed:false});}
 return balls;
}
function poolTeam(s,seat){return s.players.length===2?String(seat):String(Number(seat)%2);}
function simulatePoolShot(input){
 const balls=input.map(b=>({...b})),pocketed=[],pockets=[[0,0],[0.5,0],[1,0],[0,1],[0.5,1],[1,1]],r=0.012,pr=0.032;
 let firstContact=null;
 for(let step=0;step<2400;step++){
  let moving=false;
  for(const b of balls){if(b.pocketed)continue;b.x+=b.vx/120;b.y+=b.vy/120;b.vx*=0.992;b.vy*=0.992;if(Math.abs(b.vx)<0.004)b.vx=0;if(Math.abs(b.vy)<0.004)b.vy=0;if(b.vx||b.vy)moving=true;
   for(const [px,py] of pockets){if(Math.hypot(b.x-px,b.y-py)<pr){b.pocketed=true;b.vx=b.vy=0;pocketed.push(b.number);break;}}
   if(b.pocketed)continue;
   if(b.x<r){b.x=r;b.vx=Math.abs(b.vx)*0.88;}if(b.x>1-r){b.x=1-r;b.vx=-Math.abs(b.vx)*0.88;}if(b.y<r){b.y=r;b.vy=Math.abs(b.vy)*0.88;}if(b.y>1-r){b.y=1-r;b.vy=-Math.abs(b.vy)*0.88;}
  }
  for(let i=0;i<balls.length;i++){const a=balls[i];if(a.pocketed)continue;for(let j=i+1;j<balls.length;j++){const b=balls[j];if(b.pocketed)continue;let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=2*r||d===0)continue;if(a.number===0&&firstContact===null)firstContact=b.number;if(b.number===0&&firstContact===null)firstContact=a.number;const nx=dx/d,ny=dy/d,overlap=2*r-d;a.x-=nx*overlap/2;a.y-=ny*overlap/2;b.x+=nx*overlap/2;b.y+=ny*overlap/2;const rel=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(rel>0){a.vx-=rel*nx;a.vy-=rel*ny;b.vx+=rel*nx;b.vy+=rel*ny;}}}
  if(!moving&&balls.every(b=>Math.hypot(b.vx,b.vy)<0.004))break;
 }
 for(const b of balls){b.vx=0;b.vy=0;}
 return {balls,pocketed,firstContact};
}

function view(s, seat){const {private:priv,...pub}=s;const safe=JSON.parse(JSON.stringify(pub));if(safe.question&& !['review','finished'].includes(safe.phase))delete safe.question.correctOptionIndex;if(safe.drawnCardId){delete safe.drawnCardId;}if(safe.gameKey==='millionaire'&&safe.phase!=='review'&&safe.phase!=='finished'){safe.answers=Object.fromEntries(Object.entries(safe.answers||{}).filter(([k])=>Number(k)===Number(seat)).map(([k,v])=>[k,{answered:true}]));}const ownPrivate={...(priv?.[seat]||{})};if(s.gameKey==='survival')delete ownPrivate.deck;return {...safe,private:{...ownPrivate,...(s.drawnCardId?.[seat]?{drawnCardId:s.drawnCardId[seat]}:{})}};}
function nextSeat(s, from=s.turnSeat){const seats=s.players.map(p=>p.seat).sort((a,b)=>a-b);const i=seats.indexOf(from);const step=s.gameKey==='uno'?(s.direction||1):1;for(let k=1;k<=seats.length;k++){const candidate=seats[(i+step*k%seats.length+seats.length)%seats.length];if(!s.bankrupt?.[candidate])return candidate;}return from;}
function nextTrixSeat(s, from=s.turnSeat){const seats=s.players.map(p=>p.seat).sort((a,b)=>a-b);const i=seats.indexOf(from);for(let k=1;k<=seats.length;k++){const candidate=seats[(i+k)%seats.length];if((s.private[candidate]?.hand||[]).length)return candidate;}return from;}
function requireTurn(s,seat){if(Number(s.turnSeat)!==Number(seat))throw fail('ليس دورك الآن',403);}
function recycleUnoDeck(s){if(s.deck.length)return true;if(!s.discard||s.discard.length<2)return false;const top=s.discard.pop();s.deck=shuffle(s.discard);s.discard=[top];return s.deck.length>0;}
function drawUnoCards(s,hand,count){let drawn=0;while(drawn<count){if(!recycleUnoDeck(s))break;hand.push(s.deck.pop());drawn++;}return drawn;}
// Standard Farkle scoring: straight / three pairs = 1500; triples score by face;
// four/five/six of a kind multiply the triple value by 2/3/4.
function milleTeamSetup(seats,options){
 const enabled=!!options.milleTeams,n=seats.length,count=enabled?Number(options.milleTeamCount||2):n;
 const valid=({4:[2],6:[2,3],8:[2,4],9:[3]})[n]?.includes(count)||!enabled;
 if(!valid)throw fail('تشكيلة فرق ألف ميل غير صحيحة. المسموح: 4 لاعبين بفريقين، 6 بفريقين أو ثلاثة، 8 بفريقين أو أربعة، و9 بثلاثة فرق.');
 const teamOf=Object.fromEntries(seats.map((p,i)=>[p.seat,enabled?i%count:i]));
 return {enabled,count,teamOf,teamMatchPoints:Object.fromEntries(Array.from({length:count},(_,i)=>[i,0]))};
}
function milleNextSeat(s,from,steps=1){const seats=s.players.map(p=>p.seat).sort((a,b)=>a-b);let i=seats.indexOf(from),direction=s.turnDirection||1;for(let k=0;k<steps;k++)i=(i+direction+seats.length)%seats.length;return seats[i];}
function milleAward(s,seat,points){const team=s.teamOf?.[seat]??seat;s.teamMatchPoints[team]=(s.teamMatchPoints[team]||0)+points;for(const p of s.players)s.matchPoints[p.seat]=s.teamMatchPoints[s.teamOf?.[p.seat]??p.seat]||0;return {team,total:s.teamMatchPoints[team]};}
function milleFinishRound(s,seat){const bonus=1000+((s.played200[seat]||0)===0?300:0),award=milleAward(s,seat,bonus);s.roundWinnerSeat=seat;s.roundBonus=bonus;s.phase=award.total>=(s.matchTarget||5000)?'finished':'roundReview';if(s.phase==='finished'){s.winnerSeat=seat;s.matchWinnerTeam=award.team;}s.lastEvent={type:'roundFinished',seat,team:award.team,bonus,total:award.total,round:s.round};return {roundFinished:true,bonus,team:award.team,total:award.total,matchWon:s.phase==='finished',winnerSeat:s.winnerSeat??null,phase:s.phase};}
function milleBeginRound(s,increment=false){if(increment)s.round=(s.round||1)+1;const deck=cardDeck(s.settings||{});s.private=Object.fromEntries(s.players.map(p=>[p.seat,{hand:deck.splice(0,6)}]));s.deck=deck;s.discard=[];s.drawn=Object.fromEntries(s.players.map(p=>[p.seat,false]));s.miles=Object.fromEntries(s.players.map(p=>[p.seat,0]));s.carStarted=Object.fromEntries(s.players.map(p=>[p.seat,false]));s.problems=Object.fromEntries(s.players.map(p=>[p.seat,[]]));s.speedLimit=Object.fromEntries(s.players.map(p=>[p.seat,false]));s.safeties=Object.fromEntries(s.players.map(p=>[p.seat,[]]));s.played200=Object.fromEntries(s.players.map(p=>[p.seat,0]));s.turboCharges=Object.fromEntries(s.players.map(p=>[p.seat,0]));s.direction=Object.fromEntries(s.players.map(p=>[p.seat,1]));s.turnDirection=1;s.pendingAttack=null;s.roundWinnerSeat=null;s.roundBonus=0;s.phase='playing';s.winnerSeat=null;s.turnSeat=s.players[0].seat;s.lastEvent={type:'roundStarted',round:s.round};}
function milleExpectedSafety(hazard){return ({roll:'roll',limit:'roll',accident:'accident',gas:'gas',flat:'flat'})[hazard]||null;}
function dominoPips(tile){return Number(tile.a)+Number(tile.b);}
function dominoBeginRound(s,increment=false){
 if(increment)s.round=(s.round||1)+1;
 const deck=dominoDeck(),count=s.players.length===2?7:5;
 s.private=Object.fromEntries(s.players.map(p=>[p.seat,{hand:deck.splice(0,count)}]));
 s.boneyard=deck;s.line=[];s.passed=[];s.phase='playing';s.roundWinnerSeat=null;s.roundResult=null;
 let opener=s.players[0].seat,best=-1;
 for(const p of s.players){for(const tile of s.private[p.seat].hand){const rank=tile.a===tile.b?100+tile.a:dominoPips(tile);if(rank>best){best=rank;opener=p.seat;}}}
 const hand=s.private[opener].hand;let first=hand.find(t=>(t.a===t.b?100+t.a:dominoPips(t))===best);
 hand.splice(hand.findIndex(t=>t.id===first.id),1);s.line=[first];s.openingSeat=opener;s.turnSeat=nextSeat(s,opener);s.lastEvent={type:'roundStarted',openingSeat:opener,tile:first,round:s.round};
}
function dominoCloseRound(s,roundWinnerSeat,reason='emptyHand'){
 const totals=s.players.map(p=>({seat:p.seat,points:(s.private[p.seat]?.hand||[]).reduce((sum,t)=>sum+dominoPips(t),0)}));
 let winner=roundWinnerSeat,gain=0,leaders=[];
 if(reason==='blocked'){
  const low=Math.min(...totals.map(x=>x.points));leaders=totals.filter(x=>x.points===low).map(x=>x.seat);
  if(leaders.length===1){winner=leaders[0];gain=totals.filter(x=>x.seat!==winner).reduce((sum,x)=>sum+x.points,0);}
  else winner=null;
 }else gain=totals.filter(x=>x.seat!==winner).reduce((sum,x)=>sum+x.points,0);
 if(winner!==null&&winner!==undefined)s.scores[winner]=(s.scores[winner]||0)+gain;
 s.roundWinnerSeat=winner;s.winnerSeats=leaders.length?leaders:(winner===null?[]:[winner]);s.draw=s.winnerSeats.length>1;s.roundResult={reason,winnerSeat:winner,winnerSeats:s.winnerSeats,points:totals,gained:gain};
 if(winner!==null&&winner!==undefined&&s.scores[winner]>=s.target){s.phase='finished';s.winnerSeat=winner;s.lastEvent={type:'matchWon',...s.roundResult,total:s.scores[winner]};}
 else{s.phase='roundReview';s.turnSeat=winner??s.players[0].seat;s.lastEvent={type:'roundFinished',...s.roundResult};}
 return {roundFinished:true,roundWinnerSeat:winner,gained:gain,scores:s.scores,phase:s.phase,winnerSeat:s.winnerSeat??null};
}
function scopaHasCaptureSum(cards,target){let sums=new Set([0]);for(const card of cards){for(const sum of [...sums])if(sum+card.value<=target)sums.add(sum+card.value);}return sums.has(target);}
function farkleFinishTurn(s,seat){
 s.turnScore=0;s.dice=[];s.remainingDice=6;s.phase='roll';
 if(s.finalRoundSeat!==null&&s.finalRoundSeat!==undefined){
  s.finalRoundRemaining=(s.finalRoundRemaining||[]).filter(x=>Number(x)!==Number(seat));
  if(!s.finalRoundRemaining.length){const high=Math.max(...Object.values(s.scores).map(Number));s.winnerSeats=Object.keys(s.scores).map(Number).filter(k=>Number(s.scores[k])===high);s.winnerSeat=s.winnerSeats.length===1?s.winnerSeats[0]:null;s.draw=s.winnerSeats.length>1;s.phase='finished';return {finished:true,winnerSeat:s.winnerSeat,winnerSeats:s.winnerSeats,draw:s.draw};}
  s.turnSeat=s.finalRoundRemaining[0];return {finished:false,finalRound:true,turnSeat:s.turnSeat,remaining:s.finalRoundRemaining.slice()};
 }
 s.turnSeat=nextSeat(s,seat);return {finished:false,turnSeat:s.turnSeat};
}
function scoreFarkleDice(dice){
 if(!Array.isArray(dice)||!dice.length||dice.some(n=>!Number.isInteger(n)||n<1||n>6))return 0;
 const counts=Array(7).fill(0);dice.forEach(n=>counts[n]++);
 if(dice.length===6&&counts.slice(1).every(n=>n===1))return 150;
 if(dice.length===6&&counts.slice(1).filter(n=>n===2).length===3)return 150;
 let points=0;
 for(let face=1;face<=6;face++){
  const n=counts[face];if(!n)continue;
  if(n>=3){const triple=face===1?75:face*10;points+=triple*(n===3?1:n===4?2:n===5?3:4);}
  else if(face===1)points+=n*10;
  else if(face===5)points+=n*5;
  else return 0;
 }
 return points;
}
// A roll is a Farkle only when none of its dice can score. In particular,
// a six-die straight and three pairs are scoring combinations too.
function hasScoringDice(dice){
 if(!Array.isArray(dice)||!dice.length||dice.some(n=>!Number.isInteger(n)||n<1||n>6))return false;
 const counts=Array(7).fill(0);dice.forEach(n=>counts[n]++);
 if(dice.length===6&&counts.slice(1).every(n=>n===1))return true;
 if(dice.length===6&&counts.slice(1).filter(n=>n===2).length===3)return true;
 return counts[1]>0||counts[5]>0||counts.slice(1).some(n=>n>=3);
}
function action(s,seat,userId,a,question){
 const me=s.players.find(p=>p.seat===seat);if(!me||me.userId!==userId)throw fail('لست لاعباً في هذه الطاولة',403);
 if(s.phase==='finished')throw fail('انتهت اللعبة بالفعل',409);
 if(s.gameKey==='monopoly'&&s.bankrupt?.[seat]&&a.type!=='acceptTrade'&&a.type!=='rejectTrade')throw fail('خرجت من اللعبة بسبب الإفلاس',403);
 if(s.gameKey==='survival'&&a.type==='chooseCharacter'){if(s.phase!=='characterSelect')throw fail('مرحلة اختيار الشخصية انتهت');}else if(s.gameKey==='survival'&&s.phase==='characterSelect')throw fail('اختر شخصيتك أولاً');else if(s.gameKey!=='millionaire'&&!(s.gameKey==='battleship'&&a.type==='placeShips')&&!(s.gameKey==='monopoly'&&['acceptTrade','rejectTrade','cancelTrade'].includes(a.type))&&!(s.gameKey==='domino'&&a.type==='nextRound'&&s.phase==='roundReview')&&!(s.gameKey==='mille'&&a.type==='nextRound'&&s.phase==='roundReview'))requireTurn(s,seat);
 const priv=s.private[seat]||(s.private[seat]={hand:[]});
 switch(s.gameKey){
  case 'ludo':
   if(a.type==='chooseColor'){
    if(s.ludoPhase!=='awaitColor'||Number(s.colorSeat)!==Number(seat))throw fail('ليس دورك لاختيار اللون');
    const color=String(a.color||'').toLowerCase();if(!LUDO_COLORS.includes(color))throw fail('اختر لوناً صحيحاً');
    const assigned={};for(const p of s.players){const n=Number(p.seat);if(n===Number(seat)){assigned[n]=color;continue;}const free=LUDO_COLORS.find(c=>!Object.values(assigned).includes(c)&&c!==color);assigned[n]=free||(color==='red'?'blue':'red');}
    s.colors=assigned;s.ludoPhase='playing';s.colorSeat=null;s.pregameRoll=null;s.turnSeat=seat;s.rolls=[];s.rollQueue=[];s.rolling=false;s.sixStreak[seat]=0;s.turnHadSix=false;s.extraRoll=false;s.dice=null;
    if(ludoTeamsEnabled(s)){s.teamOf={};for(const p of s.players)s.teamOf[p.seat]=LUDO_TEAM_COLOR_KEYS[assigned[p.seat]]??0;s.teamCount=2;}
    const announcement=ludoName(s,seat)+' اختار '+LUDO_COLOR_NAMES[color]+'؛ ارمِ النرد من جديد.';
    s.lastAnnouncement=announcement;return {chosen:true,seat,color,colors:assigned,cue:'houseOpen',announcement};
   }
    if(a.type==='roll'){
     const roll=1+Math.floor(Math.random()*6),who=ludoName(s,seat),rollSpeech=who+' رمى النرد '+roll;s.lastRoll={seat,value:roll};s.dice=roll;
     if(s.ludoPhase==='colorSelect'){
      s.pregameRoll=roll;
      if(roll===6){s.ludoPhase='awaitColor';s.colorSeat=seat;const announcement=rollSpeech+'؛ يختار اللون.';s.lastAnnouncement=announcement;return {rolled:roll,seat,rollSpeech,needsColor:true,cue:'roll',announcement};}
      s.turnSeat=ludoNextSeat(s,seat);const announcement=rollSpeech+'؛ لم يحصل على ٦.';s.lastAnnouncement=announcement;return {rolled:roll,seat,rollSpeech,needsColor:false,cue:'roll',announcement};
     }
     if(s.ludoPhase==='awaitColor')throw fail('اختر اللون أولاً');
     if(s.rolling===false&&s.rollQueue?.length)throw fail('أنهِ نتائج النرد قبل الرمي من جديد');
     s.rolls.push(roll);
     if(roll===6){
      s.sixStreak[seat]=(s.sixStreak[seat]||0)+1;s.turnHadSix=true;s.extraRoll=true;s.rolling=true;
      if(s.sixStreak[seat]>=3){const result=ludoForfeit(s,seat,roll);s.lastAnnouncement=result.announcement;return result;}
     }else{s.sixStreak[seat]=0;s.rolling=false;}
     const rolls=[...s.rolls];s.rollQueue=ludoRollQueue(s.rolls);
     const applied=ludoResolveQueue(s,seat);
     const captured=applied.some(x=>x.captured?.length);if(captured)s.extraRoll=true;
     const after=ludoFinishQueue(s,seat,captured);
     const moveText=applied.map(x=>x.announcement).filter(Boolean).join(' ');
     const announcement=moveText?rollSpeech+' '+moveText:(rollSpeech+'؛ الأرقام جاهزة للعب.');
     s.lastAnnouncement=announcement;
     const appliedMoves=applied.filter(x=>x.moved);
     return {rolled:roll,seat,rollSpeech,rolls,queue:[...s.rollQueue],applied,announcement,captured,cue:appliedMoves.at(-1)?.cue||'roll',appliedMoves,...after};
    }
   if(a.type==='move'){
    if(s.ludoPhase!=='playing')throw fail('اختر اللون أولاً');
    if(s.rolling)throw fail('اكتملت رميات النرد قبل تحريك الحجر');
    if(!s.rollQueue?.length)throw fail('ارمِ النرد أولاً');
    const roll=s.rollQueue[0];
     const applied=[ludoApplyMove(s,seat,Number(a.piece),roll)];s.rollQueue.shift();
    auto:for(const x of ludoResolveQueue(s,seat))applied.push(x);
    const captured=applied.some(x=>x.captured?.length);if(captured)s.extraRoll=true;
    const after=ludoFinishQueue(s,seat,captured);
    const announcement=applied.map(x=>x.announcement).filter(Boolean).join(' ');
    s.lastAnnouncement=announcement;
    const appliedMoves=applied.filter(x=>x.moved);
    return {moved:true,seat,roll,queue:[...s.rollQueue],applied,announcement,captured,cue:appliedMoves.at(-1)?.cue||'move',appliedMoves,...after};
   }
   if(a.type==='pass'){
    if(s.ludoPhase!=='playing')throw fail('اختر اللون أولاً');
    if(s.rolling)throw fail('اكتملت رميات النرد قبل تمرير الدور');
    if(!s.rollQueue?.length)throw fail('لا توجد رمية لإنهائها');
    if(s.rollQueue.some(roll=>ludoLegal(s,seat,roll).length))throw fail('لديك حركة قانونية؛ اختر حجراً');
    s.rollQueue=[];s.rolls=[];s.dice=null;s.turnSeat=ludoNextSeat(s,seat);s.sixStreak[seat]=0;s.turnHadSix=false;s.extraRoll=false;
    return {passed:true,cue:'turn',turnSeat:s.turnSeat};
   }
   throw fail('حركة لودو غير معروفة');
 case 'survival':
  if(a.type==='chooseCharacter'){const character=Number(a.character);if(!Number.isInteger(character)||character<0||character>=SURVIVAL_CHARACTERS.length)throw fail('الشخصية المختارة غير صحيحة');if(s.characters[seat]!==undefined)throw fail('اخترت شخصيتك بالفعل');s.characters[seat]=character;priv.deck=survivalDeck();if(s.players.every(p=>s.characters[p.seat]!==undefined)){for(const p of s.players){const hand=s.private[p.seat].hand;for(let i=0;i<3;i++)hand.push(s.private[p.seat].deck.pop());}s.phase='playing';s.turnSeat=s.players[0].seat;s.lastEvent={type:'battleStarted'};}return {chosen:true,allChosen:s.phase==='playing',characterName:SURVIVAL_CHARACTERS[character]};}
  if(a.type==='playCard'){if(s.phase!=='playing')throw fail('المعركة لم تبدأ بعد');const cardIndex=priv.hand.findIndex(c=>c.id===a.cardId);if(cardIndex<0)throw fail('هذه البطاقة ليست في يدك');const card=priv.hand[cardIndex];if(!Number.isInteger(card.cost)||s.energy[seat]<card.cost)throw fail('طاقتك لا تكفي للبطاقة');const requestedTarget=a.targetSeat===undefined?null:Number(a.targetSeat);const target=requestedTarget===null?survivalNextActive(s,seat):requestedTarget;if(target===null||!Number.isInteger(target)||target===seat||!s.players.some(p=>p.seat===target)||s.eliminated[target]||s.hp[target]<=0)throw fail('اختر خصماً موجوداً داخل المعركة.');s.energy[seat]-=card.cost;priv.hand.splice(cardIndex,1);const own=s.effects[seat]||(s.effects[seat]={}),foe=s.effects[target]||(s.effects[target]={});let damage=0,outcome=card.effect;
   if(card.effect==='armor')s.armor[seat]=Math.min(30,s.armor[seat]+5);
   else if(card.effect==='heal')s.hp[seat]=Math.min(30,s.hp[seat]+3);
   else if(card.effect==='poison')foe.poison=2;
   else if(card.effect==='burn')foe.burn=2;
   else if(card.effect==='freeze')foe.freeze=1;
   else if(card.effect==='web')foe.web=1;
   else if(card.effect==='weak')foe.weak=(foe.weak||0)+1;
   else if(card.effect==='blind')foe.weak=(foe.weak||0)+1;
   else if(card.effect==='boost')own.boost=(own.boost||0)+2;
   else if(card.effect==='cleanse')s.effects[seat]={};
   else if(card.effect==='draw'){if(priv.deck?.length&&priv.hand.length<8)priv.hand.push(priv.deck.pop());}
   else if(card.effect==='steal'){const stolen=1;s.energyPenalty[target]=Math.min(10,(s.energyPenalty[target]||0)+stolen);s.energy[seat]=Math.min(s.energyMax[seat],s.energy[seat]+stolen);}
   else if(['dodge','reflect','counter'].includes(card.effect))own[card.effect]=1;
   else {damage=Math.max(0,Number(card.damage)||0);if(own.blind){delete own.blind;damage=0;outcome='blinded';}else{if(own.boost){damage+=own.boost;delete own.boost;}if(own.weak){damage=Math.max(0,damage-1);own.weak--;if(own.weak<=0)delete own.weak;}if(card.effect==='special'&&s.characters[target]===3&&foe.poison)damage++;if(foe.dodge){delete foe.dodge;damage=0;outcome='dodged';}else if(foe.reflect){delete foe.reflect;const reflected=Math.min(2,damage);const absorbed=Math.min(s.armor[seat],reflected);s.armor[seat]-=absorbed;s.hp[seat]-=reflected-absorbed;damage=0;outcome='reflected';}else if(foe.counter){delete foe.counter;const absorbed=Math.min(s.armor[seat],2);s.armor[seat]-=absorbed;s.hp[seat]-=2-absorbed;damage=0;outcome='countered';}else if(card.effect==='true')s.hp[target]-=damage;else{const absorbed=Math.min(s.armor[target],damage);s.armor[target]-=absorbed;s.hp[target]-=damage-absorbed;}}}
   if(s.hp[seat]<=0)s.eliminated[seat]=true;if(s.hp[target]<=0)s.eliminated[target]=true;s.lastEvent={type:'cardPlayed',seat,target,cardName:card.name,effect:outcome,damage,at:Date.now()};const finished=survivalFinishIfNeeded(s);return {played:true,cardName:card.name,target,damage,finished,winnerSeat:s.winnerSeat??null};}
  if(a.type==='endTurn'){if(s.phase!=='playing')throw fail('المعركة لم تبدأ بعد');if(survivalFinishIfNeeded(s))return {finished:true,winnerSeat:s.winnerSeat??null};const next=survivalNextActive(s,seat);if(next===null){s.phase='finished';s.winnerSeat=null;return {finished:true};}const result=survivalBeginTurn(s,next);return {ended:true,...result};}
  throw fail('حركة ساحة البقاء غير معروفة');
 case 'farkle':
  if(a.type==='roll'){if(!['roll','continue'].includes(s.phase))throw fail('يجب اختيار النرد أولاً');const count=s.remainingDice??6;if(count<1)throw fail('لا يوجد نرد متبقٍ للرمي');s.dice=Array.from({length:count},()=>1+Math.floor(Math.random()*6));if(!hasScoringDice(s.dice)){const lost=s.turnScore;s.turnScore=0;const ended=farkleFinishTurn(s,seat);return {rolled:[],farkle:true,lost, ...ended};}s.phase='select';return {rolled:s.dice};}
  if(a.type==='select'){if(s.phase!=='select'||!Array.isArray(a.indices)||!a.indices.length||a.indices.some(i=>!Number.isInteger(i)||i<0||i>=s.dice.length)||new Set(a.indices).size!==a.indices.length)throw fail('حدد نرداً صالحاً دون تكرار');const chosen=a.indices.map(i=>s.dice[i]);const points=scoreFarkleDice(chosen);if(!points)throw fail('النرد المحدد لا يشكل مجموعة نقاط صالحة');s.turnScore+=points;s.remainingDice=s.dice.length-a.indices.length;s.dice=[];if(s.remainingDice===0)s.remainingDice=6;s.phase='continue';return {points,turnScore:s.turnScore,remainingDice:s.remainingDice};}
  if(a.type==='bank'){const minimum=s.scores[seat]===0?s.minimumFirst:s.minimumLater;if(s.phase!=='continue'||s.turnScore<minimum)throw fail('تحتاج إلى '+minimum+' نقطة على الأقل لتثبيت هذا الدور');const banked=s.turnScore;s.scores[seat]+=banked;if((s.finalRoundSeat===null||s.finalRoundSeat===undefined)&&s.scores[seat]>=s.target){s.finalRoundSeat=seat;const seats=s.players.map(p=>p.seat).sort((a,b)=>a-b),idx=seats.indexOf(seat);s.finalRoundRemaining=Array.from({length:seats.length-1},(_,i)=>seats[(idx+i+1)%seats.length]);}const ended=farkleFinishTurn(s,seat);return {banked,total:s.scores[seat],won:s.phase==='finished',finalRound:s.finalRoundSeat!==null&&s.finalRoundSeat!==undefined,...ended};}
  if(a.type==='continue'){if(s.phase!=='continue')throw fail('لا يمكنك المتابعة الآن');s.phase='roll';return {ok:true,remainingDice:s.remainingDice||6};} throw fail('حركة فاركل غير معروفة');
 case 'uno':
  if(a.type==='catchUno'){const missed=s.unoMissedSeat;if(missed===null||missed===undefined||missed===seat)throw fail('لا يوجد لاعب يمكن ضبطه لعدم إعلان أونو');drawUnoCards(s,s.private[missed].hand,2);s.unoMissedSeat=null;return {caught:true,penalty:2};}
  if(s.unoMissedSeat!==null&&s.unoMissedSeat!==undefined)s.unoMissedSeat=null;
  if(a.type==='draw'){if(s.pendingDraw>0){const n=s.pendingDraw,drawn=drawUnoCards(s,priv.hand,n);if(drawn!==n)throw fail('انتهت البطاقات المتاحة قبل اكتمال عقوبة السحب');s.pendingDraw=0;s.turnSeat=nextSeat(s);return {drawn:n,penalty:true};}if(s.drawnCardId[seat])throw fail('سحبت بطاقة بالفعل؛ العبها إن كانت مناسبة أو مرّر الدور');const drawn=drawUnoCards(s,priv.hand,1);if(!drawn)throw fail('كومة السحب فارغة ولا توجد بطاقات لإعادة خلطها');const c=priv.hand.at(-1);s.drawnCardId[seat]=c.id;return {drawn:1};}
  if(a.type==='pass'){if(!s.drawnCardId[seat])throw fail('لا يمكنك تمرير الدور قبل السحب');delete s.drawnCardId[seat];s.turnSeat=nextSeat(s);return {passed:true};}
  if(a.type==='play'){const i=priv.hand.findIndex(c=>c.id===a.cardId);if(i<0)throw fail('هذه البطاقة ليست في يدك');if(s.pendingDraw>0)throw fail('يجب سحب بطاقات العقوبة أولاً');if(s.drawnCardId[seat]&&s.drawnCardId[seat]!==a.cardId)throw fail('بعد السحب يمكنك لعب البطاقة المسحوبة فقط أو تمرير الدور');const c=priv.hand[i],top=s.discard.at(-1),topColor=top.color==='wild'?(top.chosenColor||'wild'):top.color;if(c.color!=='wild'&&c.color!==topColor&&c.value!==top.value)throw fail('هذه البطاقة لا تطابق اللون أو الرقم');if(c.color==='wild'&&!['red','blue','green','yellow'].includes(a.color))throw fail('اختر لوناً صحيحاً');if(c.value==='draw4'&&priv.hand.some(x=>x.color===topColor))throw fail('لا يمكنك استخدام +4 إذا كان لديك بطاقة من اللون الحالي');priv.hand.splice(i,1);delete s.drawnCardId[seat];if(c.color==='wild')c.chosenColor=a.color;s.discard.push(c);if(!priv.hand.length){s.phase='finished';s.winnerSeat=seat;s.unoMissedSeat=null;}else{if(priv.hand.length===1){if(a.callUno===true)priv.calledUno=true;else{s.unoMissedSeat=seat;priv.calledUno=false;}}let n;if(c.value==='reverse'){s.direction*=-1;n=s.players.length===2?seat:nextSeat(s,seat);}else n=nextSeat(s,seat);if(c.value==='skip')n=nextSeat(s,n);if(c.value==='draw2')s.pendingDraw+=2;if(c.value==='draw4')s.pendingDraw+=4;s.turnSeat=n;}return {played:true};}
  if(a.type==='callUno'){if(priv.hand.length!==1)throw fail('يمكن إعلان أونو عندما تبقى بطاقة واحدة');priv.calledUno=true;s.unoMissedSeat=null;return {ok:true};}throw fail('حركة أونو غير معروفة');
 case 'domino':
  if(a.type==='nextRound'){if(s.phase!=='roundReview')throw fail('لا توجد جولة منتهية لبدء الجولة التالية');dominoBeginRound(s,true);return {started:true,round:s.round,turnSeat:s.turnSeat,openingSeat:s.openingSeat};}
  if(s.phase!=='playing')throw fail('الجولة منتهية؛ ابدأ الجولة التالية');
  if(a.type==='draw'){if(!s.boneyard.length)throw fail('لا توجد قطع للسحب؛ استخدم تمرير الدور');if(priv.hand.some(x=>x.a===s.line[0].a||x.b===s.line[0].a||x.a===s.line.at(-1).b||x.b===s.line.at(-1).b))throw fail('لديك قطعة قابلة للعب؛ العبها أولاً');priv.hand.push(s.boneyard.pop());return {drawn:true,remaining:s.boneyard.length};}
  if(a.type==='pass'){if(s.boneyard.length)throw fail('يجب سحب قطعة ما دامت كومة السحب غير فارغة');if(priv.hand.some(x=>x.a===s.line[0].a||x.b===s.line[0].a||x.a===s.line.at(-1).b||x.b===s.line.at(-1).b))throw fail('لديك قطعة قابلة للعب');if(!s.passed.includes(seat))s.passed.push(seat);if(s.passed.length===s.players.length)return dominoCloseRound(s,null,'blocked');s.turnSeat=nextSeat(s);return {passed:true,passedCount:s.passed.length,turnSeat:s.turnSeat};}
  if(a.type==='play'){const i=priv.hand.findIndex(x=>x.id===a.tileId);if(i<0)throw fail('هذه القطعة ليست في يدك');const tile=priv.hand[i];if(!s.line.length)throw fail('الجولة تبدأ تلقائياً بقطعة الافتتاح');const left=s.line[0],right=s.line.at(-1);if(a.end==='left'&&tile.b===left.a){s.line.unshift({id:tile.id,a:tile.a,b:tile.b});}else if(a.end==='left'&&tile.a===left.a){s.line.unshift({id:tile.id,a:tile.b,b:tile.a});}else if(a.end==='right'&&tile.a===right.b){s.line.push(tile);}else if(a.end==='right'&&tile.b===right.b){s.line.push({id:tile.id,a:tile.b,b:tile.a});}else throw fail('لا يطابق طرف القطعة');priv.hand.splice(i,1);s.passed=[];if(!priv.hand.length)return dominoCloseRound(s,seat,'emptyHand');s.turnSeat=nextSeat(s);return {played:true,turnSeat:s.turnSeat};}throw fail('حركة دومينو غير معروفة');
 case 'mille':
  if(a.type==='nextRound'){if(s.phase!=='roundReview')throw fail('لا توجد جولة منتهية لبدء الجولة التالية');milleBeginRound(s,true);return {started:true,round:s.round,turnSeat:s.turnSeat};}
  if(s.phase!=='playing')throw fail('انتهت الجولة؛ ابدأ الجولة التالية أو انتهت المباراة');
  if(a.type==='draw'){if(s.drawn[seat])throw fail('سحبت بطاقتك لهذا الدور بالفعل');if(s.pendingAttack?.target===seat)s.pendingAttack=null;if(!s.deck.length&&s.settings.reshuffle&&s.discard.length){s.deck=shuffle(s.discard);s.discard=[];}if(!s.deck.length)throw fail('انتهت كومة البطاقات ولا توجد بطاقات لإعادة خلطها');priv.hand.push(s.deck.pop());s.drawn[seat]=true;return {drawn:true,handCount:priv.hand.length};}
  if(a.type==='discard'){if(!s.drawn[seat])throw fail('اسحب بطاقة قبل التخلص من بطاقة');const i=priv.hand.findIndex(x=>x.cardId===a.cardId);if(i<0)throw fail('هذه البطاقة ليست في يدك');const card=priv.hand.splice(i,1)[0];s.discard.push(card);s.drawn[seat]=false;s.turnSeat=milleNextSeat(s,seat);return {discarded:true,turnSeat:s.turnSeat};}
  if(a.type==='play'){
   const i=priv.hand.findIndex(x=>x.cardId===a.cardId||x.id===a.cardId);if(i<0)throw fail('هذه البطاقة ليست في يدك');const c=priv.hand[i],team=s.teamOf?.[seat]??seat,st={moving:s.carStarted[seat],problems:s.problems[seat],speedLimit:s.speedLimit[seat],safeties:s.safeties[seat]};
   const counter=s.pendingAttack?.target===seat&&!s.drawn[seat];
   if(c.type==='safety'){
    if(counter){const expected=milleExpectedSafety(s.pendingAttack.hazard);if(c.value!==expected)throw fail('هذه ليست بطاقة الحماية المطابقة للهجوم');}
    else if(!s.drawn[seat])throw fail('اسحب بطاقة أولاً، إلا إذا كنت تردّ خدعة ببطاقة الحماية المطابقة');
    if(st.safeties.includes(c.value))throw fail('بطاقة الحماية هذه مستخدمة بالفعل');
    st.safeties.push(c.value);if(c.value==='roll'){s.problems[seat]=s.problems[seat].filter(x=>x!=='roll');s.speedLimit[seat]=false;s.carStarted[seat]=s.problems[seat].length===0;}else{s.problems[seat]=s.problems[seat].filter(x=>x!==c.value);if(!s.problems[seat].length)s.carStarted[seat]=true;}
    const points=milleAward(s,seat,counter?400:100);priv.hand.splice(i,1);s.discard.push(c);s.drawn[seat]=false;if(counter)s.pendingAttack=null;s.lastEvent={type:'safetyPlayed',seat,card:c.name,coupFourre:counter,points:counter?400:100};return {played:true,safety:true,coupFourre:counter,extraTurn:true,points:counter?400:100,team,total:points.total};
   }
   if(!s.drawn[seat])throw fail('اسحب بطاقة قبل اللعب');
   let target=null,skipTurn=false;
   if(c.type==='distance'){
    if(!s.carStarted[seat])throw fail('السيارة متوقفة؛ استخدم بطاقة انطلق أولاً');if(s.problems[seat].length)throw fail('يجب إصلاح الأعطال قبل قطع المسافة');if(s.speedLimit[seat]&&!s.safeties[seat].includes('roll')&&c.value>50)throw fail('تحديد السرعة يسمح ببطاقات حتى 50 ميلاً فقط');if(c.value===200&&s.played200[seat]>=2+(s.turboCharges[seat]||0))throw fail('تجاوزت حد بطاقات 200 ميل؛ استخدم شاحناً توربينياً');const direction=s.direction[seat]||1;const next=direction>0?s.miles[seat]+c.value:Math.max(0,s.miles[seat]-c.value);if(direction>0&&next>1000)throw fail('لا يمكن تجاوز 1000 ميل');s.miles[seat]=next;if(c.value===200){if(s.played200[seat]>=2&&s.turboCharges[seat]>0)s.turboCharges[seat]--;s.played200[seat]++;}
   }else if(c.type==='hazard'){
    target=milleNextSeat(s,seat);const safety=milleExpectedSafety(c.value);if(s.safeties[target].includes(safety)||(c.value==='limit'&&s.safeties[target].includes('roll')))throw fail('الخصم محمي من هذا النوع من الهجمات');if(c.value==='roll'&&!s.carStarted[target]&&!s.settings.milleStationary&&!s.safeties[target].includes('roll'))throw fail('لا يمكن مهاجمة سيارة متوقفة في إعدادات هذه الطاولة');if(c.value==='limit'){if(s.speedLimit[target])throw fail('تحديد السرعة مفروض بالفعل على الخصم');s.speedLimit[target]=true;}else{if(s.problems[target].includes(c.value))throw fail('الخصم لديه هذا العطل بالفعل');s.problems[target].push(c.value);s.carStarted[target]=false;}s.pendingAttack={target,hazard:c.value,from:seat};
   }else if(c.type==='remedy'){
    if(c.id==='roll'){if(s.carStarted[seat]&&!s.problems[seat].length)throw fail('سيارتك منطلقة بالفعل');s.carStarted[seat]=true;s.problems[seat]=s.problems[seat].filter(x=>x!=='roll');}
    else if(c.id==='limitEnd'){if(!s.speedLimit[seat])throw fail('لا يوجد تحديد سرعة لإزالتها');s.speedLimit[seat]=false;}
    else if(c.id==='turbo')s.turboCharges[seat]=(s.turboCharges[seat]||0)+1;
    else if(c.id==='gearReverse')s.direction[seat]=-1;
    else if(c.id==='gearForward')s.direction[seat]=1;
    else{if(!s.problems[seat].includes(c.value))throw fail('لا يوجد عطل من هذا النوع لإصلاحه');s.problems[seat]=s.problems[seat].filter(x=>x!==c.value);s.carStarted[seat]=true;}
   }else if(c.type==='reverse'){s.turnDirection*=-1;}
   else if(c.type==='skip'){skipTurn=true;}
   else throw fail('نوع بطاقة ألف ميل غير مدعوم');
   priv.hand.splice(i,1);s.discard.push(c);s.drawn[seat]=false;
   if(c.type==='distance'&&s.miles[seat]===1000&&(s.direction[seat]||1)>0)return milleFinishRound(s,seat);
   s.turnSeat=milleNextSeat(s,seat,skipTurn?2:1);s.lastEvent={type:'cardPlayed',seat,target,card:c.name,cardType:c.type,miles:s.miles[seat]};return {played:true,target,turnSeat:s.turnSeat,miles:s.miles[seat],skipTurn};
  }
  throw fail('حركة ألف ميل غير معروفة');
 case 'scopa':
  if(a.type==='play'){const i=priv.hand.findIndex(x=>x.id===a.cardId);if(i<0)throw fail('هذه الورقة ليست في يدك');const card=priv.hand[i];const captureIds=Array.isArray(a.captureIds)?a.captureIds:[];if(new Set(captureIds).size!==captureIds.length)throw fail('لا تكرر الورقة نفسها في الالتقاط');const targets=captureIds.map(id=>s.tableCards.find(x=>x.id===id)).filter(Boolean);if(targets.length!==captureIds.length)throw fail('ورقة الالتقاط غير موجودة على الطاولة');const singles=s.tableCards.filter(x=>x.value===card.value);if(singles.length&&(targets.length!==1||!singles.some(x=>x.id===targets[0].id)))throw fail('يجب التقاط ورقة واحدة مطابقة للقيمة إن وُجدت');if(targets.length&&targets.reduce((n,x)=>n+x.value,0)!==card.value)throw fail('مجموع الأوراق الملتقطة لا يساوي قيمة ورقتك');if(!targets.length&&singles.length)throw fail('يجب التقاط ورقة مطابقة إن وُجدت');if(!targets.length&&!singles.length&&scopaHasCaptureSum(s.tableCards,card.value))throw fail('يمكنك التقاط مجموعة أوراق مجموعها يساوي قيمة ورقتك؛ اخترها قبل اللعب دون التقاط');s.tableCards=s.tableCards.filter(x=>!targets.some(t=>t.id===x.id));priv.hand.splice(i,1);if(targets.length){s.captured[seat].push(card,...targets);s.lastCaptureSeat=seat;if(!s.tableCards.length&&s.players.some(p=>(s.private[p.seat].hand||[]).length>0))s.scopas[seat]++;}else s.tableCards.push(card);
   if(s.players.every(p=>(s.private[p.seat].hand||[]).length===0)){if(s.deck.length){for(const p of s.players)s.private[p.seat].hand=[];const cardsPerPlayer=Math.min(3,Math.floor(s.deck.length/s.players.length));for(let k=0;k<cardsPerPlayer;k++)for(const p of s.players)s.private[p.seat].hand.push(s.deck.pop());s.turnSeat=nextSeat(s,seat);}else{if(s.lastCaptureSeat!==null)s.captured[s.lastCaptureSeat].push(...s.tableCards);s.tableCards=[];const rows=s.players.map(p=>({seat:p.seat,cards:s.captured[p.seat]}));const award=(seats)=>{if(seats.length===1)s.scores[seats[0]]++;};award(rows.filter(x=>x.cards.length===Math.max(...rows.map(y=>y.cards.length))).map(x=>x.seat));const coins=rows.map(x=>({seat:x.seat,n:x.cards.filter(c=>c.suit==='coins').length}));award(coins.filter(x=>x.n===Math.max(...coins.map(y=>y.n))).map(x=>x.seat));const seven=rows.filter(x=>x.cards.some(c=>c.suit==='coins'&&c.value===7)).map(x=>x.seat);award(seven);const pv={1:16,2:12,3:13,4:14,5:15,6:18,7:21,8:10,9:10,10:10};const prim=rows.map(x=>({seat:x.seat,n:['coins','cups','swords','clubs'].every(suit=>x.cards.some(c=>c.suit===suit))?['coins','cups','swords','clubs'].reduce((sum,suit)=>sum+Math.max(...x.cards.filter(c=>c.suit===suit).map(c=>pv[c.value])),0):0}));award(prim.filter(x=>x.n===Math.max(...prim.map(y=>y.n))).map(x=>x.seat));for(const p of s.players)s.scores[p.seat]+=s.scopas[p.seat];const high=Math.max(...Object.values(s.scores));if(high>=s.target){s.phase='finished';s.winnerSeat=Number(Object.keys(s.scores).find(k=>s.scores[k]===high));}else{const d=scopaDeck();s.tableCards=d.splice(0,s.players.length===5?5:4);for(const p of s.players)s.private[p.seat].hand=[];for(const p of s.players)for(let k=0;k<3&&d.length;k++)s.private[p.seat].hand.push(d.pop());s.deck=d;s.captured=Object.fromEntries(s.players.map(p=>[p.seat,[]]));s.scopas=Object.fromEntries(s.players.map(p=>[p.seat,0]));s.lastCaptureSeat=null;s.round++;s.turnSeat=nextSeat(s,seat);}}}
   else s.turnSeat=nextSeat(s);return {played:true,captured:targets.length,scopa:s.scopas[seat]};}throw fail('حركة سكوبا غير معروفة');
 case 'cards':
  if(s.variant==='tarneeb'||s.variant==='trix'||s.variant==='hand'||s.variant==='pinochle'){
   if(s.variant==='tarneeb'&&s.phase==='bidding'){
    if(a.type==='bid'){
     if(!Number.isInteger(a.bid)||a.bid<7||a.bid>13||!['S','H','D','C'].includes(a.trump))throw fail('حدد مزايدة من 7 إلى 13 ونوع الحكم');
     if(s.highestBid&&a.bid<=s.highestBid.bid)throw fail('يجب أن تكون المزايدة أعلى من أعلى مزايدة حالية');
     s.highestBid={seat,bid:a.bid,trump:a.trump};s.consecutivePasses=0;
     s.contract={seat,bid:a.bid,team:s.players.findIndex(p=>p.seat===seat)%2};
     s.turnSeat=nextSeat(s,seat);
     return {bid:s.highestBid,auctionContinues:true,nextSeat:s.turnSeat};
    }
    if(a.type==='pass'){
     s.consecutivePasses=(s.consecutivePasses||0)+1;
     if(!s.highestBid&&s.consecutivePasses>=s.players.length){
      // If every player passes, redeal and rotate the opening bidder.
      const d=standardDeck();
      for(const p of s.players)s.private[p.seat].hand=d.splice(0,13);
      s.auctionStartSeat=nextSeat(s,s.auctionStartSeat??s.players[0].seat);
      s.turnSeat=s.auctionStartSeat;s.highestBid=null;s.contract=null;
      s.consecutivePasses=0;s.trumpSuit=null;s.trickScores=Object.fromEntries(s.players.map(p=>[p.seat,0]));
      s.roundTeamTricks={0:0,1:0};startTrick(s);
      return {passed:true,auctionComplete:false,redealt:true,nextSeat:s.turnSeat};
     }
     if(s.highestBid&&s.consecutivePasses>=s.players.length-1){
      s.trumpSuit=s.highestBid.trump;s.phase='playing';s.turnSeat=s.highestBid.seat;
      s.auctionResult={...s.highestBid,team:s.contract.team};
      return {passed:true,auctionComplete:true,contract:s.contract,trump:s.trumpSuit};
     }
     s.turnSeat=nextSeat(s,seat);
     return {passed:true,auctionComplete:false,nextSeat:s.turnSeat};
    }
    throw fail('يجب المزايدة أو تمرير الدور');
   }
   if(s.variant==='trix'&&s.phase==='contractSelect'&&a.type==='chooseContract'){if(seat!==s.kingdomSeat)throw fail('فقط صاحب المملكة يختار العقد',403);if(!['king','queens','diamonds','collections','trix'].includes(a.contract))throw fail('اختر عقداً صحيحاً');s.trixKingdoms=s.trixKingdoms||Object.fromEntries(s.players.map(p=>[p.seat,[]]));if((s.trixKingdoms[s.kingdomSeat]||[]).includes(a.contract))throw fail('هذا العقد لعبته سابقاً في مملكتك؛ اختر عقداً آخر');s.trixKingdoms[s.kingdomSeat].push(a.contract);s.trixContract=a.contract;s.phase='playing';s.turnSeat=s.kingdomSeat;s.trixCapturedCards=Object.fromEntries(s.players.map(p=>[p.seat,[]]));s.trixOrder=[];s.trixBoard={S:[],H:[],D:[],C:[]};s.trickScores=Object.fromEntries(s.players.map(p=>[p.seat,0]));startTrick(s);return {contract:a.contract,started:true};}
   if(s.variant==='trix'&&s.trixContract==='trix'&&s.phase==='playing'){
    const playable=c=>{const row=s.trixBoard[c.suit]||[];if(!row.length)return Number(c.value)===7;const vals=row.map(x=>Number(x.value));return Number(c.value)===Math.min(...vals)-1||Number(c.value)===Math.max(...vals)+1;};
    if(a.type==='pass'){if(priv.hand.some(playable))throw fail('لديك ورقة قابلة للعب ولا يمكنك التمرير');s.trixOrder.push({seat,position:null});s.turnSeat=nextTrixSeat(s,seat);if(s.players.every(p=>!s.private[p.seat].hand.length)){s.phase='roundReview';s.turnSeat=s.kingdomSeat;s.lastTrixResult={contract:'trix',order:[...s.trixOrder]};}return {passed:true};}
    if(a.type==='play'){const i=priv.hand.findIndex(c=>c.id===a.cardId);if(i<0)throw fail('هذه الورقة ليست في يدك');const card=priv.hand[i];if(!playable(card))throw fail('في عقد تركس ابدأ بالسبعة أو العب ورقة متصلة بتسلسل النوع');priv.hand.splice(i,1);s.trixBoard[card.suit].push(card);s.trixBoard[card.suit].sort((x,y)=>Number(x.value)-Number(y.value));if(!priv.hand.length&&!s.trixOrder.some(x=>x.seat===seat))s.trixOrder.push({seat,position:s.trixOrder.filter(x=>x.position!==null).length+1});s.turnSeat=nextTrixSeat(s,seat);if(s.players.every(p=>!s.private[p.seat].hand.length)){const order=[...s.trixOrder].filter(x=>x.position!==null).sort((x,y)=>x.position-y.position);for(const p of s.players){const item=order.find(x=>x.seat===p.seat);const pts=item?({1:200,2:150,3:100,4:50}[item.position]||0):0;s.scores[p.seat]=(s.scores[p.seat]||0)+pts;}s.phase='roundReview';s.turnSeat=s.kingdomSeat;s.lastTrixResult={contract:'trix',order,points:Object.fromEntries(s.players.map(p=>[p.seat,({1:200,2:150,3:100,4:50}[order.find(x=>x.seat===p.seat)?.position]||0)]))};}return {played:true,board:s.trixBoard};}
    throw fail('حركة تركس غير معروفة');
   }
   if(a.type==='play'){const i=priv.hand.findIndex(x=>x.id===a.cardId);if(i<0)throw fail('هذه الورقة ليست في يدك');if(s.phase==='bidding')throw fail('يجب تحديد المزايدة والحكم أولاً');const card=priv.hand[i];if(s.trick.length&&card.suit!==s.trickLeadSuit&&priv.hand.some(x=>x.suit===s.trickLeadSuit))throw fail('يجب اتباع نوع الورقة المفتوح إذا كان موجوداً في يدك');if(!s.trick.length)s.trickLeadSuit=card.suit;priv.hand.splice(i,1);s.trick.push({seat,card});if(s.trick.length===s.players.length)finishTrick(s);else s.turnSeat=nextSeat(s,seat);return {played:true,trickCount:s.trick.length};}
   if(a.type==='nextRound'&&s.phase==='roundReview'){
    if(s.variant==='trix'){
     const played=s.trixKingdoms||{};
     const current=(played[s.kingdomSeat]||[]).length;
     if(current>=5){
      const unfinished=s.players.filter(p=>(played[p.seat]||[]).length<5);
      if(!unfinished.length){s.phase='finished';s.trixKingdomComplete=true;s.winnerSeats=[...s.players].sort((a,b)=>(s.scores[b.seat]||0)-(s.scores[a.seat]||0)).filter((p,i,arr)=>(s.scores[p.seat]||0)===(s.scores[arr[0].seat]||0)).map(p=>p.seat);s.winnerSeat=s.winnerSeats.length===1?s.winnerSeats[0]:null;return {finished:true,kingdomComplete:true,winnerSeats:s.winnerSeats,scores:s.scores};}
      s.kingdomSeat=nextSeat(s,s.kingdomSeat);
      while((played[s.kingdomSeat]||[]).length>=5)s.kingdomSeat=nextSeat(s,s.kingdomSeat);
     }
    }
    if(s.variant==='hand'){
     const high=Math.max(...s.players.map(p=>Number(s.scores[p.seat])||0));
     if(high>=(s.target||11)){s.phase='finished';s.winnerSeats=s.players.filter(p=>Number(s.scores[p.seat])===high).map(p=>p.seat);s.winnerSeat=s.winnerSeats.length===1?s.winnerSeats[0]:null;s.draw=s.winnerSeats.length>1;s.lastEvent={type:'matchWon',scores:{...s.scores}};return {finished:true,winnerSeat:s.winnerSeat,winnerSeats:s.winnerSeats,scores:s.scores};}
    }
    if(s.variant==='tarneeb'||s.variant==='pinochle'){
     const points=s.variant==='tarneeb'?s.teamScores:s.teamTrickPoints;
     const teams=[...new Set(s.players.map((p,i)=>Number(s.teamOf?.[p.seat]??(i%2))))];
     const high=Math.max(...teams.map(t=>Number(points[t])||0));
     if(high>=(s.target||(s.variant==='pinochle'?100:11))){
      const winningTeams=teams.filter(t=>Number(points[t])===high);
      s.phase='finished';s.winnerTeam=winningTeams.length===1?winningTeams[0]:null;s.winnerSeats=s.players.filter((p,i)=>winningTeams.includes(Number(s.teamOf?.[p.seat]??(i%2)))).map(p=>p.seat);s.winnerSeat=s.winnerSeats[0]??null;s.draw=winningTeams.length>1;s.lastEvent={type:'matchWon',team:s.winnerTeam,points:{...points}};return {finished:true,winnerSeat:s.winnerSeat,winnerSeats:s.winnerSeats,winnerTeam:s.winnerTeam,scores:s.scores};
     }
    }
    s.round++;const d=s.variant==='pinochle'?pinochleDeck():standardDeck();for(const p of s.players)s.private[p.seat].hand=d.splice(0,s.variant==='pinochle'?12:13);s.trickScores=Object.fromEntries(s.players.map(p=>[p.seat,0]));if(s.variant==='pinochle')s.teamTrickPoints={0:0,1:0};s.roundTeamTricks={0:0,1:0};s.trumpSuit=null;s.phase=s.variant==='tarneeb'?'bidding':s.variant==='trix'?'contractSelect':'playing';s.contract=null;s.highestBid=null;s.consecutivePasses=0;s.auctionStartSeat=s.players[0].seat;delete s.auctionResult;delete s.lastContractResult;delete s.lastTrixResult;if(s.variant==='trix'){s.trixContract=null;s.trixCapturedCards=Object.fromEntries(s.players.map(p=>[p.seat,[]]));s.trixOrder=[];s.trixBoard={S:[],H:[],D:[],C:[]};}startTrick(s);s.turnSeat=s.variant==='trix'?s.kingdomSeat:s.players[0].seat;return {round:s.round,kingdomSeat:s.kingdomSeat,contractsPlayed:s.variant==='trix'?(s.trixKingdoms[s.kingdomSeat]||[]).length:undefined};
   }
   throw fail('حركة الشدة غير معروفة');
  }
  if(s.variant==='concan'){
   if(a.type==='draw'){if(s.phase!=='draw'||!s.deck.length)throw fail('لا توجد ورقة للسحب');priv.hand.push(s.deck.pop());s.phase='discard';return {drawn:true};}
   if(a.type==='takeDiscard'){if(s.phase!=='draw'||!s.discard.length)throw fail('لا توجد ورقة مكشوفة');priv.hand.push(s.discard.pop());s.phase='discard';return {drawn:true};}
   if(a.type==='discard'){if(s.phase!=='discard')throw fail('اسحب أولاً');const i=priv.hand.findIndex(c=>c.id===a.cardId);if(i<0)throw fail('الورقة ليست في يدك');s.discard.push(priv.hand.splice(i,1)[0]);s.turnSeat=nextSeat(s,seat);s.phase='draw';return {discarded:true};}
   if(a.type==='declare'){
    if(s.phase!=='discard'||priv.hand.length!==8)throw fail('اسحب ورقة أولاً؛ إعلان الكونكان يحتاج ثماني أوراق قبل التخلص من واحدة');
    const groups=a.groups,discardCardId=a.discardCardId;
    if(!Array.isArray(groups)||!groups.length||groups.some(g=>!Array.isArray(g)||g.length<3))throw fail('قدّم مجموعات صحيحة من ثلاث أوراق أو أكثر');
    const ids=groups.flat();
    if(new Set(ids).size!==ids.length||ids.length!==7||ids.some(id=>!priv.hand.some(c=>c.id===id))||!priv.hand.some(c=>c.id===discardCardId)||ids.includes(discardCardId))throw fail('يجب تقسيم سبع أوراق إلى مجموعات والتخلص من الورقة الثامنة');
    const valid=groups.every(g=>{const cs=g.map(id=>priv.hand.find(c=>c.id===id));const sameRank=cs.every(c=>c.value===cs[0].value)&&new Set(cs.map(c=>c.suit)).size===cs.length;const sorted=cs.map(c=>Number(c.value)).sort((a,b)=>a-b);const sameSuit=cs.every(c=>c.suit===cs[0].suit)&&new Set(sorted).size===sorted.length&&sorted.every((v,i)=>i===0||v===sorted[i-1]+1);return sameRank||sameSuit;});
    if(!valid)throw fail('المجموعات ليست مجموعات متطابقة صحيحة أو تسلسلات متتابعة من النوع نفسه');
    s.discard.push(priv.hand.find(c=>c.id===discardCardId));priv.hand=priv.hand.filter(c=>!ids.includes(c.id)&&c.id!==discardCardId);s.phase='finished';s.winnerSeat=seat;return {won:true,discarded:discardCardId};
   }
   throw fail('حركة كونكان غير معروفة');
  }
  if(s.variant==='basra'){
   if(a.type!=='play')throw fail('حركة بسرة غير معروفة');
   const i=priv.hand.findIndex(c=>c.id===a.cardId);if(i<0)throw fail('الورقة ليست في يدك');
   const card=priv.hand[i],ids=Array.isArray(a.captureIds)?a.captureIds:[];
   const targets=ids.map(id=>s.tableCards.find(c=>c.id===id));
   if(targets.some(x=>!x)||new Set(ids).size!==ids.length)throw fail('اختيار الأوراق غير صحيح');
   // A jack (11) sweeps every card on the table; the client does not need to
   // enumerate those cards, preventing a partial or accidental sweep.
   const captured=card.value===11&&s.tableCards.length?[...s.tableCards]:targets;
   if(card.value!==11){
    const total=captured.reduce((n,c)=>n+c.value,0);
    const exact=captured.length===1&&captured[0].value===card.value;
    const sum=captured.length>1&&total===card.value;
    if(captured.length&&!exact&&!sum)throw fail('الأوراق المختارة لا تطابق قيمة الورقة');
   } else if(ids.length&&ids.length!==s.tableCards.length) {
    throw fail('ولد البسرة يلتقط جميع أوراق الطاولة تلقائياً؛ اترك الاختيار فارغاً');
   }
   priv.hand.splice(i,1);
   if(captured.length){
    s.tableCards=card.value===11?s.tableCards.filter(c=>!captured.some(t=>t.id===c.id)):s.tableCards.filter(c=>!ids.includes(c.id));
    s.captured[seat].push(card,...captured);s.lastCaptureSeat=seat;
    // Award the sweep bonus only when the capture leaves no table cards.
    if(!s.tableCards.length)s.scores[seat]+=10;
   } else s.tableCards.push(card);
   if(s.players.every(p=>!s.private[p.seat].hand.length)){
    if(s.deck.length){for(const p of s.players)for(let k=0;k<4&&s.deck.length;k++)s.private[p.seat].hand.push(s.deck.pop());s.turnSeat=nextSeat(s,seat);}
    else{
     if(s.lastCaptureSeat!==null&&s.lastCaptureSeat!==undefined&&s.captured[s.lastCaptureSeat]&&s.tableCards.length){s.captured[s.lastCaptureSeat].push(...s.tableCards);s.tableCards=[];}
     s.phase='finished';const high=Math.max(...Object.values(s.scores));
     s.winnerSeats=Object.entries(s.scores).filter(([,score])=>score===high).map(([playerSeat])=>Number(playerSeat));
     s.winnerSeat=s.winnerSeats.length===1?s.winnerSeats[0]:null;s.draw=s.winnerSeats.length>1;
    }
   } else s.turnSeat=nextSeat(s,seat);
   return {played:true,captured:captured.length,swept:card.value===11&&captured.length>0};
  }
  throw fail('نوع الشدة غير مدعوم');
 case 'monopoly':
  if(s.phase==='review'&&!['mortgage','sellBuilding','declareBankrupt'].includes(a.type))throw fail('عالج الدين برهن العقارات أو بيع المباني أو أعلن الإفلاس');
  if(s.tradeOffer&&!['acceptTrade','rejectTrade','cancelTrade'].includes(a.type))throw fail('يوجد عرض التبادل مفتوح؛ احسمه أولاً');
  if(a.type==='offerTrade'){
   if(s.tradeOffer)throw fail('يوجد عرض تبادل مفتوح بالفعل');
   if(s.auction||s.pendingPurchase!==null)throw fail('أنه المزاد أو قرار شراء العقار قبل التبادل');
   const to=Number(a.to),target=s.players.find(p=>p.seat===to);
   if(!target||to===seat)throw fail('اختر لاعباً آخر على الطاولة');
   const cleanList=(value)=>{if(value===undefined)return [];if(!Array.isArray(value)||value.some(n=>!Number.isInteger(n)||n<0||n>=MONOPOLY_TILES.length)||new Set(value).size!==value.length)throw fail('قائمة العقارات غير صالحة');return value;};
   const give=cleanList(a.giveProperties),receive=cleanList(a.receiveProperties);
   const giveCash=a.giveCash===undefined?0:Number(a.giveCash),receiveCash=a.receiveCash===undefined?0:Number(a.receiveCash);
   if(!Number.isSafeInteger(giveCash)||!Number.isSafeInteger(receiveCash)||giveCash<0||receiveCash<0||giveCash>s.cash[seat]||receiveCash>s.cash[to])throw fail('مبالغ التبادل غير صالحة أو تتجاوز الرصيد');
   for(const tile of give){if(s.owners[tile]!==seat||s.mortgaged[tile])throw fail('لا يمكنك تقديم عقار لا تملكه أو عقاراً مرهوناً');if(monopolyGroup(tile).some(i=>(s.houses?.[i]||0)>0))throw fail('يجب بيع مباني المجموعة قبل تبادل عقاراتها');}
   for(const tile of receive){if(s.owners[tile]!==to||s.mortgaged[tile])throw fail('العقار المطلوب غير مملوك للاعب أو مرهون');if(monopolyGroup(tile).some(i=>(s.houses?.[i]||0)>0))throw fail('لا يمكن تبادل مجموعة تحتوي مباني');}
   if(!give.length&&!receive.length&&!giveCash&&!receiveCash)throw fail('يجب أن يتضمن العرض مالاً أو عقاراً');
   s.tradeOffer={from:seat,to,giveCash,receiveCash,giveProperties:give,receiveProperties:receive,createdAt:Date.now()};
   s.lastEvent={type:'tradeOffered',from:seat,to};return {offered:true,to};
  }
  if(a.type==='acceptTrade'||a.type==='rejectTrade'||a.type==='cancelTrade'){
   const offer=s.tradeOffer;if(!offer)throw fail('لا يوجد عرض تبادل مفتوح');
   if(a.type==='cancelTrade'&&seat!==offer.from)throw fail('فقط صاحب العرض يستطيع إلغاءه',403);
   if(a.type!=='cancelTrade'&&seat!==offer.to)throw fail('هذا العرض موجّه للاعب آخر',403);
   if(a.type==='acceptTrade'){
    if(s.cash[offer.from]<offer.giveCash||s.cash[offer.to]<offer.receiveCash)throw fail('تغيرت الأرصدة ولم تعد تكفي لتنفيذ التبادل');
    for(const tile of offer.giveProperties)if(s.owners[tile]!==offer.from)throw fail('تغيرت ملكية أحد العقارات المعروضة');
    for(const tile of offer.receiveProperties)if(s.owners[tile]!==offer.to)throw fail('تغيرت ملكية أحد العقارات المطلوبة');
    s.cash[offer.from]=s.cash[offer.from]-offer.giveCash+offer.receiveCash;
    s.cash[offer.to]=s.cash[offer.to]-offer.receiveCash+offer.giveCash;
    for(const tile of offer.giveProperties)s.owners[tile]=offer.to;
    for(const tile of offer.receiveProperties)s.owners[tile]=offer.from;
   }
   s.tradeOffer=null;s.lastEvent={type:a.type==='acceptTrade'?'tradeAccepted':a.type==='rejectTrade'?'tradeRejected':'tradeCancelled',from:offer.from,to:offer.to};
   return {trade:a.type==='acceptTrade'?'accepted':a.type==='rejectTrade'?'rejected':'cancelled'};
  }
  if(a.type==='declareBankrupt'){
   if(s.phase!=='review'||s.cash[seat]>=0)throw fail('لا يمكنك إعلان الإفلاس الآن');
   const creditor=Number.isInteger(s.debtCreditor)&&!s.bankrupt?.[s.debtCreditor]?s.debtCreditor:null;
   for(let tile=0;tile<40;tile++)if(s.owners[tile]===seat){if(creditor!==null)s.owners[tile]=creditor;else delete s.owners[tile];delete s.mortgaged[tile];delete s.houses[tile];}
   s.cash[seat]=0;s.bankrupt[seat]=true;s.tradeOffer=null;s.pendingPurchase=null;s.auction=null;
   const active=s.players.filter(p=>!s.bankrupt[p.seat]);
   if(active.length<=1){s.phase='finished';s.winnerSeat=active[0]?.seat??null;}else{s.phase='playing';s.turnSeat=nextSeat(s,seat);}
   s.lastEvent={type:'bankrupt',seat,creditor};return {bankrupt:true,creditor,winnerSeat:s.winnerSeat??null};
  }
  if(a.type==='roll'){if(s.tradeOffer)throw fail('احسم عرض التبادل المفتوح أولاً');if(s.auction)throw fail('أنهِ المزاد المفتوح أولاً');if(s.pendingPurchase!==null)throw fail('قرر شراء العقار أو رفضه أولاً');if(s.inJail[seat])throw fail('أنت في السجن؛ ادفع 50 دولاراً قبل رمي النرد في هذه النسخة');const d1=1+Math.floor(Math.random()*6),d2=1+Math.floor(Math.random()*6),roll=d1+d2,from=s.positions[seat],to=(from+roll)%40;if(to<from)s.cash[seat]+=200;s.positions[seat]=to;s.lastRoll=[d1,d2];const tile=MONOPOLY_TILES[to];let event={tile:to,name:tile[0],type:tile[1],roll};if(['prop','station','utility'].includes(tile[1])){if(s.owners[to]===undefined){s.pendingPurchase=to;event.purchasePrice=tile[2];}else if(s.owners[to]!==seat){const rent=monopolyRent(s,to,roll);s.cash[seat]-=rent;s.cash[s.owners[to]]+=rent;event.rent=rent;event.owner=s.owners[to];s.debtCreditor=s.cash[seat]<0?s.owners[to]:null;}}else if(tile[1]==='tax'){s.cash[seat]-=tile[2];event.tax=tile[2];if(s.cash[seat]<0)s.debtCreditor=null;}else if(tile[1]==='gotojail'){s.positions[seat]=10;s.inJail[seat]=true;event.jailed=true;}else if(tile[1]==='chance'||tile[1]==='community'){const cardEvent=monopolyDrawCard(s,seat,tile[1],roll);Object.assign(event,cardEvent);}s.lastEvent=event;if(s.cash[seat]<0){s.phase='review';event.bankruptPending=true;}else if(s.pendingPurchase===null)s.turnSeat=nextSeat(s);return event;}
  if(a.type==='buy'){const n=s.pendingPurchase;if(n===null||n===undefined)throw fail('لا يوجد عقار معروض للشراء');const price=MONOPOLY_TILES[n][2];if(s.cash[seat]<price)throw fail('رصيدك لا يكفي لشراء العقار');s.cash[seat]-=price;s.owners[n]=seat;s.pendingPurchase=null;s.lastEvent={type:'purchase',tile:n,price,buyer:seat};s.turnSeat=nextSeat(s);return {bought:n,price};}
  if(a.type==='decline'){if(s.pendingPurchase===null||s.pendingPurchase===undefined)throw fail('لا يوجد عقار معروض للشراء');const tile=s.pendingPurchase;s.pendingPurchase=null;s.auction={tile,highBid:0,highBidder:null,passed:[],startSeat:seat};s.lastEvent={type:'auctionStarted',tile};s.turnSeat=nextSeat(s,seat);return {declined:tile,auctionStarted:true,nextSeat:s.turnSeat};}
  if(a.type==='bid'){const q=s.auction;if(!q)throw fail('لا يوجد مزاد مفتوح');if(!Number.isInteger(a.amount)||a.amount<q.highBid+1||a.amount>s.cash[seat])throw fail('قيمة المزايدة غير صالحة أو تتجاوز رصيدك');q.highBid=a.amount;q.highBidder=seat;q.passed=[];s.lastEvent={type:'auctionBid',tile:q.tile,amount:a.amount,bidder:seat};s.turnSeat=nextSeat(s,seat);return {bid:a.amount,nextSeat:s.turnSeat};}
  if(a.type==='passAuction'){const q=s.auction;if(!q)throw fail('لا يوجد مزاد مفتوح');if(!q.passed.includes(seat))q.passed.push(seat);const eligible=s.players.filter(p=>p.seat!==q.highBidder);if(q.passed.length>=eligible.length){if(q.highBidder===null){s.lastEvent={type:'auctionUnsold',tile:q.tile};s.auction=null;s.turnSeat=nextSeat(s,seat);return {unsold:true};}s.cash[q.highBidder]-=q.highBid;s.owners[q.tile]=q.highBidder;s.lastEvent={type:'auctionWon',tile:q.tile,amount:q.highBid,buyer:q.highBidder};const result={sold:true,tile:q.tile,amount:q.highBid,buyer:q.highBidder};s.auction=null;s.turnSeat=nextSeat(s,seat);return result;}s.turnSeat=nextSeat(s,seat);while(q.passed.includes(s.turnSeat)||s.turnSeat===q.highBidder){s.turnSeat=nextSeat(s,s.turnSeat);}return {passed:true,nextSeat:s.turnSeat};}
  if(a.type==='mortgage'){const tile=Number(a.tile);if(!Number.isInteger(tile)||s.owners[tile]!==seat||s.mortgaged[tile])throw fail('لا تملك هذا العقار أو أنه مرهون بالفعل');if(!['prop','station','utility'].includes(MONOPOLY_TILES[tile]?.[1]))throw fail('هذا المربع لا يمكن رهنه');if(monopolyGroup(tile).some(i=>(s.houses?.[i]||0)>0))throw fail('يجب بيع جميع منازل وفنادق المجموعة قبل رهن أي عقار فيها');const value=Math.floor(MONOPOLY_TILES[tile][2]/2);s.mortgaged[tile]=true;s.cash[seat]+=value;s.lastEvent={type:'mortgage',tile,value,owner:seat};if(s.phase==='review'&&s.cash[seat]>=0){s.phase='playing';s.turnSeat=nextSeat(s,seat);s.debtCreditor=null;}return {mortgaged:true,value,debtCleared:s.phase==='playing'};}
  if(a.type==='unmortgage'){const tile=Number(a.tile);if(!Number.isInteger(tile)||s.owners[tile]!==seat||!s.mortgaged[tile])throw fail('هذا العقار ليس مرهوناً لك');const cost=Math.ceil(MONOPOLY_TILES[tile][2]*0.55);if(s.cash[seat]<cost)throw fail('رصيدك لا يكفي لفك الرهن');s.cash[seat]-=cost;delete s.mortgaged[tile];s.lastEvent={type:'unmortgage',tile,cost,owner:seat};return {unmortgaged:true,cost};}
  if(a.type==='build'){const tile=Number(a.tile);if(!Number.isInteger(tile)||s.owners[tile]!==seat||MONOPOLY_TILES[tile]?.[1]!=='prop')throw fail('اختر عقاراً سكنياً تملكه');const group=monopolyGroup(tile);if(!group.every(i=>s.owners[i]===seat))throw fail('يجب امتلاك جميع عقارات المجموعة قبل البناء');if(group.some(i=>s.mortgaged[i]))throw fail('فك رهن جميع عقارات المجموعة قبل البناء');const level=Number(s.houses[tile]||0),min=Math.min(...group.map(i=>Number(s.houses[i]||0)));if(level>=5)throw fail('هذا العقار يحتوي فندقاً بالفعل');if(level>min)throw fail('يجب البناء بالتساوي على جميع عقارات المجموعة');const cost=MONOPOLY_BUILD_COST[MONOPOLY_TILES[tile][3]];if(s.cash[seat]<cost)throw fail('رصيدك لا يكفي للبناء');const counts=monopolyBuildingCounts(s);if(level===4){if(counts.hotels>=12)throw fail('نفدت الفنادق من البنك');s.houses[tile]=5;}else{if(counts.houses>=32)throw fail('نفدت المنازل من البنك');s.houses[tile]=level+1;}s.cash[seat]-=cost;s.lastEvent={type:level===4?'hotelBuilt':'houseBuilt',tile,level:level+1,cost,owner:seat};return {built:level===4?'hotel':'house',tile,level:level+1,cost};}
  if(a.type==='sellBuilding'){const tile=Number(a.tile);if(!Number.isInteger(tile)||s.owners[tile]!==seat||MONOPOLY_TILES[tile]?.[1]!=='prop')throw fail('اختر عقاراً سكنياً تملكه');const group=monopolyGroup(tile),level=Number(s.houses[tile]||0),max=Math.max(...group.map(i=>Number(s.houses[i]||0)));if(level<=0)throw fail('لا توجد مبانٍ للبيع على هذا العقار');if(level<max)throw fail('يجب بيع المباني بالتساوي من أعلى مستوى في المجموعة');const cost=MONOPOLY_BUILD_COST[MONOPOLY_TILES[tile][3]],value=Math.floor(cost/2);s.houses[tile]=level===5?4:level-1;s.cash[seat]+=value;s.lastEvent={type:level===5?'hotelSold':'houseSold',tile,level:s.houses[tile],value,owner:seat};if(s.phase==='review'&&s.cash[seat]>=0){s.phase='playing';s.turnSeat=nextSeat(s,seat);s.debtCreditor=null;}return {sold:level===5?'hotel':'house',tile,level:s.houses[tile],value,debtCleared:s.phase==='playing'};}
  if(a.type==='useJailFree'){const cards=s.private[seat].jailFreeCards||[];if(!s.inJail[seat]||!cards.length)throw fail('لا تملك بطاقة خروج من السجن أو أنك لست في السجن');const card=cards.pop();const deckKey=card.deck==='chance'?'chanceDeck':'communityDeck';const returned={...card};delete returned.deck;s[deckKey].unshift(returned);s.private[seat].jailFree=cards.length;s.inJail[seat]=false;s.jailTurns[seat]=0;return {released:true,byCard:true};}
  if(a.type==='payJail'){if(!s.inJail[seat])throw fail('أنت لست في السجن');if(s.cash[seat]<50)throw fail('رصيدك لا يكفي');s.cash[seat]-=50;s.inJail[seat]=false;s.jailTurns[seat]=0;return {released:true};}
  throw fail('حركة الاحتكار غير معروفة');
 case 'snakes_ladders':
  if(a.type!=='roll')throw fail('حركة الثعابين والسلالم غير معروفة');
  {const roll=1+Math.floor(Math.random()*6),from=Number(s.positions[seat]||0),raw=from+roll;let to=raw,bounce=false;if(raw>s.target){to=s.target-(raw-s.target);bounce=true;}let event='move';if(!bounce&&s.snakes[to]){to=s.snakes[to];event='snake';}else if(!bounce&&s.ladders[to]){to=s.ladders[to];event='ladder';}s.positions[seat]=to;s.dice=roll;s.lastMove={seat,roll,from,to,event,at:Date.now()};if(to===s.target){s.phase='finished';s.winnerSeat=seat;}else s.turnSeat=nextSeat(s);return {roll,from,to,event,turnSeat:s.turnSeat,winnerSeat:s.winnerSeat??null};}
 case 'billiards':
  if(a.type!=='shoot')throw fail('حركة بلياردو غير معروفة');
  if(s.phase==='finished')throw fail('انتهت المباراة');
  if(!Number.isFinite(a.angle)||a.angle<0||a.angle>360||!Number.isFinite(a.power)||a.power<0.02||a.power>1)throw fail('بيانات الضربة غير صحيحة؛ الاتجاه من 0 إلى 360 والقوة من 0.02 إلى 1');
  if(!Array.isArray(s.balls)||!s.balls.some(b=>b.number===0))throw fail('حالة الطاولة غير صالحة');
  const cue=s.balls.find(b=>b.number===0);if(cue.pocketed)throw fail('الكرة البيضاء غير موجودة على الطاولة');
  cue.vx=Math.cos(a.angle*Math.PI/180)*a.power*1.15;cue.vy=Math.sin(a.angle*Math.PI/180)*a.power*1.15;
  const sim=simulatePoolShot(s.balls);s.balls=sim.balls;s.pocketed.push(...sim.pocketed.map(number=>({number,by:seat,at:Date.now()})));
  const ownGroup=s.groups[poolTeam(s,seat)];const objectPots=sim.pocketed.filter(n=>n>0&&n!==8);
  let foul=sim.pocketed.includes(0)||(!sim.firstContact)||sim.firstContact===8&&s.balls.some(b=>b.number!==8&&b.number!==0&&!b.pocketed);
  if(!foul&&!ownGroup&&objectPots.length){const first=objectPots[0];s.groups[poolTeam(s,seat)]=first<=7?'solids':'stripes';s.groups[poolTeam(s,nextSeat(s,seat))]=first<=7?'stripes':'solids';}
  const eightDown=sim.pocketed.includes(8);const remaining=s.balls.filter(b=>!b.pocketed&&b.number!==0&&b.number!==8);
  const ownRemaining=ownGroup?s.balls.filter(b=>!b.pocketed&&b.number!==0&&(ownGroup==='solids'?b.number<=7:b.number>=9&&b.number<=15)):remaining;
  if(eightDown){const legalEight=ownGroup&&ownRemaining.length===0&&!foul;s.phase='finished';s.winnerSeat=legalEight?seat:nextSeat(s,seat);s.loserSeat=legalEight?nextSeat(s,seat):seat;}
  else if(foul){s.foulCount++;s.turnSeat=nextSeat(s,seat);const white=s.balls.find(b=>b.number===0);white.x=0.25;white.y=0.5;white.vx=white.vy=0;white.pocketed=false;}
  else if(objectPots.length){s.turnSeat=seat;}
  else s.turnSeat=nextSeat(s,seat);
  if(s.phase!=='finished')s.phase='playing';
  const shot={seat,angle:((a.angle%360)+360)%360,power:a.power,at:Date.now(),shotId:crypto.randomUUID(),pocketed:sim.pocketed,foul,firstContact:sim.firstContact};s.shots.push(shot);
  return {shot,balls:s.balls,pocketed:sim.pocketed,foul,firstContact:sim.firstContact,turnSeat:s.turnSeat,winnerSeat:s.winnerSeat??null,groups:s.groups};
 case 'battleship':
  if(a.type==='placeShips'){if(s.phase!=='placement')throw fail('مرحلة وضع السفن انتهت');if(priv.placed)throw fail('وضعت سفنك بالفعل');if(!Array.isArray(a.ships)||a.ships.length!==5)throw fail('يجب وضع خمس سفن');const occupied=new Set();for(const ship of a.ships){const {x,y,length,orientation}=ship;if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isInteger(length)||x<0||y<0||x>9||y>9||!['h','v'].includes(orientation)||x+(orientation==='h'?length-1:0)>9||y+(orientation==='v'?length-1:0)>9)throw fail('موقع السفينة غير صحيح');const cells=Array.from({length},(_,k)=>({x:x+(orientation==='h'?k:0),y:y+(orientation==='v'?k:0)}));for(const cell of cells){for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const key=(cell.x+dx)+','+(cell.y+dy);if(occupied.has(key))throw fail('يجب ترك مربع فارغ بين السفن، حتى بشكل قطري');}}for(const cell of cells)occupied.add(cell.x+','+cell.y);}if(a.ships.map(x=>x.length).sort((x,y)=>y-x).join(',')!=='5,4,3,3,2')throw fail('أطوال السفن يجب أن تكون 5 و4 و3 و3 و2');priv.ships=a.ships.map(({x,y,length,orientation})=>({x,y,length,orientation}));priv.placed=true;if(s.players.every(p=>s.private[p.seat].placed))s.phase='battle';return {placed:true};}
  if(a.type==='fire'){if(s.phase!=='battle')throw fail('انتظر حتى يضع اللاعبان السفن');if(!Number.isInteger(a.x)||!Number.isInteger(a.y)||a.x<0||a.x>9||a.y<0||a.y>9)throw fail('المربع غير صحيح');const enemy=s.players.find(p=>p.seat!==seat),ep=s.private[enemy.seat];if(ep.hits.concat(ep.misses).some(c=>c.x===a.x&&c.y===a.y))throw fail('أطلقت على هذا المربع سابقاً');const hit=ep.ships.some(sh=>Array.from({length:sh.length},(_,k)=>({x:sh.x+(sh.orientation==='h'?k:0),y:sh.y+(sh.orientation==='v'?k:0)})).some(c=>c.x===a.x&&c.y===a.y));(hit?ep.hits:ep.misses).push({x:a.x,y:a.y});const sunkShip=hit?ep.ships.find(sh=>Array.from({length:sh.length},(_,k)=>({x:sh.x+(sh.orientation==='h'?k:0),y:sh.y+(sh.orientation==='v'?k:0)})).every(c=>ep.hits.some(h=>h.x===c.x&&h.y===c.y))):null;const sunk=ep.ships.every(sh=>Array.from({length:sh.length},(_,k)=>({x:sh.x+(sh.orientation==='h'?k:0),y:sh.y+(sh.orientation==='v'?k:0)})).every(c=>ep.hits.some(h=>h.x===c.x&&h.y===c.y)));const shot={seat,x:a.x,y:a.y,hit,sunkLength:sunkShip?.length||null,at:Date.now()};s.shotHistory.push(shot);if(sunk){s.phase='finished';s.winnerSeat=seat;}else s.turnSeat=enemy.seat;return {hit,sunk:!!sunkShip,sunkLength:sunkShip?.length||null,shot};}throw fail('حركة سفن المعارك غير معروفة');
 case 'millionaire':
  if(a.type==='answer'){if(s.phase!=='question'||!s.question)throw fail('لا يوجد سؤال مفتوح');if(s.eliminated?.[seat])throw fail('خرجت من المنافسة بعد إجابة غير صحيحة');if(s.answers[seat])throw fail('أجبت عن هذا السؤال بالفعل');if(!Number.isInteger(a.option)||a.option<0||a.option>3)throw fail('اختر إجابة من الخيارات الأربعة');const correct=a.option===s.question.correctOptionIndex;s.answers[seat]={correct,option:a.option};if(correct)s.scores[seat]=s.level*1000;else s.eliminated[seat]=true;const active=s.players.filter(p=>!s.eliminated[p.seat]);if(!active.length){s.phase='finished';}else if(active.every(p=>s.answers[p.seat]))s.phase='review';return {answered:true};}
  if(a.type==='nextQuestion'){
   if(s.phase!=='review'||!s.players.filter(p=>!s.eliminated[p.seat]).every(p=>s.answers[p.seat]))throw fail('انتظر إجابات اللاعبين الذين ما زالوا في المنافسة');
   const active=s.players.filter(p=>!s.eliminated[p.seat]);
   if(!active.length){s.phase='finished';return {finished:true};}
   if(s.level>=(s.maxLevel||15)){
    const best=Math.max(...active.map(p=>Number(s.scores[p.seat])||0));
    s.phase='finished';s.winnerSeats=active.filter(p=>Number(s.scores[p.seat])===best).map(p=>p.seat);s.winnerSeat=s.winnerSeats.length===1?s.winnerSeats[0]:null;s.draw=s.winnerSeats.length>1;s.lastEvent={type:'matchWon',level:s.level,scores:{...s.scores}};
    return {finished:true,winnerSeat:s.winnerSeat,winnerSeats:s.winnerSeats,scores:s.scores};
   }
   if(!question)throw fail('لا يتوفر سؤال جديد');s.level++;s.question=question;s.answers={};s.phase='question';return {next:true};
  }throw fail('حركة المليونير غير معروفة');
 default: throw fail('اللعبة غير مدعومة');
 }
}
module.exports={base,view,action,nextSeat,fail,shuffle,scoreFarkleDice,hasScoringDice};
