(function(){
'use strict';
const $=id=>document.getElementById(id);
const frame=$('gameFrame'),canvas=$('remoteCanvas'),ctx=canvas.getContext('2d');
const params=new URLSearchParams(location.search);
const MODES={online:'اللعب انلاين الكل — الجميع معاً',friends:'اللعب مع الأصدقاء — الأصدقاء فقط',bots:'مع الريبوتات'};
const BOT_PERSONAS=[
  {name:'ليلى',gender:'female',rate:1.02,pitch:1.08,style:'هادئة وواثقة',phrases:['الطريق أمامنا هادئ، خذ نفساً عميقاً.','أنا ليلى، سأراقب الشارع من جهة اليمين.','ممتاز، أنت تقود بثبات.']},
  {name:'فارس',gender:'male',rate:.94,pitch:.86,style:'سريع وحماسي',phrases:['يتحرك! لوّح يميناً الآن!','أنا فارس، عندي عين على المطاردين.','لا تتوقف، خلينا نكمل الانطلاق!']},
  {name:'نور',gender:'female',rate:1.0,pitch:1.04,style:'عملية ومرتبة',phrases:['السرعة داخل الحد المسموح.','أنا نور، سأذكّرك بالأهداف.','أنجزنا المهمة، أحسنت.']},
  {name:'سلطان',gender:'male',rate:.9,pitch:.76,style:'عميق وهادئ',phrases:['المطاردة بدأت، ابقَ هادئاً.','أنا سلطان، سأغطي ظهرك.','المدينة لا تغفر التهور.']}
];
const JOBS=['توصيل بيتزا','تاكسي','حافلة المدينة','سحب السيارات','بريد المدينة','تنظيف الشوارع','إنقاذ المصابين','مطاردة المطلوبين','سباق الشوارع','تسليم البضائع'];
let apiBase=location.origin,token='',socket=null,room=null,activeMode=params.get('mode')||sessionStorage.getItem('ps_city_mode')||'bots';
let local={x:1200,y:1200,angle:0,vehicle:'مشي',speed:0,health:100,stars:0,cameraX:0,cameraY:0,zoom:1};
const CITY_STUN=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}];let remotes=new Map(),bots=[],currentBot='ليلى',currentJob='',voice={stream:null,peers:new Map(),muted:true,iceServers:CITY_STUN.slice()};
const settings={commentary:true,reader:true,players:true,volume:90,botsVisible:true};
let recognition=null,lastStateSent=0,ready=false,speechTimer=null,drawFrame=null;
if(window.speechSynthesis?.addEventListener)window.speechSynthesis.addEventListener('voiceschanged',()=>{/* next speak() picks the newly loaded Arabic voice */});

function say(text){$('statusLine').textContent=String(text);}
function announce(text){if(!settings.reader)return;const a=$('cityAnnouncer');a.textContent='';setTimeout(()=>{a.textContent=String(text)},30);}
const FEMALE_AR=/Zariyah|Salma|Fatima|Laila|Layla|Rana|Sana|Noura|Mariam|Amina|Reem|Joud|Yara|Siren|Lama|Rima|arc-network|arz-network|female/i;
const MALE_AR=/Hamed|Shakir|Rami|Hamdan|Bassel|Taim|Fahed|Faris|Sultan|ard-network|are-network|male/i;
function arabicVoice(gender='female'){
  const vs=window.speechSynthesis?.getVoices?.()||[];
  const ar=vs.filter(v=>/^ar([_-]|$)/i.test(v.lang)||/arabic|ar-xa/i.test(v.name));
  const score=v=>(/\(Natural\)/i.test(v.name)?100:0)+(/\bGoogle\b/i.test(v.name)?35:0)+(/Microsoft/i.test(v.name)?30:0)+(gender==='female'&&FEMALE_AR.test(v.name)?25:0)+(gender==='male'&&MALE_AR.test(v.name)?25:0)+(v.localService?4:0);
  return [...ar].sort((a,b)=>score(b)-score(a))[0]||ar[0]||vs[0]||null;
}
function speak(text,opts={}){
  if(!text||!window.speechSynthesis)return;
  const value=String(text);
  try{
    if(speechTimer){clearTimeout(speechTimer);speechTimer=null;}
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
  }catch(_){}
  const u=new SpeechSynthesisUtterance(value);
  u.lang='ar';u.rate=opts.rate||.95;u.pitch=opts.pitch||1;
  const v=opts.voice||arabicVoice(opts.gender||'female');if(v)u.voice=v;
  u.volume=Math.max(.6,Math.min(1,(settings.volume||90)/100));
  const done=()=>{
    if(speechTimer){clearTimeout(speechTimer);speechTimer=null;}
    try{window.speechSynthesis.resume()}catch(_){}
  };
  u.onend=done;u.onerror=done;
  const watchdog=setTimeout(()=>{
    done();
    try{window.speechSynthesis.cancel()}catch(_){}
  },Math.min(12000,Math.max(2500,value.length*90)));
  speechTimer=watchdog;
  window.speechSynthesis.speak(u);
}
function comment(text,opts){announce(text);say(text);if(settings.commentary)speak(text,opts);}
function alertOnly(text){announce(text);say(text);}
function botSpeak(bot,text){comment('تعليق '+bot.name+': '+text,{rate:bot.rate,pitch:bot.pitch,gender:bot.gender});}
function setPanel(id,show){$(id).classList.toggle('hidden',!show);}
function closePanels(){['settingsPanel','playersPanel','jobsPanel','assistantPanel'].forEach(id=>setPanel(id,false));}
function enterLandscapeFullscreen(){
  try{document.documentElement.requestFullscreen?.()||document.documentElement.webkitRequestFullscreen?.()}catch(_){}
  try{screen.orientation?.lock?.('landscape')?.catch?.(()=>{})}catch(_){}
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>setPanel(b.dataset.close,false));

