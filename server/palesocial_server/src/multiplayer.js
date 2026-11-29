'use strict';
const express=require('express');
const {z}=require('zod');
const {pool}=require('./db');
const engine=require('./game-engine');
const {driveBots}=require('./bot-driver');
const router=express.Router();
const ENABLED=new Set(['ludo','mille','farkle','scopa','uno','domino','cards','billiards','snakes','snakes_ladders','battleship','millionaire','survival','monopoly']);
async function question(exclude=[]){const q=await pool.query("SELECT id,prompt,options,correct_option_index AS \"correctOptionIndex\",category,explanation FROM question_bank WHERE language LIKE 'ar%' AND NOT(id=ANY($1::text[])) ORDER BY random() LIMIT 1",[exclude]);return q.rows[0]||null;}
// Public move notices carry speech only — never engine.view(), private hands, answers or drawn cards.
const MOVE_VERBS={start:'بدأ اللعبة',roll:'رمى النرد',move:'حرّك قطعة',chooseColor:'اختار اللون',shoot:'نفّذ ضربة',fire:'أطلق النار',placeShips:'وضع السفن',play:'لعب ورقة',draw:'سحب ورقة',takeDiscard:'أخذ ورقة مكشوفة',discard:'رمى ورقة',pass:'مرّر الدور',bid:'زايد',buy:'اشترى عقاراً',decline:'رفض الشراء',mortgage:'رهن عقاراً',build:'بنى',bank:'ثبّت نقاطه',select:'اختار نرداً',continue:'تابع رمياته',answer:'أجاب عن السؤال',nextQuestion:'انتقل إلى السؤال التالي',nextRound:'بدأ الجولة التالية',chooseCharacter:'اختار شخصيته',endTurn:'أنهى دوره',offerTrade:'عرض تبادل',acceptTrade:'قبل التبادل',rejectTrade:'رفض التبادل'};
function moveSpeech(state,players,actorId,actorName,type,result){const actor=actorName||players.find(p=>p.user_id===actorId)?.display_name||'لاعب';const verb=MOVE_VERBS[type]||'نفّذ حركة';let speech=actor+' '+verb;if(result?.announcement)speech=result.announcement;const roll=Number(state?.lastMove?.roll??result?.roll);if(!result?.announcement&&Number.isInteger(roll)&&roll>0)speech+=' ('+roll+')';if(state?.phase==='finished'){const winner=state.winnerSeat!=null?players.find(p=>Number(p.seat)===Number(state.winnerSeat))?.display_name:null;speech+=winner?' — فاز '+winner:' — انتهت اللعبة';}return speech;}
function emitMoveNotice(io,tableId,notice){if(io)io.to('table:'+tableId).emit('game:move-announced',notice);}
async function emitViews(io,tableId,state,players,version){if(!io)return;for(const p of players){if(!p.user_id||p.is_bot)continue;io.to('user:'+p.user_id).emit('game:private-state',{tableId,version,state:engine.view(state,p.seat)});}}
const cloneValue=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function spectatorState(s){
  const out={gameKey:s.gameKey,phase:s.phase,turnSeat:s.turnSeat??null,winnerSeat:s.winnerSeat??null,round:s.round??null,lastAnnouncement:s.lastAnnouncement??null};
  out.players=(s.players||[]).map(p=>({seat:p.seat,username:p.username||p.displayName||'لاعب',isBot:!!p.isBot}));
  for(const key of ['scores','pieces','colors','safeCells','sixStreak','lastRoll','dice','lastMove','positions','snakes','ladders','target','balls','pocketed','foulCount','groups','shots','mode','felt','orientation','tableLayout','line','roundResult','winnerSeats','draw','tableCards','hp','armor','energy','owners','mortgaged','houses','inJail','jailTurns','level','pendingPurchase','auction','tradeOffer','turnDirection','direction','played200','carStarted','miles','problems','speedLimit','safeties','availableSafety','hazard','drawn','remainingDice','turnScore','finalRoundSeat','boardEdition'])if(s[key]!==undefined)out[key]=cloneValue(s[key]);
  if(Array.isArray(s.discard))out.discard=[s.discard.at(-1)];
  if(Array.isArray(s.boneyard))out.boneyardCount=s.boneyard.length;
  if(Array.isArray(s.private)===false&&s.private&&typeof s.private==='object')out.privateCounts=Object.fromEntries(Object.entries(s.private).map(([seat,v])=>[seat,Array.isArray(v?.hand)?v.hand.length:0]));
  if(s.question)out.question={prompt:s.question.prompt,options:s.question.options,category:s.question.category};
  if(s.answers)out.answeredSeats=Object.keys(s.answers).map(Number);
  if(s.eliminated)out.eliminatedSeats=Object.entries(s.eliminated).filter(([,v])=>!!v).map(([seat])=>Number(seat));
  return out;
}
async function persistBotActions(c,tableId,driven,baseVersion,players){
  let version=baseVersion;
  for(const notice of driven.notices){
    version++;
    const speech=botSpeech(notice,driven.state,players||[]);
    await c.query('INSERT INTO game_events(table_id,actor_id,version,event_type,payload) VALUES($1,$2,$3,$4,$5)',[tableId,null,version,'multiplayer:bot-action',{type:notice.type,seat:notice.seat,name:notice.name,speech}]);
  }
  driven.state.version=version;
  return version;
}
function botSpeech(n,state,players){let speech=moveSpeech(state,players,n.userId,n.name,n.type,n.result);if(n.name&&!speech.includes(n.name))speech=n.name+' — '+speech;return speech;}
function shouldDriveBots(state){const botSeats=(state.players||[]).filter(p=>p.isBot).map(p=>Number(p.seat));if(!botSeats.length)return false;if(state.gameKey==='millionaire')return true;if(state.gameKey==='survival'&&state.phase==='characterSelect')return botSeats.some(seat=>state.characters?.[seat]===undefined);return botSeats.includes(Number(state.turnSeat));}
async function emitBotNotices(io,tableId,state,players,notices,baseVersion){let version=baseVersion;for(const n of notices){version++;emitMoveNotice(io,tableId,{tableId,version,type:n.type,actorId:n.userId,speech:botSpeech(n,state,players),phase:state.phase,turnSeat:state.turnSeat});}}
router.get('/:tableId/public-state',async(req,res)=>{const q=await pool.query('SELECT t.id,t.game_key,t.visibility,t.status,t.version,t.state FROM tables_game t WHERE t.id=$1',[req.params.tableId]);if(!q.rowCount||q.rows[0].visibility!=='public'||!q.rows[0].state?.engine)return res.status(404).json({error:'المشاهدة غير متاحة لهذه الطاولة'});const s=q.rows[0].state;res.json({tableId:q.rows[0].id,gameKey:q.rows[0].game_key,version:Number(q.rows[0].version),status:q.rows[0].status,phase:s.phase,turnSeat:s.turnSeat??null,winnerSeat:s.winnerSeat??null,players:(s.players||[]).map(p=>({seat:p.seat,username:p.username||p.displayName||'لاعب',isBot:!!p.isBot})),state:spectatorState(s)});});
router.get('/:tableId/state',async(req,res)=>{const q=await pool.query('SELECT t.game_key,t.status,t.state,t.version,p.seat FROM tables_game t JOIN table_players p ON p.table_id=t.id WHERE t.id=$1 AND p.user_id=$2',[req.params.tableId,req.user.id]);if(!q.rowCount)return res.status(404).json({error:'الطاولة غير موجودة أو لست عضواً فيها'});if(!q.rows[0].state?.engine)return res.status(409).json({error:'لم يبدأ محرك اللعب الجماعي لهذه الطاولة بعد'});res.json({gameKey:q.rows[0].game_key,status:q.rows[0].status,version:Number(q.rows[0].version),state:engine.view(q.rows[0].state,q.rows[0].seat)});});
// Pollable bot speech for native clients that do not maintain a Socket.IO room.
// Every robot move was already played through engine.action() and persisted with
// its Arabic spoken notice; this endpoint only replays those notices to a member.
router.get('/:tableId/notices',async(req,res)=>{
  const since=Math.max(0,Number.parseInt(req.query.since,10)||0);
  const member=await pool.query('SELECT 1 FROM table_players WHERE table_id=$1 AND user_id=$2',[req.params.tableId,req.user.id]);
  if(!member.rowCount)return res.status(403).json({error:'لست عضواً في هذه الطاولة'});
  const q=await pool.query("SELECT version,payload FROM game_events WHERE table_id=$1 AND version>$2 AND event_type='multiplayer:bot-action' ORDER BY version ASC LIMIT 50",[req.params.tableId,since]);
  const notices=q.rows.map(r=>({version:Number(r.version),type:String(r.payload?.type||''),seat:r.payload?.seat??null,name:String(r.payload?.name||''),speech:String(r.payload?.speech||'')}));
  res.json({notices});
});
const START_OPTIONS=z.object({options:z.record(z.any()).default({})}).default({});
function billiardsStartOptions(options){const mode=String(options.billiardsMode||options.mode||'8ball');const allowedModes=new Set(['8ball','9ball','10ball','straight','blackball']);const felt=String(options.billiardsFelt||options.felt||'#08734f');const orientation=String(options.billiardsOrientation||options.orientation||'landscape');return {billiardsMode:allowedModes.has(mode)?mode:'8ball',billiardsFelt:/^#[0-9a-f]{6}$/i.test(felt)?felt:'#08734f',billiardsOrientation:['landscape','portrait'].includes(orientation)?orientation:'landscape'};}
router.post('/:tableId/start',async(req,res)=>{
 const sv=START_OPTIONS.safeParse(req.body||{});
 if(!sv.success)return res.status(400).json({error:'خيارات بدء اللعبة غير صحيحة'});
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const t=await c.query('SELECT * FROM tables_game WHERE id=$1 FOR UPDATE',[req.params.tableId]);
  if(!t.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'الطاولة غير موجودة'});}
  if(t.rows[0].owner_id!==req.user.id){await c.query('ROLLBACK');return res.status(403).json({error:'مالك الطاولة فقط يبدأ اللعبة'});}
  if(!ENABLED.has(t.rows[0].game_key)){await c.query('ROLLBACK');return res.status(400).json({error:'محرك هذه اللعبة غير مفعّل'});}
  if(t.rows[0].status!=='waiting'){await c.query('ROLLBACK');return res.status(409).json({error:'اللعبة بدأت بالفعل أو انتهت'});}
  let ps=await c.query('SELECT p.seat,p.user_id,p.display_name,p.is_bot,u.username FROM table_players p LEFT JOIN users u ON u.id=p.user_id WHERE p.table_id=$1 ORDER BY p.seat',[req.params.tableId]);
  let participants=ps.rows;
  // A host playing alone can still start immediately: add one robot seat on games
  // that support bots instead of blocking the start with a 409.
  const AUTO_BOT_GAMES=new Set(['ludo','mille','farkle','domino','scopa','survival','cards','snakes','snakes_ladders','uno','monopoly','billiards']);
  if(participants.length<2&&AUTO_BOT_GAMES.has(t.rows[0].game_key)&&Number(t.rows[0].max_players)>1){
    const occupied=new Set(participants.map(p=>Number(p.seat)));
    let seat=0;while(occupied.has(seat))seat++;
    if(seat<Number(t.rows[0].max_players)){
      await c.query('INSERT INTO table_players(table_id,user_id,seat,team,is_bot,display_name,bot_voice) VALUES($1,NULL,$2,$3,true,$4,$5)',[req.params.tableId,seat,0,'ريبوت','ar-1']);
      ps=await c.query('SELECT p.seat,p.user_id,p.display_name,p.is_bot,u.username FROM table_players p LEFT JOIN users u ON u.id=p.user_id WHERE p.table_id=$1 ORDER BY p.seat',[req.params.tableId]);
      participants=ps.rows;
    }
  }
  const humans=participants.filter(p=>!p.is_bot&&p.user_id);
  if(!humans.length||(participants.length<2&&t.rows[0].game_key!=='millionaire')){await c.query('ROLLBACK');return res.status(409).json({error:'يلزم لاعب حقيقي واحد على الأقل وريبوت أو لاعب ثانٍ لبدء اللعبة؛ أضف ريبوت أو ادعُ لاعباً آخر.'});}
  const settings={...(t.rows[0].state?.settings||{}),...(sv.data.options||{})};
  if(t.rows[0].game_key==='billiards')Object.assign(settings,billiardsStartOptions(settings));
  if(t.rows[0].game_key==='cards'){
   const variant=String(settings.cardVariant||'').toLowerCase();
   if(['tarneeb','trix','hand','pinochle'].includes(variant)&&participants.length<4){
    if(participants.length===2)settings.cardVariant='concan';
    else{await c.query('ROLLBACK');return res.status(409).json({error:'هذا النوع من الشدة يحتاج أربعة مقاعد؛ اختر كونكان أو بسرة للعب بلاعبين.'});}
   }
  }
  let state=engine.base(t.rows[0].game_key,participants,settings);
  if(t.rows[0].game_key==='millionaire'){
   const q=await question();
   if(!q){await c.query('ROLLBACK');return res.status(503).json({error:'بنك أسئلة المليونير غير جاهز؛ شغّل استيراد الأسئلة أولاً'});}
   state.question=q;state.answers={};state.usedQuestionIds=[q.id];
  }
  const baseVersion=Number(t.rows[0].version)+1;
  state.version=baseVersion;
  let notices=[];
  const botSeats=(participants||[]).filter(p=>p.is_bot).map(p=>Number(p.seat));
  if(shouldDriveBots(state)){
   const driven=driveBots(state,18);
   state=driven.state;notices=driven.notices;
  }
  const version=await persistBotActions(c,req.params.tableId,{state,notices},baseVersion,participants);
  const status=state.phase==='finished'?'finished':'playing';
  await c.query("UPDATE tables_game SET state=$1,version=$2,status=$3 WHERE id=$4",[state,version,status,req.params.tableId]);
  await c.query('INSERT INTO game_events(table_id,actor_id,version,event_type,payload) VALUES($1,$2,$3,$4,$5)',[req.params.tableId,req.user.id,baseVersion,'multiplayer:start',{gameKey:t.rows[0].game_key,botSeats}]);
  await c.query('COMMIT');
  const io=req.app.get('io');
  await emitViews(io,req.params.tableId,state,participants,version);
  emitMoveNotice(io,req.params.tableId,{tableId:req.params.tableId,version:baseVersion,type:'start',actorId:req.user.id,speech:moveSpeech(state,participants,req.user.id,req.user.username,'start'),phase:state.phase,turnSeat:state.turnSeat});
  await emitBotNotices(io,req.params.tableId,state,participants,notices,baseVersion);
  const self=participants.find(p=>p.user_id===req.user.id);
  res.json({ok:true,version,state:engine.view(state,self?.seat)});
 }catch(e){await c.query('ROLLBACK');res.status(e.status||500).json({error:e.status?e.message:'تعذر بدء اللعبة'});}finally{c.release();}
});
router.post('/:tableId/action',async(req,res)=>{
 const v=z.object({expectedVersion:z.number().int().nonnegative(),action:z.object({type:z.string().min(2).max(32)}).passthrough()}).safeParse(req.body);
 if(!v.success)return res.status(400).json({error:'الحركة غير صحيحة'});
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const t=await c.query('SELECT * FROM tables_game WHERE id=$1 FOR UPDATE',[req.params.tableId]);
  if(!t.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'الطاولة غير موجودة'});}
  if(t.rows[0].status!=='playing'){await c.query('ROLLBACK');return res.status(409).json({error:'اللعبة ليست قيد التشغيل'});}
  if(Number(t.rows[0].version)!==v.data.expectedVersion){await c.query('ROLLBACK');return res.status(409).json({error:'تغيرت حالة اللعبة؛ حدّث الشاشة وحاول مرة أخرى'});}
  const ps=await c.query('SELECT p.seat,p.user_id,p.display_name,p.is_bot,u.username FROM table_players p LEFT JOIN users u ON u.id=p.user_id WHERE p.table_id=$1 ORDER BY p.seat',[req.params.tableId]);
  const me=ps.rows.find(p=>p.user_id===req.user.id&&!p.is_bot);
  if(!me){await c.query('ROLLBACK');return res.status(403).json({error:'لست لاعباً في هذه الطاولة'});}
  if(t.rows[0].game_key==='millionaire'&&v.data.action.type==='nextQuestion'){
   const activePlayers=ps.rows.filter(p=>!p.is_bot&&p.user_id&&!t.rows[0].state.eliminated?.[p.seat]).sort((a,b)=>Number(a.seat)-Number(b.seat));
   const ownerStillActive=activePlayers.some(p=>p.user_id===t.rows[0].owner_id);
   const nextQuestionLeader=ownerStillActive?t.rows[0].owner_id:activePlayers[0]?.user_id;
   if(nextQuestionLeader!==req.user.id){await c.query('ROLLBACK');return res.status(403).json({error:ownerStillActive?'مالك الطاولة فقط ينتقل إلى السؤال التالي':'بعد خروج مالك الطاولة، ينتقل التحكم إلى أول لاعب ما زال في المنافسة'});}
  }
  let nextQuestion=null;
  if(t.rows[0].game_key==='millionaire'&&v.data.action.type==='nextQuestion'){
   const used=[...(Array.isArray(t.rows[0].state.usedQuestionIds)?t.rows[0].state.usedQuestionIds:[]),t.rows[0].state.question?.id].filter(Boolean);
   nextQuestion=await question(used);
   if(nextQuestion)t.rows[0].state.usedQuestionIds=used;
  }
  let state=t.rows[0].state;
  const result=engine.action(state,Number(me.seat),req.user.id,v.data.action,nextQuestion);
  const baseVersion=Number(t.rows[0].version)+1;
  state.version=baseVersion;
  let notices=[];
  const botTurn=(state.players||[]).some(p=>p.isBot&&Number(p.seat)===Number(state.turnSeat));
  if(shouldDriveBots(state)){
   const driven=driveBots(state,18,{questionFor:(action)=>action.type==='nextQuestion'?nextQuestion:undefined});
   state=driven.state;notices=driven.notices;
  }
  const version=await persistBotActions(c,req.params.tableId,{state,notices},baseVersion,ps.rows);
  const status=state.phase==='finished'?'finished':'playing';
  await c.query('UPDATE tables_game SET state=$1,version=$2,status=$3 WHERE id=$4',[state,version,status,req.params.tableId]);
  const safePayload={type:v.data.action.type};
  await c.query('INSERT INTO game_events(table_id,actor_id,version,event_type,payload) VALUES($1,$2,$3,$4,$5)',[req.params.tableId,req.user.id,baseVersion,'multiplayer:action',safePayload]);
  await c.query('COMMIT');
  const io=req.app.get('io');
  await emitViews(io,req.params.tableId,state,ps.rows,version);
  emitMoveNotice(io,req.params.tableId,{tableId:req.params.tableId,version:baseVersion,type:v.data.action.type,actorId:req.user.id,speech:moveSpeech(state,ps.rows,req.user.id,req.user.username,v.data.action.type,result),phase:state.phase,turnSeat:state.turnSeat});
  await emitBotNotices(io,req.params.tableId,state,ps.rows,notices,baseVersion);
  res.json({ok:true,version,result,state:engine.view(state,me.seat)});
 }catch(e){await c.query('ROLLBACK');res.status(e.status||500).json({error:e.status?e.message:'تعذر تنفيذ الحركة'});}finally{c.release();}
});
module.exports=router;
