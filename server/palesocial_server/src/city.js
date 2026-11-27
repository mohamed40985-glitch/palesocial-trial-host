'use strict';
// ظلال المدينة — lightweight room layer for the browser game.
// Rooms are deliberately in-memory: they coordinate live presence, vehicle/position state,
// combat actions and voice rooms. Player accounts, friendships and authentication remain authoritative in Postgres.
const express=require('express');
const {z}=require('zod');
const crypto=require('crypto');
const {pool}=require('./db');
const {validSignal}=require('./realtime-validation');

const router=express.Router();
const rooms=new Map();
const MODES=new Set(['friends','online','bots']);
const STALE_MS=15000;

function cleanRoom(room){
  if(!room)return;
  const now=Date.now();
  for(const [id,p] of room.players)if(now-p.updatedAt>STALE_MS)room.players.delete(id);
}
function roomView(room){cleanRoom(room);return {id:room.id,mode:room.mode,ownerId:room.ownerId,createdAt:room.createdAt,players:[...room.players.values()].map(p=>({userId:p.userId,username:p.username,x:p.x,y:p.y,angle:p.angle,vehicle:p.vehicle,health:p.health,stars:p.stars}))};}
async function allowed(req,room){
  if(!room)return false;
  if(room.mode!=='friends')return true;
  if(room.ownerId===req.user.id||room.allowed.has(req.user.id))return true;
  const q=await pool.query("SELECT 1 FROM friendships WHERE status='accepted' AND ((requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1))",[room.ownerId,req.user.id]);
  if(q.rowCount){room.allowed.add(req.user.id);return true;}
  return false;
}
async function getRoom(req,res){
  const room=rooms.get(req.params.id);
  if(!room||!await allowed(req,room)){res.status(404).json({error:'غرفة اللعبة غير متاحة أو لست مسموحاً لك بالدخول.'});return null;}
  return room;
}

router.post('/rooms',async(req,res)=>{
  const v=z.object({mode:z.enum(['friends','online','bots'])}).safeParse(req.body);
  if(!v.success)return res.status(400).json({error:'نوع الغرفة غير صالح'});
  const id=crypto.randomUUID();
  const room={id,mode:v.data.mode,ownerId:req.user.id,createdAt:Date.now(),allowed:new Set([req.user.id]),players:new Map(),actions:[]};
  if(room.mode==='friends'){
    const q=await pool.query("SELECT CASE WHEN requester_id=$1 THEN addressee_id ELSE requester_id END id FROM friendships WHERE status='accepted' AND (requester_id=$1 OR addressee_id=$1)",[req.user.id]);
    q.rows.forEach(r=>room.allowed.add(r.id));
  }
  rooms.set(id,room);
  res.status(201).json(roomView(room));
});
router.get('/rooms/:id',async(req,res)=>{const room=await getRoom(req,res);if(room)res.json(roomView(room));});
router.post('/rooms/:id/leave',async(req,res)=>{const room=await getRoom(req,res);if(!room)return;room.players.delete(req.user.id);res.json({ok:true});});