async function resolveApi(){
  try{const cfg=await fetch('/palesocial-server.json',{cache:'no-store'}).then(r=>r.json());apiBase=(cfg.apiBase||location.origin).replace(/\/$/,'');
    if(cfg.socketPath)window.PS_CITY_SOCKET_PATH=cfg.socketPath;}catch(_){apiBase=location.origin;}
  token=sessionStorage.getItem('palesocial_session_token')||'';
  if(!token&&parent!==window){parent.postMessage({type:'city:token-request'},'*');}
}
window.addEventListener('message',e=>{
  const d=e.data;if(!d)return;
  if(d.type==='city:token'&&d.token){token=d.token;if(d.api)apiBase=String(d.api).replace(/\/$/,'');}
  if(d.type==='city:close'){try{parent.show?.('createPage')}catch(_){}}
  if(e.source!==frame.contentWindow)return;
  if(d.type==='city:ready'){ready=true;comment('ظلال المدينة جاهزة. '+MODES[activeMode]+'. اضغط ابدأ اللعبة للخروج من القائمة.');}
  if(d.type==='city:state'){
    local={...local,...d};
    const now=Date.now();
    if(socket?.connected&&room&&now-lastStateSent>90){lastStateSent=now;socket.emit('city:state',{roomId:room.id,x:d.x,y:d.y,angle:d.angle,vehicle:d.vehicle,role:d.role,health:d.health,stars:d.stars});}
    bots.forEach(b=>{b.x+=(local.x+Math.cos(b.seed)*260-b.x)*.012;b.y+=(local.y+Math.sin(b.seed)*260-b.y)*.012;});
  }
  if(d.type==='city:event')handleEngineEvent(d);
});

function handleEngineEvent(d){
  const translations={gunfire:'أطلقت النار',theft:'سرقت سيارة',copcartheft:'سرقت سيارة شرطة',runover:'صدمت شخصاً',speeding:'تجاوزت السرعة',wrongway:'سرت عكس الاتجاه',hitcop:'ضربت شرطياً',attack:'هاجمت شرطياً'};
  if(d.event==='weapon'){local.weapon=d.label;local.mag=d.mag;local.reserve=d.reserve;comment(d.text||('سلاحك '+d.label+'، '+d.mag+' طلقة في المخزن و'+d.reserve+' احتياطية'));}
  else if(['enter-car','exit-car','passenger','driver','need-car'].includes(d.event)){comment(d.text);if(d.event==='enter-car'||d.event==='exit-car')socket?.emit('city:action',{roomId:room?.id,type:d.event,payload:{text:d.text}});}
  else if(d.event==='shot'){socket?.emit('city:action',{roomId:room?.id,type:'shot',payload:{x:d.x,y:d.y}});}
  else if(d.event==='crime'){comment(translations[d.crime]||d.text||'حدث مخالفة');socket?.emit('city:action',{roomId:room?.id,type:'wanted',payload:{stars:d.stars}});}
  else if(d.event==='wanted'){comment(d.text);}
  else if(d.event==='assist'){comment(d.text);}
}

