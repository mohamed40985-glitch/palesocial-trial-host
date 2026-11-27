/* Palesocial audio engine: natural microphone voice by default, no voice shaping. */
(()=>{
'use strict';
const KEY_OUTPUT='ns_audio_output_id',KEY_PROCESS='ns_audio_process_voice',KEY_PLAYERS='ns_player_sounds_enabled';
// The old ns_audio_process flag enabled a destructive compressor/high-pass chain. Retire it.
try{localStorage.removeItem('ns_audio_process')}catch{}
const contexts=new Set();
const state={output:read(KEY_OUTPUT,''),process:read(KEY_PROCESS,false)===true,playerSounds:read(KEY_PLAYERS,true)!==false,autoInput:'',autoLabel:'',ringTimer:null,ringCtx:null,ringStopTimer:null};
function read(k,d){try{const raw=localStorage.getItem(k);return raw===null?d:JSON.parse(raw)}catch{return d}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
function enabled(){try{return JSON.parse(localStorage.getItem('ns_sounds_enabled')??'true')!==false}catch{return true}}
function playersEnabled(){return state.playerSounds!==false}
function applyPlayerMute(){
  const muted=!playersEnabled();
  document.querySelectorAll('audio[data-player-voice]:not([data-remote-call])').forEach(audio=>{
    audio.muted=muted;
    if(!muted)audio.play?.().catch(()=>{});
  });
  // Real WebRTC voices are never muted or reshaped by player/TTS sound settings.
  document.querySelectorAll('audio[data-remote-call]').forEach(audio=>{audio.muted=false;});
}
function setPlayerSounds(value){
  state.playerSounds=value!==false;
  write(KEY_PLAYERS,state.playerSounds);
  applyPlayerMute();
  return state.playerSounds;
}
async function deadline(promise,ms,fallback){
  return new Promise(resolve=>{
    let settled=false;
    const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value)};
    const timer=setTimeout(()=>finish(typeof fallback==='function'?fallback():fallback),ms);
    Promise.resolve(promise).then(finish,()=>finish(typeof fallback==='function'?fallback():fallback));
  });
}
function requestMic(constraints,ms){
  if(!navigator.mediaDevices?.getUserMedia)return Promise.reject(Error('هذا المتصفح لا يدعم الميكروفون.'));
  return new Promise((resolve,reject)=>{
    let settled=false;
    const timer=setTimeout(()=>{settled=true;reject(Error('انتهت مهلة فتح الميكروفون.'))},ms||8000);
    Promise.resolve(navigator.mediaDevices.getUserMedia(constraints)).then(stream=>{
      if(settled){try{stream?.getTracks?.().forEach(t=>t.stop())}catch{}}
      else{clearTimeout(timer);resolve(stream)}
    },error=>{if(!settled){clearTimeout(timer);reject(error)}});
  });
}
function stopStream(stream){try{stream?.getTracks?.().forEach(t=>t.stop())}catch{}}
function labelScore(label){
  const s=String(label||'').toLowerCase();
  if(!s||s==='default'||s==='communications'||s==='default - communications')return 1;
  let score=2;
  if(/headset|headphone|سماعة|مايك/.test(s))score+=10;
  if(/usb|type-c|type c/.test(s))score+=7;
  if(/teamtalk|shure|blue yeti|hyperx|logitech|razer/.test(s))score+=5;
  if(/built-in|internal|مدمج/.test(s))score+=2;
  if(/bluetooth/.test(s))score+=1;
  if(/webcam|camera|كاميرا/.test(s))score-=4;
  if(/virtual|loopback|slave|stereo mix/.test(s))score-=7;
  return Math.max(0,score);
}
function audioConstraints(deviceId,exact){
  // Default: pass the microphone as captured. The optional light echo mode never
  // enables compression, noise suppression or auto gain, which used to distort voices.
  const audio=state.process
    ? {echoCancellation:true,noiseSuppression:false,autoGainControl:false}
    : {echoCancellation:false,noiseSuppression:false,autoGainControl:false};
  if(deviceId)audio.deviceId=exact?{exact:deviceId}:{ideal:deviceId};
  return {audio};
}
async function inputDevices(){
  if(!navigator.mediaDevices?.enumerateDevices)return [];
  try{
    const rows=await deadline(navigator.mediaDevices.enumerateDevices(),2500,[]);
    return rows.filter(d=>d.kind==='audioinput'&&d.deviceId).map(d=>({deviceId:d.deviceId,label:String(d.label||''),score:labelScore(d.label)}));
  }catch{return []}
}
async function outputDevices(){
  if(!navigator.mediaDevices?.enumerateDevices)return [];
  try{
    const rows=await deadline(navigator.mediaDevices.enumerateDevices(),2500,[]);
    return rows.filter(d=>d.kind==='audiooutput'&&d.deviceId).map(d=>({deviceId:d.deviceId,label:String(d.label||'مخرج صوت')}));
  }catch{return []}
}
async function measure(stream,ms){
  if(!stream)return {ok:false,rms:0,peak:0,quality:-1};
  let ctx=null;
  try{
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)return {ok:false,rms:0,peak:0,quality:-1};
    ctx=new Ctx();contexts.add(ctx);
    const source=ctx.createMediaStreamSource(stream),analyser=ctx.createAnalyser();
    analyser.fftSize=512;source.connect(analyser);
    try{await deadline(ctx.resume(),700,null)}catch{}
    const buffer=new Uint8Array(analyser.fftSize);
    let sum=0,peak=0,count=0,done=false,timer=null,hard=null,soft=null;
    return new Promise(resolve=>{
      const finish=()=>{
        if(done)return;done=true;
        clearInterval(timer);clearTimeout(hard);clearTimeout(soft);
        const rms=Math.sqrt(sum/Math.max(1,count));
        try{ctx?.close?.()}catch{}
        contexts.delete(ctx);ctx=null;
        resolve({ok:count>0,rms,peak,quality:rms-Math.abs(peak-.55)*.04});
      };
      hard=setTimeout(finish,(ms||380)+900);
      soft=setTimeout(finish,ms||380);
      timer=setInterval(()=>{
        try{
          analyser.getByteTimeDomainData(buffer);
          for(let i=0;i<buffer.length;i++){const value=(buffer[i]-128)/128;sum+=value*value;if(Math.abs(value)>peak)peak=Math.abs(value);count++;}
        }catch(e){finish()}
      },25);
    });
  }catch(e){
    try{ctx?.close?.()}catch{}
    if(ctx)contexts.delete(ctx);
    return {ok:false,rms:0,peak:0,quality:-1};
  }
}
async function probe(deviceId){
  let stream=null;
  try{
    stream=await requestMic(audioConstraints(deviceId,true),1500);
    const result=await measure(stream,220);
    return {deviceId,...result};
  }catch{return {deviceId,ok:false,rms:0,peak:0,quality:-1}}
  finally{stopStream(stream)}
}
async function chooseBest(limit){
  let devices=await inputDevices();
  if(!devices.length){
    let permission=null;
    try{permission=await requestMic({audio:true},2000)}catch{}
    if(permission){stopStream(permission);devices=await inputDevices()}
  }
  if(!devices.length){state.autoInput='';state.autoLabel='';return undefined}
  const ranked=devices.slice().sort((a,b)=>b.score-a.score||(a.label==='default'?1:-1));
  const pool=ranked.slice(0,Math.max(1,Math.min(limit||3,3)));
  let chosen=pool[0];
  if(pool.length>1){
    const results=await Promise.all(pool.map(d=>probe(d.deviceId)));
    const usable=results.filter(r=>r.ok);
    if(usable.length){usable.sort((a,b)=>b.quality-a.quality);chosen=pool.find(d=>d.deviceId===usable[0].deviceId)||chosen}
  }
  state.autoInput=chosen.deviceId;
  state.autoLabel=chosen.label||'ميكروفون الجهاز';
  return chosen.deviceId;
}
async function openMic(options){
  const opts=options||{};
  // Never probe several microphones in parallel at call start: on Android that
  // opens/closes the audio session repeatedly and is heard as cut-out voice.
  // The default raw stream comes first; a remembered device is only a fallback
  // so a stale device cannot delay the call by many seconds.
  const candidates=[];
  if(opts.deviceId)candidates.push({constraints:audioConstraints(opts.deviceId,true),timeout:4000});
  candidates.push({constraints:audioConstraints(undefined,false),timeout:15000});
  candidates.push({constraints:{audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}},timeout:15000});
  if(!opts.deviceId&&state.autoInput)candidates.push({constraints:audioConstraints(state.autoInput,true),timeout:4000});
  candidates.push({constraints:{audio:true},timeout:15000});
  let raw=null,lastError=null;
  for(const candidate of candidates){
    try{raw=await requestMic(candidate.constraints,candidate.timeout);break}catch(e){lastError=e}
  }
  if(!raw)throw Error(lastError?.message||'تعذر فتح الميكروفون.');
  // No Web Audio transformation. The caller sends these exact microphone samples to WebRTC.
  try{Object.defineProperty(raw,'__psAudio',{value:{raw,ctx:null,deviceId:opts.deviceId||state.autoInput||'',natural:true},configurable:true})}catch{}
  return raw;
}
function stopMic(stream){
  const meta=stream&&stream.__psAudio;
  if(meta){
    stopStream(meta.raw);
    try{meta.ctx?.close?.()}catch{}
    if(meta.ctx)contexts.delete(meta.ctx);
  }
  stopStream(stream);
}
function resumeContexts(){contexts.forEach(ctx=>{try{if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}})}
document.addEventListener('pointerdown',resumeContexts,true);
document.addEventListener('keydown',resumeContexts,true);
async function applyOutput(element,deviceId){
  if(!element||typeof element.setSinkId!=='function')return false;
  try{await deadline(element.setSinkId(deviceId||''),1800,false);return true}catch{return false}
}
async function routeRemoteAudio(deviceId){
  if(deviceId!==undefined)state.output=deviceId;
  write(KEY_OUTPUT,state.output);
  const nodes=[...document.querySelectorAll('audio[data-remote-call]')];
  await Promise.all(nodes.map(node=>applyOutput(node,state.output)));
  return nodes.length;
}
function tone(ctx,destination,freq,start,duration,volume,type){
  const oscillator=ctx.createOscillator(),gain=ctx.createGain();
  oscillator.type=type||'sine';oscillator.frequency.setValueAtTime(freq,start);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.015);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  oscillator.connect(gain);gain.connect(destination);oscillator.start(start);oscillator.stop(start+duration+.02);
}
function stopRing(){
  if(state.ringTimer){clearInterval(state.ringTimer);state.ringTimer=null}
  if(state.ringStopTimer){clearTimeout(state.ringStopTimer);state.ringStopTimer=null}
  if(state.ringCtx){try{state.ringCtx.close()}catch{}state.ringCtx=null}
}
function ring(kind){
  stopRing();
  if(!enabled())return;
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx)return;
  let ctx=null;
  try{ctx=new Ctx()}catch{return}
  const master=ctx.createGain();master.gain.value=.11;master.connect(ctx.destination);
  const patterns={
    direct:[[587.33,0,.20],[440,.23,.20],[349.23,.46,.20],[523.25,.69,.32]],
    group:[[523.25,0,.16],[587.33,.18,.16],[659.25,.36,.16],[783.99,.54,.20],[659.25,.76,.16],[587.33,.94,.34]]
  };
  const notes=patterns[kind==='group'?'group':'direct'];
  const loop=(notes[notes.length-1][1]+notes[notes.length-1][2]+.35)*1000;
  const playOnce=()=>{try{
    const now=ctx.currentTime+.02;
    notes.forEach(([freq,offset,duration],index)=>tone(ctx,master,freq,now+offset,duration,kind==='group'?.075:.09,kind==='group'?'sine':(index%2?'sine':'triangle')));
  }catch{}};
  try{ctx.resume().catch(()=>{})}catch{}
  playOnce();
  state.ringTimer=setInterval(playOnce,loop);
  state.ringCtx=ctx;
  state.ringStopTimer=setTimeout(stopRing,30000);
}
function option(value,label,selected){const item=document.createElement('option');item.value=value;item.textContent=label;if(value===selected)item.selected=true;return item}
function settings(host,status){
  const say=typeof status==='function'?status:()=>{};
  const wrap=document.createElement('div');wrap.className='panel stack ps-audio-settings';wrap.setAttribute('aria-label','إعدادات المايكروفون والمكالمات');
  const title=document.createElement('h4');title.textContent='المايكروفون وإعدادات المكالمات';wrap.append(title);
  const info=document.createElement('p');info.className='muted';info.textContent='الصوت الطبيعي للطرف الآخر هو الوضع الافتراضي؛ لا يتم ضغط صوتك ولا تغييره. يتم اختيار أفضل ميكروفون تلقائياً وبصمت.';wrap.append(info);
  const selected=document.createElement('p');selected.className='muted';selected.textContent=state.autoLabel?('الميكروفون المختار: '+state.autoLabel):'سيُختار أفضل ميكروفون عند أول استخدام.';wrap.append(selected);
  const outputLabel=document.createElement('label');outputLabel.textContent='مخرج صوت المكالمة';
  const outputSelect=document.createElement('select');outputSelect.setAttribute('aria-label','اختيار مخرج صوت المكالمة');outputLabel.append(outputSelect);
  const processLabel=document.createElement('label');processLabel.className='setting-row';
  const processBox=document.createElement('input');processBox.type='checkbox';processBox.checked=state.process;
  processLabel.append(processBox,document.createTextNode('تقليل صدى خفيف (غير مفعّل افتراضياً؛ قد يغيّر الصوت قليلاً)'));
  const earpieceButton=document.createElement('button');earpieceButton.type='button';earpieceButton.textContent='سماعة المكالمة';
  const speakerButton=document.createElement('button');speakerButton.type='button';speakerButton.textContent='السبيكر';
  wrap.append(outputLabel,earpieceButton,speakerButton,processLabel);
  host?.append?.(wrap);
  let outputs=[];
  async function refresh(){
    outputs=await outputDevices();
    outputSelect.replaceChildren(option('','الافتراضي (سماعة المكالمة)',!state.output),...outputs.map((device,index)=>option(device.deviceId,device.label||('مخرج '+(index+1)),state.output===device.deviceId)));
  }
  outputSelect.onchange=async()=>{const count=await routeRemoteAudio(outputSelect.value);say(count?'تم توجيه صوت المكالمات إلى المخرج المختار.':'تم حفظ المخرج؛ سيُطبّق عند بدء المكالمة.')};
  processBox.onchange=()=>{state.process=processBox.checked===true;write(KEY_PROCESS,state.process);say(state.process?'تم تفعيل تقليل الصدى الخفيف.':'تمت إعادة الصوت الطبيعي بدون معالجة.')};
  earpieceButton.onclick=async()=>{const count=await routeRemoteAudio('');say(count?'تم تحويل صوت المكالمة إلى سماعة المكالمة.':'تم ضبط سماعة المكالمة؛ سيُطبّق عند بدء المكالمة.')};
  speakerButton.onclick=async()=>{
    const list=outputs.length?outputs:await outputDevices();
    const target=list.find(device=>/speaker|سبيكر|سماعة خارجية|external/.test(device.label.toLowerCase()))||list.find(device=>device.deviceId!=='default')||list[0];
    const count=await routeRemoteAudio(target?.deviceId||'');
    say(count?'تم تحويل صوت المكالمة إلى السبيكر.':'هذا المتصفح لا يتيح اختيار السبيكر؛ استخدم زر المكالمة على الجهاز.');
  };
  refresh().catch(()=>{});
  return wrap;
}
applyPlayerMute();
window.PSAudio={openMic,stopMic,chooseBest,measure,inputDevices,outputDevices,applyOutput,routeRemoteAudio,ring,stopRing,resumeContexts,settings,state,playersEnabled,setPlayerSounds,applyPlayerMute};
})();
