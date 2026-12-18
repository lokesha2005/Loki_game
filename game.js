// Indian Railways 3D Simulator - Three.js + Socket.IO client (all models are procedural)
const SC=12; // 1 real km = 12 game metres (compressed scale)
const TRAINS=[ // name, max km/h, accel m/s2, colour, coaches
['WAP-7 Electric Loco',130,.9,0x2a58b0,0],['WAP-4 Electric Loco',110,.8,0x8a2b2b,0],['WAG-9 Freight Loco',100,.6,0x2d6a3a,0],
['WDP-4 Diesel Loco',120,.7,0x3b6fb0,0],['Vande Bharat Express',160,1.2,0xf2f2f2,8],['Rajdhani Express',140,.9,0xa01f2d,12],
['Shatabdi Express',130,1,0x2c5fa8,10],['Duronto Express',130,.9,0x2e8b57,12],['Garib Rath Express',120,.85,0x3a9a4a,12],['Indian Passenger Train',90,.6,0x5a4a8a,9]];
const R=[['New Delhi → Agra',[['New Delhi',0],['Faridabad',25],['Mathura Jn',140],['Agra Cantt',200]]],
['Mumbai → Pune',[['Mumbai Central',0],['Kalyan',54],['Lonavala',113],['Pune Jn',192]]],
['Chennai → Bengaluru',[['Chennai Central',0],['Katpadi',130],['Jolarpettai',210],['Bengaluru City',350]]],
['Hyderabad → Vijayawada',[['Secunderabad Jn',0],['Nalgonda',90],['Khammam',200],['Vijayawada Jn',270]]],
['Howrah → Durgapur',[['Howrah Jn',0],['Bardhaman',95],['Durgapur',160]]],
['Vijayawada → Visakhapatnam',[['Vijayawada Jn',0],['Rajahmundry',150],['Anakapalle',300],['Visakhapatnam',350]]]];
const COACH=['Sleeper','AC 3 Tier','AC 2 Tier','AC First','General','Chair Car','Exec Chair','Parcel Van'];
TRAINS.forEach((t,i)=>$('#train').append(`<option value="${i}">${t[0]}</option>`));R.forEach((r,i)=>$('#route').append(`<option value="${i}">${r[0]}</option>`));
let renderer,scene,cam,clock=new THREE.Clock(),me,others={},sock=null,myId=null,multi=false,paused=false;
let G={pos:0,speed:0,thr:0,brake:0,emerg:false,rev:1,horn:false,lights:true,camMode:0,station:0,dwell:0,score:0,lim:110,ox:0,oy:.3};
let route,tr,stations=[],signals=[],L,mode='free',rain=null,audio=null,keys={};
const sprite=(txt,sz=1)=>{const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');x.fillStyle='#000a';x.fillRect(0,0,256,64);x.fillStyle='#ffb347';x.font='bold 30px sans-serif';x.textAlign='center';x.fillText(txt,128,44);
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)}));s.scale.set(8*sz,2*sz,1);return s;};
const box=(w,h,d,c,x=0,y=0,z=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:c}));m.position.set(x,y,z);m.castShadow=true;return m;};
function wheels(g,len,n){const geo=new THREE.CylinderGeometry(.5,.5,.12,14),mat=new THREE.MeshLambertMaterial({color:0x222});
 for(let b=0;b<n;b++)for(const s of[-1,1])for(const dz of[-1.2,1.2]){const w=new THREE.Mesh(geo,mat);w.rotation.z=Math.PI/2;w.position.set(s*.72,.5,(b-(n-1)/2)*len+dz);g.add(w);}}
function makeTrain(i){const [,,,col,nc]=TRAINS[i],g=new THREE.Group(),dark=nc===0;
 const loco=new THREE.Group();loco.add(box(2.9,3.2,18,col,0,1.9,0));loco.add(box(2.95,.5,18.05,0xffcc00,0,.9,0));loco.add(box(2.4,1,2,0x111,0,3.2,-8));
 [-1,1].forEach(s=>{loco.add(box(.5,.5,.2,0xffffee,s*.9,1.6,-9.05));loco.add(box(.4,.4,.2,0xff0000,s*.9,1.6,9.05));});
 if(dark===false||true){loco.add(box(1,.3,6,0x333,0,3.7,0));}wheels(loco,10,2);g.add(loco);
 const cc=[0x1a3a8a,0xa01f2d,0x1a3a8a,0x2c5fa8,0x2d6a3a][i%5];
 for(let k=0;k<nc;k++){const c=new THREE.Group(),z=19+k*21;c.add(box(2.9,3,20,[0,1,2,3].includes(i-4)?(i===4?0xf2f2f2:col):cc,0,1.9,0));
  c.add(box(2.95,.25,20.05,0xffcc00,0,2.9,0));for(let w=0;w<8;w++)for(const s of[-1,1])c.add(box(.05,.8,1.4,0x9ad,s*1.46,2.4,-8.5+w*2.4));
  const sp=sprite(i<4?'':COACH[k%8],.35);sp.position.set(0,4.4,0);c.add(sp);wheels(c,14,2);c.position.z=z;g.add(c);}
 g.userData.len=19+nc*21;const hl=new THREE.SpotLight(0xfff2cc,2,200,.4,.5);hl.position.set(0,2,-9);hl.target.position.set(0,0,-60);g.add(hl,hl.target);g.userData.hl=hl;return g;}