function renderPlayers(){
  const list=$('playerList');list.replaceChildren();
  const rows=[];
  if(local?.username)rows.push([local.username,'أنت — '+(local.role||'مشي')+' — '+local.vehicle]);
  remotes.forEach(p=>rows.push([p.username||'لاعب',(p.role?p.role+' — ':'')+(p.vehicle||'مشي')+(p.stars?' — '+p.stars+' نجوم':'')]));
  if(activeMode==='bots'||activeMode==='online'||!socket?.connected)bots.forEach(b=>rows.push([b.name,b.style+' — ريبوت']));
  if(!rows.length)rows.push(['لا يوجد لاعبون آخرون بعد','شارك رمز الغرفة مع أصدقائك']);
  rows.forEach(([name,info])=>{const d=document.createElement('div');d.className='person';const a=document.createElement('strong');a.textContent=name;const b=document.createElement('span');b.className='cs-badge';b.textContent=info;d.append(a,b);list.append(d);});
  $('roomInfo').textContent=room?('رمز الغرفة: '+room.id+' — '+MODES[activeMode]):(activeMode==='bots'?'غرفة محلية مع ريبوتات':'اللعب المحلي متاح الآن');
}
function renderBots(){
  const list=$('botList');list.replaceChildren();
  BOT_PERSONAS.forEach(b=>{
    const d=document.createElement('div');d.className='person';
    const a=document.createElement('strong');a.textContent=b.name+' — '+b.style;
    const btn=document.createElement('button');btn.type='button';btn.textContent='تحدث معه';btn.onclick=()=>{currentBot=b.name;botSpeak(b,'أنا '+b.name+'، '+b.style+'. قل لي ماذا تريد أن أفعل.');};
    d.append(a,btn);list.append(d);
  });
}
function renderJobs(){
  const list=$('jobList');list.replaceChildren();
  JOBS.forEach(j=>{const b=document.createElement('button');b.type='button';b.textContent=j;b.onclick=()=>{currentJob=j;$('jobStatus').textContent='العمل الحالي: '+j;comment('اخترت عمل '+j+'، سأبدأ التنفيذ.');setPanel('jobsPanel',false);};list.append(b);});
}
function selectMode(mode){
  activeMode=mode;sessionStorage.setItem('ps_city_mode',mode);
  $('startHint').textContent=mode==='friends'?'الأصدقاء المقبولون فقط هم من يستطيع الدخول إلى غرفتك.':mode==='online'?'غرفة عامة: أي لاعب مسجل يستطيع الانضمام والمشاركة.':'ريبوتات محلية بأسماء وأصوات وطرق كلام مختلفة.';
  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('primary',b.dataset.mode===mode));
  $('startGame').disabled=false;
  if(mode==='bots'||mode==='online')startBots();
  else if(botChatTimer){clearInterval(botChatTimer);botChatTimer=null;}
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.mode));