function attachRealtime(io){
  const joinRoom=async(socket,roomId)=>{
    const room=rooms.get(roomId);
    if(!room)return {error:'غرفة اللعبة غير موجودة.'};
    const allowedUser=await allowed({user:socket.user,params:{id:roomId}},room);
    if(!allowedUser)return {error:'لست مسموحاً لك بالدخول إلى هذه الغرفة.'};
    return {room};
  };
  io.on('connection',socket=>{
    let activeCityRoom=null;
    socket.on('city:join',async({roomId}={})=>{
      try{
        const r=await joinRoom(socket,roomId);
        if(r.error)return socket.emit('city:denied',{reason:r.error});
        if(activeCityRoom&&activeCityRoom!==roomId)socket.leave('city:'+activeCityRoom);
        activeCityRoom=roomId;
        socket.join('city:'+roomId);
        const room=r.room;
        room.players.set(socket.user.id,{userId:socket.user.id,username:socket.user.username,x:1200,y:1200,angle:0,vehicle:'مشي',health:100,stars:0,updatedAt:Date.now(),socketId:socket.id});
        socket.emit('city:players',roomView(room).players);
        socket.to('city:'+roomId).emit('city:player-joined',{...room.players.get(socket.user.id)});
      }catch(e){socket.emit('city:denied',{reason:'تعذر الانضمام إلى الغرفة.'});}
    });
    socket.on('city:state',({roomId,x,y,angle,vehicle,role,health,stars}={})=>{
      const room=rooms.get(activeCityRoom);
      if(!room||roomId!==activeCityRoom)return;
      const now=Date.now(),last=room.players.get(socket.user.id);
      if(last&&now-last.updatedAt<60)return;
      const state={userId:socket.user.id,username:socket.user.username,x:Number(x)||0,y:Number(y)||0,angle:Number(angle)||0,vehicle:String(vehicle||'مشي').slice(0,40),role:String(role||'مشي').slice(0,20),health:Number(health)||0,stars:Number(stars)||0,updatedAt:now,socketId:socket.id};
      room.players.set(socket.user.id,state);
      const {updatedAt,socketId,...publicState}=state;
      socket.to('city:'+activeCityRoom).emit('city:player-state',publicState);
    });
    socket.on('city:action',({roomId,type,payload}={})=>{
      if(!activeCityRoom||roomId!==activeCityRoom||!type)return;
      const allowedActions=new Set(['shot','hit','horn','enter-car','exit-car','damage','wanted','assist']);
      if(!allowedActions.has(String(type)))return;
      socket.to('city:'+activeCityRoom).emit('city:action',{type:String(type),payload:payload&&typeof payload==='object'?payload:{},from:socket.user.id,username:socket.user.username,at:Date.now()});
    });
    socket.on('city:voice:join',async({roomId}={})=>{
      try{
        const r=await joinRoom(socket,roomId);
        if(r.error)return socket.emit('city:voice:denied',{reason:r.error});
        const voiceRoom='cityvoice:'+roomId;
        const peers=await io.in(voiceRoom).fetchSockets();
        socket.join(voiceRoom);
        socket.emit('city:voice:peers',peers.filter(p=>p.user?.id!==socket.user.id).map(p=>({socketId:p.id,userId:p.user?.id,username:p.user?.username})));
        socket.to(voiceRoom).except('user:'+socket.user.id).emit('city:voice:peer-joined',{socketId:socket.id,userId:socket.user.id,username:socket.user.username});
      }catch(e){socket.emit('city:voice:denied',{reason:'تعذر الانضمام إلى صوت الغرفة.'});}
    });
    socket.on('city:voice:signal',async({roomId,toSocketId,signal}={})=>{
      const voiceRoom='cityvoice:'+roomId;
      if(!socket.rooms.has(voiceRoom)||!socket.rooms.has('city:'+roomId)||!toSocketId||!validSignal(signal))return;
      const target=(await io.in(voiceRoom).fetchSockets()).find(p=>p.id===toSocketId);
      if(!target)return;
      io.to(target.id).emit('city:voice:signal',{from:socket.id,username:socket.user.username,signal});
    });
    socket.on('city:voice:leave',()=>{
      if(!activeCityRoom||!socket.rooms.has('cityvoice:'+activeCityRoom))return;
      socket.to('cityvoice:'+activeCityRoom).emit('city:voice:peer-left',{socketId:socket.id});
      socket.leave('cityvoice:'+activeCityRoom);
    });
    const leaveCity=()=>{
      if(!activeCityRoom)return;
      const room=rooms.get(activeCityRoom);
      if(room){room.players.delete(socket.user.id);cleanRoom(room);}
      socket.to('city:'+activeCityRoom).emit('city:player-left',{userId:socket.user.id,username:socket.user.username});
      socket.to('cityvoice:'+activeCityRoom).emit('city:voice:peer-left',{socketId:socket.id});
      socket.leave('city:'+activeCityRoom);
      socket.leave('cityvoice:'+activeCityRoom);
      activeCityRoom=null;
    };
    socket.on('city:leave',leaveCity);
    socket.on('disconnecting',leaveCity);
  });
  setInterval(()=>{for(const [id,room] of rooms){cleanRoom(room);if(!room.players.size&&Date.now()-room.createdAt>3600000)rooms.delete(id);}},30000).unref?.();
}
module.exports={router,attachRealtime,_rooms:rooms};