function build(){L=route[1][route[1].length-1][1]*SC+400;scene.clear();
 const sun=new THREE.DirectionalLight(0xffffff,.9);sun.position.set(80,120,40);scene.add(sun,new THREE.AmbientLight(0x889,.6),new THREE.HemisphereLight(0x99bbff,0x335522,.4));
 const gr=new THREE.Mesh(new THREE.PlaneGeometry(1200,L+1200),new THREE.MeshLambertMaterial({color:0x5c7a3a}));gr.rotation.x=-Math.PI/2;gr.position.z=-L/2;scene.add(gr);
 const bal=new THREE.Mesh(new THREE.BoxGeometry(5,.3,L+400),new THREE.MeshLambertMaterial({color:0x666055}));bal.position.set(0,.1,-L/2);scene.add(bal);
 for(const x of[-.72,.72]){const r=new THREE.Mesh(new THREE.BoxGeometry(.12,.2,L+400),new THREE.MeshLambertMaterial({color:0xbbbbbb}));r.position.set(x,.35,-L/2);scene.add(r);}
 const sl=new THREE.InstancedMesh(new THREE.BoxGeometry(3,.15,.4),new THREE.MeshLambertMaterial({color:0x4a3a2a}),Math.ceil(L/.8)),m4=new THREE.Matrix4();
 for(let i=0;i<sl.count;i++){m4.setPosition(0,.22,200-i*.8);sl.setMatrixAt(i,m4);}scene.add(sl);
 const nP=Math.ceil(L/50),pole=new THREE.InstancedMesh(new THREE.BoxGeometry(.3,8,.3),new THREE.MeshLambertMaterial({color:0x777}),nP*2);
 for(let i=0;i<nP;i++){m4.setPosition(-3.2,4,200-i*50);pole.setMatrixAt(i*2,m4);m4.setPosition(3.2,4,200-i*50);pole.setMatrixAt(i*2+1,m4);}scene.add(pole);
 const wire=new THREE.Mesh(new THREE.BoxGeometry(.04,.04,L+400),new THREE.MeshBasicMaterial({color:0x222}));wire.position.set(0,6.5,-L/2);scene.add(wire);
 const nT=500,tr1=new THREE.InstancedMesh(new THREE.ConeGeometry(2,7,6),new THREE.MeshLambertMaterial({color:0x2e6b2e}),nT);
 for(let i=0;i<nT;i++){const x=(Math.random()<.5?-1:1)*(12+Math.random()*250);m4.setPosition(x,3.5,200-Math.random()*(L+400));tr1.setMatrixAt(i,m4);}scene.add(tr1);
 for(let i=0;i<14;i++){const h=box(8,5,8,0xd8b888,(i%2?-1:1)*(30+Math.random()*80),2.5,-Math.random()*L);scene.add(h);} // village houses
 for(let i=0;i<8;i++){const mt=new THREE.Mesh(new THREE.ConeGeometry(60,70+Math.random()*50,5),new THREE.MeshLambertMaterial({color:0x5b6b55}));mt.position.set((i%2?-1:1)*(350+Math.random()*100),30,-Math.random()*L);scene.add(mt);}
 stations=route[1].map(([n,km],i)=>{const z=-km*SC-(i===0?30:0)-(i?0:0),g=new THREE.Group();
  g.add(box(6,1,100,0xcccccc,5,.6,0),box(7,6,60,0xb85c38,10,3.5,0),box(6.5,.5,70,0x335,5,5.5,0));const nm=sprite(n,1.6);nm.position.set(5,9,0);g.add(nm);
  for(let b=-3;b<=3;b+=2){g.add(box(.6,.4,2,0x7a5230,3,1.3,b*10));}g.position.z=z;scene.add(g);return{n,z:z-25,km};});
 signals=[];stations.forEach((s,i)=>{[s.z+150,s.z-150].forEach((z,k)=>{if(i===0&&k===0)return;if(i===stations.length-1&&k===1)return;const g=new THREE.Group();g.add(box(.2,5,.2,0x333,0,2.5,0));
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.4),new THREE.MeshBasicMaterial({color:0x00ff00}));lamp.position.y=5.2;g.add(lamp);g.position.set(-2.8,0,z);scene.add(g);signals.push({z,lamp,ph:Math.random()*30,st:'G'});});});
 signals.sort((a,b)=>b.z-a.z);G.station=1;
 // weather
 const w=$('#wx').val(),bg={Sunny:0x87ceeb,Fog:0xb8bec4,Rain:0x5d6470,Night:0x05070f}[w];scene.background=new THREE.Color(bg);scene.fog=new THREE.Fog(bg,w==='Fog'?20:150,w==='Fog'?160:700);
 if(w==='Night'){sun.intensity=.08;}
 if(w==='Rain'){const p=new Float32Array(3000*3);for(let i=0;i<p.length;i+=3){p[i]=(Math.random()-.5)*100;p[i+1]=Math.random()*40;p[i+2]=(Math.random()-.5)*100;}
  const gm=new THREE.BufferGeometry();gm.setAttribute('position',new THREE.BufferAttribute(p,3));rain=new THREE.Points(gm,new THREE.PointsMaterial({color:0xaabbff,size:.15}));scene.add(rain);}else rain=null;
 const cl=[];for(let i=0;i<12;i++){const c=new THREE.Mesh(new THREE.SphereGeometry(20+Math.random()*20,8,6),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.6}));c.scale.y=.3;c.position.set((Math.random()-.5)*600,120,-Math.random()*L);scene.add(c);cl.push(c);}scene.userData.clouds=cl;
 tr=makeTrain(G.t);scene.add(tr);G.maxv=TRAINS[G.t][1]/3.6;G.acc=TRAINS[G.t][2];
 const sunDir=sun;scene.userData.sun=sunDir;}