let botChatTimer=null;
function startBots(){
  bots=BOT_PERSONAS.map((b,i)=>({...b,x:1100+i*90,y:1250+i*70,seed:i*1.4}));
  renderPlayers();renderBots();
  if(botChatTimer)clearInterval(botChatTimer);
  botChatTimer=setInterval(()=>{if(!['bots','online'].includes(activeMode)||!settings.commentary)return;const b=bots[Math.floor(Math.random()*bots.length)];if(Math.random()<.45)botSpeak(b,b.phrases[Math.floor(Math.random()*b.phrases.length)]);},14000);
}
async function startSession(){
  closePanels();setPanel('startPanel',false);enterLandscapeFullscreen();
  if(activeMode==='bots'){startBots();comment('بدأت اللعبة مع الريبوتات. '+bots.map(b=>b.name).join('، '));return;}
  if(!token){comment('سجّل الدخول من المنصة أولاً لتفعيل اللعب الجماعي.');setPanel('startPanel',true);return;}
  try{
    const res=await fetch(apiBase+'/api/city/rooms',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({mode:activeMode})});
    if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'تعذر إنشاء الغرفة');
    room=await res.json();
    connectSocket();renderPlayers();
    if(activeMode==='friends')loadFriends();
    comment('بدأت الغرفة. '+MODES[activeMode]+'. رمز الغرفة '+room.id+(activeMode==='online'?'. الريبوتات موجودة مع اللاعبين الحقيقيين، والقتال متاح للجميع.':''));
  }catch(e){comment(e.message);setPanel('startPanel',true);}
}
async function loadFriends(){
  try{const res=await fetch(apiBase+'/api/social/friends',{headers:{Authorization:'Bearer '+token}});if(!res.ok)return;const rows=await res.json();const accepted=rows.filter(f=>f.status==='accepted');$('roomInfo').textContent='أصدقاؤك المقبولون: '+accepted.map(f=>f.username).join('، ');}catch(_){}
}
function connectSocket(){
  if(socket)socket.disconnect();
  if(!window.io){comment('عميل الاتصال الفوري غير متاح.');return;}
  socket=window.io(apiBase,{path:window.PS_CITY_SOCKET_PATH||'/socket.io',auth:{token},transports:['websocket','polling']});
  socket.on('connect',()=>{if(room)socket.emit('city:join',{roomId:room.id});if(room&&voice.stream)socket.emit('city:voice:join',{roomId:room.id});resumeCityAudio();say('متصل بالخادم.');});
  socket.on('connect_error',e=>say('تعذر الاتصال الفوري: '+e.message));
  socket.on('disconnect',()=>{voice.peers.forEach(e=>{if(e.restartTimer)clearTimeout(e.restartTimer);e.pc.close();});voice.peers.clear();document.querySelectorAll('audio[data-city-voice]').forEach(a=>{a.pause?.();a.srcObject=null;a.remove();});});
  socket.on('city:denied',d=>comment(d.reason||'لم يُسمح لك بالدخول.'));
  socket.on('city:players',list=>{list.forEach(p=>remotes.set(p.userId,p));renderPlayers();});
  socket.on('city:player-joined',p=>{remotes.set(p.userId,p);renderPlayers();comment('انضم '+p.username+' إلى المدينة');});
  socket.on('city:player-state',p=>{remotes.set(p.userId,{...remotes.get(p.userId),...p});});
  socket.on('city:player-left',p=>{remotes.delete(p.userId);renderPlayers();comment('غادر '+p.username+' المدينة');});
  socket.on('city:action',d=>handleRemoteAction(d));
  socket.on('city:voice:peers',list=>{list.forEach(p=>createVoicePeer(p,true));say('صوت الغرفة جاهز.');});
  socket.on('city:voice:peer-joined',p=>createVoicePeer(p,false));
  socket.on('city:voice:peer-left',p=>{const e=voice.peers.get(p?.socketId);if(e){if(e.restartTimer)clearTimeout(e.restartTimer);e.pc.close();voice.peers.delete(p.socketId);}document.getElementById('cityVoice-'+p?.socketId)?.remove();});
  socket.on('city:voice:signal',d=>handleVoiceSignal(d));
  socket.on('city:voice:denied',d=>comment(d.reason||'تعذر فتح صوت الغرفة.'));
}
function handleRemoteAction(d){
  if(d.type==='shot'){
    const dist=Math.hypot(Number(d.payload?.x||0)-local.x,Number(d.payload?.y||0)-local.y);
    if(dist<110){frame.contentWindow.postMessage({type:'city:command',command:'damage',amount:12},'*');comment(d.username+' أطلق النار قريباً منك');}
    else announce(d.username+' أطلق النار');
  }else if(d.type==='wanted'){announce(d.username+' أصبح مطلوباً بنجوم '+d.payload?.stars);}
  else if(d.type==='enter-car'){announce(d.username+' ركب سيارة');}
  else if(d.type==='exit-car'){announce(d.username+' ترك السيارة');}
  else if(d.type==='horn'){announce(d.username+' بوقّر');}
}

