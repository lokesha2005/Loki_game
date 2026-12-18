const express=require('express'),http=require('http'),path=require('path');
const {Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv);
app.use(express.static(path.join(__dirname,'..')));
const MAX_SPEED=200, CAP=8, rooms=new Map(); // room -> {priv,players:Map}
const clean=(s,n)=>String(s||'').replace(/[<>&"']/g,'').slice(0,n);
const list=r=>[...r.players.values()].map(p=>({id:p.id,name:p.name,train:p.train}));
io.on('connection',sock=>{
  let room=null,me=null;
  sock.on('rooms',cb=>cb([...rooms].filter(([,r])=>!r.priv).map(([n,r])=>({name:n,count:r.players.size,cap:CAP}))));
  sock.on('join',({name,room:rn,priv,train,route},cb)=>{
    name=clean(name,16)||'Driver';rn=clean(rn,20)||'lobby';
    let r=rooms.get(rn);
    if(!r){r={priv:!!priv,route,players:new Map()};rooms.set(rn,r);}
    if(r.players.size>=CAP)return cb({error:'Room full'});
    room=rn;me={id:sock.id,name,train:train|0,pos:0,speed:0,t:Date.now()};
    r.players.set(sock.id,me);sock.join(rn);
    cb({id:sock.id,route:r.route,players:list(r)});
    sock.to(rn).emit('joined',{id:me.id,name,train:me.train});
    io.to(rn).emit('chat',{from:'Server',msg:name+' joined'});
  });
  // server-authoritative validation: clamp speed, limit position change to what speed allows
  sock.on('state',s=>{
    if(!me||!rooms.get(room))return;
    const now=Date.now(),dt=Math.min((now-me.t)/1000,1);me.t=now;
    let sp=Math.max(0,Math.min(MAX_SPEED/3.6,+s.speed||0));
    let pos=+s.pos||0,maxStep=(Math.max(sp,me.speed)+5)*dt+2;
    if(pos-me.pos>maxStep)pos=me.pos+maxStep;
    if(pos<me.pos)pos=me.pos;
    me.pos=pos;me.speed=sp;
    sock.to(room).volatile.emit('state',{id:me.id,pos,speed:sp,horn:!!s.horn,lights:!!s.lights});
  });
  sock.on('chat',m=>{if(me)io.to(room).emit('chat',{from:me.name,msg:clean(m,200)});});
  sock.on('disconnect',()=>{
    const r=rooms.get(room);if(!r)return;
    r.players.delete(sock.id);io.to(room).emit('left',sock.id);
    if(!r.players.size)rooms.delete(room);
  });
});
const P=process.env.PORT||3000;
srv.listen(P,()=>console.log('Indian Train Simulator on http://localhost:'+P));