function sigState(s,t){const c=(t+s.ph)%28;return c<8?'R':c<13?'Y':'G';}
function sfx(){if(audio)return;try{audio=new(window.AudioContext||window.webkitAudioContext)();audio.eng=audio.createOscillator();const g=audio.createGain();g.gain.value=.03;audio.eng.type='sawtooth';audio.eng.connect(g).connect(audio.destination);audio.eng.start();audio.eg=g;}catch(e){audio=null}}
function horn(on){if(!audio)return;if(on&&!audio.h){audio.h=[392,494].map(f=>{const o=audio.createOscillator(),g=audio.createGain();o.type='square';o.frequency.value=f;g.gain.value=.08;o.connect(g).connect(audio.destination);o.start();return o;});}
 if(!on&&audio.h){audio.h.forEach(o=>o.stop());audio.h=null;}G.horn=on;}
const flash=t=>{$('#msg').text(t).stop().fadeIn(100).delay(2500).fadeOut(400);};
function update(dt){if(paused)return;const t=clock.elapsedTime;
 let thr=G.thr/8,F=thr*G.acc*(1-G.speed/G.maxv)*1.2;if(G.rev<0&&G.speed<1)F*=.3;
 let dec=.05+G.speed*.004+G.brake*1.1+(G.emerg?1.8:0);
 // overspeed + signals
 const ahead=signals.find(s=>s.z<-G.pos+5&&-s.z>G.pos-5)||null;let nx=null;for(const s of signals){if(-s.z>G.pos-2){nx=s;break;}}
 G.lim=110;const ns=stations[G.station];if(ns&&Math.abs(-ns.z-G.pos)<300)G.lim=60;
 if(nx){nx.st=sigState(nx,t);const d=-nx.z-G.pos;if(nx.st==='Y'&&d<400)G.lim=Math.min(G.lim,60);
  if(nx.st==='R'){const stopD=G.speed*G.speed/(2*1.1);if(d<stopD+40){G.brake=Math.max(G.brake,.6);} if(d<4){G.pos=-nx.z-4;G.speed=0;}}
  $('#dot').css({background:{R:'#f00',Y:'#fd0',G:'#0f0'}[nx.st],color:{R:'#f00',Y:'#fd0',G:'#0f0'}[nx.st]});$('#sigt').text({R:'STOP',Y:'CAUTION 60',G:'PROCEED'}[nx.st]+' · '+Math.max(0,d|0)+'m');}
 signals.forEach(s=>{s.lamp.material.color.set({R:0xff0000,Y:0xffdd00,G:0x00ff00}[sigState(s,t)]);});
 const kmh=G.speed*3.6;if(kmh>G.lim+5)flash('OVERSPEED! Limit '+G.lim);if(kmh>G.lim+15){G.brake=Math.max(G.brake,.5);}
 G.speed=Math.max(0,Math.min(G.maxv,G.speed+(F-dec)*dt));if(G.speed<.05&&F<=dec)G.speed=0;
 G.pos+=G.speed*dt*(G.rev>0?1:0);G.pos=Math.min(G.pos,L-420);
 // stations
 if(ns){const d=Math.abs(-ns.z-G.pos);if(d<30&&G.speed<.3){G.dwell+=dt;if(G.dwell>5){flash('Departed '+ns.n);G.station++;G.dwell=0;G.score+=100;if(G.station>=stations.length){flash('Route complete! Score '+G.score);}}}
  else if(mode!=='free'&&G.pos>-ns.z+60){flash('Missed stop: '+ns.n);G.station++;G.score-=50;}else if(mode==='free'&&G.pos>-ns.z+60)G.station++;G.dwell=d<30&&G.speed<.3?G.dwell:0;}
 G.brake=Math.max(0,G.brake-dt*.1*(keys.b?0:1));if(keys.b)G.brake=Math.min(1,G.brake+dt*.8);
 if(keys.w){}tr.position.z=-G.pos;tr.userData.hl.visible=G.lights;
 // cameras
 const p=tr.position;cam.up.set(0,1,0);
 if(G.camMode===0){cam.position.set(.5,4.2,p.z-5.5);cam.lookAt(0,3,p.z-80);}
 else if(G.camMode===1){cam.position.set(0,2.4,p.z-12);cam.lookAt(0,2,p.z-60);}
 else if(G.camMode===2){cam.position.set(7,7,p.z+26);cam.lookAt(0,2,p.z-5);}
 else if(G.camMode===3){cam.position.set(16,3,p.z+2);cam.lookAt(0,2,p.z);}
 else if(G.camMode===4){cam.position.set(0,3,p.z+tr.userData.len);cam.lookAt(0,2,p.z+tr.userData.len+80);}
 else{const r=30;cam.position.set(Math.sin(G.ox)*r,6+G.oy*20,p.z+Math.cos(G.ox)*r);cam.lookAt(0,2,p.z);}
 if(rain){rain.position.set(p.x,0,p.z-10);const a=rain.geometry.attributes.position;for(let i=1;i<a.array.length;i+=3){a.array[i]-=40*dt;if(a.array[i]<0)a.array[i]=40;}a.needsUpdate=true;}
 scene.userData.clouds.forEach(c=>{c.position.x+=dt*3;if(c.position.x>350)c.position.x=-350;});
 if(audio){audio.eng.frequency.value=40+G.thr*6+G.speed*.8;audio.eg.gain.value=.01+G.thr*.004;}
 // others interpolation
 for(const id in others){const o=others[id];o.cur+=(o.tgt-o.cur)*Math.min(1,dt*8);o.g.position.z=-o.cur;o.g.position.x=3.6;}
 // HUD
 $('#kmh').text(Math.round(kmh));$('#thr').text('Throttle '+G.thr+'/8 · Brake '+Math.round(G.brake*100)+'% · '+(G.rev>0?'FWD':'REV')+' · Limit '+G.lim);
 const nxs=stations[G.station];$('#info').html(`<b>${TRAINS[G.t][0]}</b><br>${route[0]}<br>Mode: ${mode} · Score ${G.score}<br>Next: ${nxs?nxs.n:'—'} (${nxs?Math.max(0,((-nxs.z-G.pos)/SC)|0)+' km·scaled':'end'})<br>Dist run: ${(G.pos/SC).toFixed(1)} km · Time ${new Date().toLocaleTimeString()}${G.emerg?'<br><span style=color:#f55>EMERGENCY BRAKE</span>':''}`);
 const c=$('#mc')[0].getContext('2d');c.clearRect(0,0,180,26);c.fillStyle='#667';c.fillRect(5,12,170,3);stations.forEach(s=>{c.fillStyle='#ff9933';c.fillRect(5+170*(-s.z/L)-2,8,4,11);});c.fillStyle='#0f0';c.beginPath();c.arc(5+170*G.pos/L,13,5,0,7);c.fill();}