function resizeCanvas(){
  const r=frame.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.max(1,Math.round(r.width*dpr));canvas.height=Math.max(1,Math.round(r.height*dpr));
}
function drawLoop(){
  const r=frame.getBoundingClientRect(),dpr=canvas.width/Math.max(1,r.width);
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
  const scale=(r.width||800)/800,zoom=Number(local.zoom)||1;
  const paint=(p,color,label)=>{
    const x=(Number(p.x)-Number(local.cameraX||0))*zoom*scale;
    const y=(Number(p.y)-Number(local.cameraY||0))*zoom*scale;
    if(x<-40||y<-40||x>r.width+40||y>r.height+40)return;
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle=color;ctx.strokeStyle='#fff';ctx.lineWidth=2;
    if(/سيارة|car|taxi|police|bus/i.test(String(p.vehicle||''))){ctx.fillRect(-18,-10,36,20);ctx.strokeRect(-18,-10,36,20);}else{ctx.beginPath();ctx.arc(0,0,9,0,7);ctx.fill();ctx.stroke();}
    ctx.font='bold 12px system-ui';ctx.fillStyle='#fff';ctx.fillText(String(label||'لاعب'),-28,-16);ctx.restore();
  };
  remotes.forEach(p=>paint(p,p.vehicle==='مشي'?'#00e5d4':'#ffd166',p.username));
  if(settings.botsVisible&&(activeMode==='bots'||activeMode==='online'||!socket?.connected))bots.forEach(b=>paint(b,'#ff7ad9',b.name));
  drawFrame=requestAnimationFrame(drawLoop);
}
window.addEventListener('resize',resizeCanvas);resizeCanvas();drawLoop();

function resumeCityAudio(){try{window.parent?.PSAudio?.resumeContexts?.()}catch(_){}document.querySelectorAll('audio[data-city-voice]').forEach(a=>{a.muted=false;a.play?.().catch(()=>{});});}
document.addEventListener('pointerdown',resumeCityAudio,true);
document.addEventListener('keydown',resumeCityAudio,true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){resumeCityAudio();try{window.speechSynthesis?.resume?.()}catch(_){}}});
function clearCityVoiceRestartTimer(id){const entry=voice.peers.get(id);if(entry?.restartTimer){clearTimeout(entry.restartTimer);entry.restartTimer=null;}}
async function restartCityVoicePeer(id,forceOffer=false){
  const entry=voice.peers.get(id);if(!entry||entry.pc.signalingState==='closed'||!socket?.connected||entry.restarting)return;
  entry.restarting=true;
  try{
    entry.attempts=(entry.attempts||0)+1;
    if(entry.attempts>2){entry.pc.close();voice.peers.delete(id);comment('تعذر استقرار صوت أحد اللاعبين في الغرفة.');return;}
    if(typeof entry.pc.restartIce==='function')entry.pc.restartIce();
    if(entry.initiator||forceOffer){const offer=await entry.pc.createOffer({iceRestart:true});await entry.pc.setLocalDescription(offer);socket.emit('city:voice:signal',{roomId:room?.id,toSocketId:id,signal:{description:entry.pc.localDescription}});}
    else socket.emit('city:voice:signal',{roomId:room?.id,toSocketId:id,signal:{restart:true}});
  }catch(err){console.warn('City voice ICE restart failed',err);}
  finally{entry.restarting=false;}
}
function makePeer(peerId,initiator){
  const pc=new RTCPeerConnection({iceServers:voice.iceServers});
  const entry={pc,pending:[],username:peerId.username||'لاعب',initiator:!!initiator,attempts:0,restarting:false,restartTimer:null};voice.peers.set(peerId.socketId,entry);
  voice.stream?.getTracks().forEach(t=>pc.addTrack(t,voice.stream));
  pc.onicecandidate=e=>{if(e.candidate)socket?.emit('city:voice:signal',{roomId:room?.id,toSocketId:peerId.socketId,signal:{candidate:e.candidate}});};
  pc.ontrack=e=>{const stream=e.streams[0]||new MediaStream([e.track]);let a=document.getElementById('cityVoice-'+peerId.socketId);const same=a?.srcObject===stream&&!a.paused;if(!a){a=document.createElement('audio');a.id='cityVoice-'+peerId.socketId;a.autoplay=true;a.playsInline=true;a.muted=false;a.dataset.cityVoice='1';a.dataset.liveCall='1';a.setAttribute('aria-label','صوت '+entry.username);document.body.append(a);}a.muted=false;if(!same){a.srcObject=stream;window.parent?.PSAudio?.applyOutput?.(a)?.catch?.(()=>{});}a.play?.().catch(()=>{});};
  pc.oniceconnectionstatechange=()=>{
    if(pc.iceConnectionState==='connected'||pc.iceConnectionState==='completed'){clearCityVoiceRestartTimer(peerId.socketId);entry.attempts=0;return;}
    if(pc.iceConnectionState==='disconnected'){clearCityVoiceRestartTimer(peerId.socketId);entry.restartTimer=setTimeout(()=>{entry.restartTimer=null;if(voice.peers.get(peerId.socketId)===entry&&pc.iceConnectionState!=='connected')restartCityVoicePeer(peerId.socketId);},3500);}
    else if(pc.iceConnectionState==='failed'){clearCityVoiceRestartTimer(peerId.socketId);restartCityVoicePeer(peerId.socketId);}
  };
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='closed'&&voice.peers.get(peerId.socketId)===entry){clearCityVoiceRestartTimer(peerId.socketId);voice.peers.delete(peerId.socketId);}};
  if(initiator)pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>socket?.emit('city:voice:signal',{roomId:room?.id,toSocketId:peerId.socketId,signal:{description:pc.localDescription}})).catch(()=>{});
  return entry;
}
function createVoicePeer(peer,initiator){if(!peer?.socketId||voice.peers.has(peer.socketId))return;makePeer(peer,initiator);}
async function handleVoiceSignal(d){
  try{
    const s=d.signal||{};
    if(s.restart){await restartCityVoicePeer(d.from,true);return;}
    let e=voice.peers.get(d.from);if(s.description?.type==='offer'&&!e)e=makePeer({socketId:d.from,username:d.username},false);
    if(!e)return;
    if(s.description){await e.pc.setRemoteDescription(s.description);if(s.description.type==='offer'){for(const c of e.pending.splice(0)){try{await e.pc.addIceCandidate(c)}catch(_){}}const a=await e.pc.createAnswer();await e.pc.setLocalDescription(a);socket?.emit('city:voice:signal',{roomId:room?.id,toSocketId:d.from,signal:{description:e.pc.localDescription}});}}
    if(s.candidate){if(e.pc.remoteDescription)await e.pc.addIceCandidate(s.candidate);else e.pending.push(s.candidate);}
  }catch(err){console.warn('City voice signal failed',err);}
}
async function toggleMic(){
  if(voice.stream){socket?.emit('city:voice:leave',{roomId:room?.id});voice.stream.getTracks().forEach(t=>t.stop());voice.stream=null;voice.peers.forEach(e=>{if(e.restartTimer)clearTimeout(e.restartTimer);e.pc.close();});voice.peers.clear();document.querySelectorAll('audio[data-city-voice]').forEach(a=>{a.pause?.();a.srcObject=null;a.remove();});voice.muted=true;$('micBtn').setAttribute('aria-pressed','false');comment('أغلقت المايك');return;}
  if(activeMode==='bots'){
    if(recognition){try{recognition.stop()}catch(_){}recognition=null;$('micBtn').setAttribute('aria-pressed','false');comment('أوقفت الاستماع.');}
    else startBotListening();
    return;
  }
  if(!socket?.connected||!room){comment('افتح غرفة متصلة بالخادم قبل تشغيل المايك.');return;}
  try{
    voice.stream=window.parent?.PSAudio?.openMic?await window.parent.PSAudio.openMic():await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    voice.stream.getAudioTracks().forEach(t=>t.enabled=true);voice.muted=false;$('micBtn').setAttribute('aria-pressed','true');
    socket.emit('city:voice:join',{roomId:room.id});comment('المايك مفتوح، الجميع في الغرفة يسمعك.');
  }catch(e){comment('تعذر تشغيل المايك: '+e.message);}
}
function startBotListening(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){comment('هذا المتصفح لا يدعم الإملاء الصوتي؛ اكتب إلى الريبوت من لوحة الريبوت.');return;}
  if(recognition){try{recognition.stop()}catch(_){}recognition=null;}
  const r=new SR();recognition=r;r.lang='ar';r.interimResults=false;r.maxAlternatives=1;
  r.onresult=e=>{const text=String(e.results?.[0]?.[0]?.transcript||'').trim();if(text)askBot(text);};
  const end=()=>{if(recognition===r)recognition=null;$('micBtn').setAttribute('aria-pressed','false');};
  r.onend=end;r.onerror=()=>{say('تعذر الاستماع.');end();};
  try{r.start();$('micBtn').setAttribute('aria-pressed','true');comment('أنا أسمعك الآن، قل اسم الريبوت ثم طلبك.');}catch(_){end();}
}
function askBot(text){
  const bot=BOT_PERSONAS.find(b=>text.includes(b.name))||BOT_PERSONAS.find(b=>b.name===currentBot)||BOT_PERSONAS[0];
  const t=text.toLowerCase();let reply=bot.phrases[0];
  if(/سيارة|ركوب|سائق/.test(t))reply='ادخل السيارة من زر E أو قل لي «ادخل السيارة» وأنفّذها لك.';
  else if(/شرط|مطاردة|هرب/.test(t))reply='النجوم '+local.stars+'، ابتعد عن مركز الشرطة واستخدم الطرق الجانبية.';
  else if(/عمل|مهمة|وظيفة/.test(t))reply='العمل الحالي '+(currentJob||'لم تختر عملاً')+'. افتح الأعمال واختر ما تريد.';
  else if(/اسمك|من انت/.test(t))reply='أنا '+bot.name+'، '+bot.style+'.';
  botSpeak(bot,reply);
}
function commandToEngine(command,ms=500,name=''){
  const payload={type:'city:command',command,ms};
  if(typeof ms==='string'&&!name){payload.name=ms;payload.ms=0;}else payload.name=name;
  frame.contentWindow.postMessage(payload,'*');
}
function runAssistant(text){
  const t=String(text||'').toLowerCase();
  const log=$('assistantLog');log.textContent='الأمر: '+text;
  if(/ادخل|ركوب|سيارة/.test(t)&&!/تبديل|تعبئة/.test(t)){commandToEngine('enter-car');comment('سأدخل السيارة الآن.');}
  else if(/نار|أطلق|اطلق|fire/.test(t)){commandToEngine('fire',0);comment('سأطلق النار.');}
  else if(/بوق|horn/.test(t)){commandToEngine('horn');comment('سأضغط البوري.');}
  else if(/تعبئة|اعادة تعبئة|عبى|reload/.test(t)){commandToEngine('reload');comment('سأعبّئ المخزن الآن.');}
  else if(/مسدس/.test(t)){commandToEngine('weapon','pistol');}
  else if(/بارودة|بندقية/.test(t)){commandToEngine('weapon','shotgun');}
  else if(/رشاش خفيف|smg/.test(t)){commandToEngine('weapon','smg');}
  else if(/بندقية assault|rifle/.test(t)){commandToEngine('weapon','rifle');}
  else if(/قناص|sniper/.test(t)){commandToEngine('weapon','sniper');}
  else if(/رشاش ثقيل|machine/.test(t)){commandToEngine('weapon','machine');}
  else if(/بدل السلاح|سلاح تالي|تبديل السلاح|next-weapon/.test(t)){commandToEngine('next-weapon');}
  else if(/مسافر|راكب|passenger/.test(t)){commandToEngine('passenger');comment('سأجلس كمسافر في السيارة، ويمكنك العودة إلى مقعد السائق متى شئت.');}
  else if(/سائق|اقد/.test(t)){commandToEngine('driver');comment('سأعود إلى مقعد السائق.');}
  else if(/تقد|امش|تحرك/.test(t)){commandToEngine('up',1400);comment('سأتحرك للأمام.');}
  else if(/اهرب|مطاردة|فرار/.test(t)){commandToEngine('up',1600);commandToEngine('left',700);comment('سأهرب من المطاردة عبر الطرق الجانبية.');}
  else if(/اللاعب|منضم/.test(t)){setPanel('playersPanel',true);comment('هؤلاء اللاعبون المنضمون.');}
  else if(/عمل|وظيف|مهمة/.test(t)){setPanel('jobsPanel',true);comment('اختر العمل الذي تريد تنفيذه.');}
  else if(/حالة|وصف/.test(t)){comment('السرعة '+local.speed+' كم، الصحة '+local.health+'، المطلوبية '+local.stars+' نجوم، المركبة '+local.vehicle+'، السلاح '+(local.weapon||'مسدس')+'، المخزن '+(local.mag??17)+' من '+(local.reserve??100));}
  else if(/نفذ|اعمل عني|نفذ عني/.test(t)){if(!currentJob){setPanel('jobsPanel',true);comment('اختر عملاً أولاً.');}else{commandToEngine('enter-car');commandToEngine('up',2000);comment('سأنفّذ عمل '+currentJob+' وأقود السيارة عنك.');}}
  else askBot(text);
}