function send(){if(sock&&multi)sock.emit('state',{pos:G.pos,speed:G.speed,horn:G.horn,lights:G.lights});}
function addOther(id,name,t){if(others[id]||id===myId)return;const g=makeTrain(t|0);const s=sprite(name,1.5);s.position.set(0,7,0);g.add(s);scene.add(g);others[id]={g,cur:0,tgt:0};}
function start(){$('#menu').addClass('hidden');$('#hud').removeClass('hidden');sfx();
 if(!renderer){renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=false;document.body.appendChild(renderer.domElement);
  cam=new THREE.PerspectiveCamera(65,1,.5,1500);scene=new THREE.Scene();
  const rs=()=>{renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();};addEventListener('resize',rs);rs();
  setInterval(send,100);(function loop(){requestAnimationFrame(loop);update(Math.min(clock.getDelta(),.1));renderer.render(scene,cam);})();}
 build();}
function launch(m){G.t=+$('#train').val();route=R[+$('#route').val()];mode=$('#mode').val();Object.assign(G,{pos:0,speed:0,thr:0,brake:0,emerg:false,station:1,dwell:0,score:0});multi=m;start();
 if(m){$('#chat').removeClass('hidden');for(const id in others)delete others[id];others={};}}
$('#single').click(()=>launch(false));
$('#multi').click(()=>{if(!window.io){$('#err').text('Socket.IO not available. Start the server with npm start.');return;}
 sock=io();sock.on('connect_error',()=>$('#err').text('Cannot reach server'));
 sock.emit('join',{name:$('#name').val(),room:$('#room').val(),priv:$('#priv').val(),train:+$('#train').val(),route:+$('#route').val()},res=>{
  if(res.error){$('#err').text(res.error);return;}myId=res.id;$('#route').val(res.route);launch(true);res.players.forEach(p=>addOther(p.id,p.name,p.train));
  sock.on('joined',p=>addOther(p.id,p.name,p.train));sock.on('left',id=>{if(others[id]){scene.remove(others[id].g);delete others[id];}});
  sock.on('state',s=>{const o=others[s.id];if(o)o.tgt=s.pos;});sock.on('chat',m=>{$('#log').append(`<div><b>${m.from}:</b> ${$('<i>').text(m.msg).html()}</div>`).scrollTop(1e5);});
  sock.on('disconnect',()=>flash('Disconnected, reconnecting...'));
  sock.io.on('reconnect',()=>sock.emit('join',{name:$('#name').val(),room:$('#room').val(),priv:$('#priv').val(),train:G.t,route:+$('#route').val()},()=>flash('Reconnected')));});});