function cleanupCitySession(){
  if(botChatTimer){clearInterval(botChatTimer);botChatTimer=null;}
  if(recognition){try{recognition.stop()}catch(_){}recognition=null;}
  if(speechTimer){clearTimeout(speechTimer);speechTimer=null;}
  if(drawFrame!==null){cancelAnimationFrame(drawFrame);drawFrame=null;}
  try{window.speechSynthesis?.cancel?.()}catch(_){}
  voice.peers.forEach(e=>{if(e.restartTimer)clearTimeout(e.restartTimer);try{e.pc.close()}catch(_){}});
  voice.peers.clear();
  if(voice.stream){voice.stream.getTracks().forEach(t=>t.stop());voice.stream=null;}
  document.querySelectorAll('audio[data-city-voice]').forEach(a=>{a.pause?.();a.srcObject=null;a.remove();});
  if(socket&&room){try{socket.emit('city:leave',{roomId:room.id})}catch(_){}}
  try{socket?.disconnect?.()}catch(_){}
  socket=null;
}
function leaveCity(){cleanupCitySession();try{parent.postMessage({type:'city:close'},'*');parent.show?.('createPage')}catch(_){history.back()}}
function openGameMenu(){
  $('startTitle').textContent='خيارات اللعبة';
  closePanels();
  setPanel('startPanel',true);
  if(bots.length)renderPlayers();
  announce('خيارات اللعبة: اللعب مع الأصدقاء، الإعدادات، ابدأ اللعبة، ومغادرة اللعبة.');
}
$('startGame').onclick=startSession;
$('startSettings').onclick=()=>setPanel('settingsPanel',true);
$('startJobs').onclick=()=>setPanel('jobsPanel',true);
$('settingsBtn').onclick=openGameMenu;
$('playersBtn').onclick=()=>{renderPlayers();setPanel('playersPanel',true)};
$('jobsBtn').onclick=()=>{renderJobs();setPanel('jobsPanel',true)};
$('assistantBtn').onclick=()=>setPanel('assistantPanel',true);
$('fullscreenBtn').onclick=enterLandscapeFullscreen;
$('backToPlatform').onclick=leaveCity;
$('exitGame').onclick=leaveCity;
$('exitGameFixed').onclick=leaveCity;
$('micBtn').onclick=toggleMic;
$('commentaryToggle').onchange=e=>{settings.commentary=e.target.checked;if(settings.commentary)comment('التعليق الصوتي مفعّل.');else announce('التعليق الصوتي متوقف.');};
$('readerToggle').onchange=e=>{settings.reader=e.target.checked;announce(settings.reader?'قراءة الأحداث مفعّلة.':'قراءة الأحداث متوقفة.');};
$('playerVoicesToggle').onchange=e=>{settings.players=e.target.checked;window.parent?.PSAudio?.setPlayerSounds?.(settings.players);document.querySelectorAll('audio[data-city-voice]').forEach(a=>{a.muted=false;a.play?.().catch(()=>{});});};
$('volumeRange').oninput=e=>{settings.volume=Number(e.target.value);$('volumeValue').textContent=settings.volume+'%';};
$('botsVisibleToggle').onchange=e=>{settings.botsVisible=e.target.checked;};
$('assistantSend').onclick=()=>runAssistant($('assistantInput').value);
$('assistantInput').addEventListener('keydown',e=>{if(e.key==='Enter')runAssistant(e.target.value)});
document.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>runAssistant(b.dataset.command==='status'?'وصف الحالة':b.dataset.command));
$('joinFriendRoom').onclick=async()=>{
  const code=$('roomCode').value.trim();if(!code)return;
  try{const res=await fetch(apiBase+'/api/city/rooms/'+encodeURIComponent(code),{headers:{Authorization:'Bearer '+token}});if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'غرفة غير موجودة');room=await res.json();activeMode=room.mode;connectSocket();comment('انضممت إلى غرفة صديق: '+code);}catch(e){comment(e.message);}
};
window.addEventListener('beforeunload',cleanupCitySession);
(function init(){resolveApi().then(()=>{selectMode(activeMode);renderJobs();if(activeMode==='bots')startBots();});})();
})();