if(window.io){const s=io();s.emit('rooms',l=>{$('#pub').html(l.length?'<small>Public rooms: '+l.map(r=>`<a href="#" class="rj" data-r="${r.name}" style="color:#ff9933">${r.name} (${r.count}/${r.cap})</a>`).join(', ')+'</small>':'');s.close();$('.rj').click(function(e){e.preventDefault();$('#room').val($(this).data('r'));});});}
$('#ci').keydown(e=>{e.stopPropagation();if(e.key==='Enter'&&e.target.value){sock.emit('chat',e.target.value);e.target.value='';}});
const th=d=>G.thr=Math.max(0,Math.min(8,G.thr+d)),cyc=()=>G.camMode=(G.camMode+1)%6;
$(document).keydown(e=>{const k=e.key.toLowerCase();if(k==='w'||k==='arrowup')th(1);if(k==='s'||k==='arrowdown')th(-1);if(k==='b')keys.b=1;if(k===' '){G.emerg=true;G.thr=0;G.brake=1;e.preventDefault();}
 if(k==='h')horn(true);if(k==='l')G.lights=!G.lights;if(k==='c')cyc();if(k==='r'&&G.speed<.5)G.rev*=-1;if(k==='p'){paused=!paused;flash(paused?'Paused':'Resumed');}});
$(document).keyup(e=>{const k=e.key.toLowerCase();if(k==='b')keys.b=0;if(k==='h')horn(false);if(k===' ')G.emerg=false;});
$('[id="bT+"]').click(()=>th(1));$('[id="bT-"]').click(()=>th(-1));$('#bB').on('mousedown touchstart',e=>{e.preventDefault();keys.b=1}).on('mouseup touchend mouseleave',()=>keys.b=0);
$('#bH').on('mousedown touchstart',e=>{e.preventDefault();horn(true)}).on('mouseup touchend mouseleave',()=>horn(false));
$('#bL').click(()=>G.lights=!G.lights);$('#bC').click(cyc);$('#bF').click(()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen());
let drag=false;$(document).on('mousedown',e=>{if(G.camMode===5&&e.target.tagName==='CANVAS')drag=true}).on('mouseup',()=>drag=false).on('mousemove',e=>{if(drag){G.ox-=e.originalEvent.movementX*.01;G.oy=Math.max(0,Math.min(1,G.oy+e.originalEvent.movementY*.005));}});
