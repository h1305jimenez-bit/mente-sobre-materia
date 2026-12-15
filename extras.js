/* Sistemas extra para Poderes mentales: alerta, cine, estilo e historia. */
(() => {
 'use strict';
 if(window.__pmExtrasLoaded)return;
 window.__pmExtrasLoaded=1;

 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const logError=(where,e)=>console.error('[extras:'+where+']',e);

 // ---------------------------------------------------------------------------
 // Modelos compartidos: escudo, helicoptero y transporte tactico.
 const G={
  box:new THREE.BoxGeometry(1,1,1),
  cyl:new THREE.CylinderGeometry(.5,.5,1,16),
  sphere:new THREE.SphereGeometry(.5,20,14),
  wheel:new THREE.CylinderGeometry(.5,.5,.34,18)
 };
 const M={
  dark:new THREE.MeshStandardMaterial({color:col('#111820'),roughness:.58,metalness:.62}),
  armor:new THREE.MeshStandardMaterial({color:col('#202a32'),roughness:.7,metalness:.5}),
  edge:new THREE.MeshStandardMaterial({color:col('#70808a'),roughness:.38,metalness:.78}),
  glass:new THREE.MeshPhysicalMaterial({color:col('#8da9b8'),roughness:.16,metalness:.05,transparent:true,opacity:.42,depthWrite:false}),
  tire:new THREE.MeshStandardMaterial({color:col('#090b0d'),roughness:.92,metalness:.05}),
  lampR:new THREE.MeshBasicMaterial({color:col('#ff3030')}),
  lampB:new THREE.MeshBasicMaterial({color:col('#409cff')}),
  rotor:new THREE.MeshStandardMaterial({color:col('#151a1d'),roughness:.5,metalness:.72})
 };
 function part(parent,geo,material,x,y,z,sx,sy,sz,rx,ry,rz){
  const q=new THREE.Mesh(geo,material);q.position.set(x||0,y||0,z||0);q.scale.set(sx||1,sy||1,sz||1);
  q.rotation.set(rx||0,ry||0,rz||0);parent.add(q);return q;
 }
 const shieldShape=new THREE.Shape();
 shieldShape.moveTo(-.38,-.58);shieldShape.quadraticCurveTo(-.45,-.56,-.45,-.44);
 shieldShape.lineTo(-.45,.43);shieldShape.quadraticCurveTo(-.45,.58,-.30,.62);
 shieldShape.lineTo(.30,.62);shieldShape.quadraticCurveTo(.45,.58,.45,.43);
 shieldShape.lineTo(.45,-.44);shieldShape.quadraticCurveTo(.45,-.56,.38,-.58);shieldShape.closePath();
 G.shield=new THREE.ExtrudeGeometry(shieldShape,{depth:.045,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.018,bevelThickness:.018});
 G.shield.center();
 function buildShield(){
  const g=new THREE.Group();
  part(g,G.shield,M.glass,0,0,0,1,1,1);
  part(g,G.box,M.edge,0,.59,.035,.72,.035,.035);
  part(g,G.box,M.edge,0,-.55,.035,.72,.035,.035);
  part(g,G.box,M.edge,-.415,.02,.035,.035,1.04,.035);
  part(g,G.box,M.edge,.415,.02,.035,.035,1.04,.035);
  part(g,G.box,M.dark,0,.12,-.07,.34,.07,.08);
  return g;
 }
 function buildHelicopter(){
  const g=new THREE.Group();
  const body=part(g,G.sphere,M.armor,0,.05,0,2.15,1.15,3.55);
  body.rotation.x=.03;
  part(g,G.sphere,M.glass,0,.18,-1.15,1.72,.86,1.55);
  part(g,G.box,M.armor,0,.12,2.65,.42,.48,3.6,-.07,0,0);
  part(g,G.box,M.armor,0,.52,4.12,.18,1.1,.12);
  const rotor=new THREE.Group();rotor.position.set(0,1.02,0);g.add(rotor);
  part(rotor,G.box,M.rotor,0,0,0,7.2,.045,.12);
  part(rotor,G.box,M.rotor,0,0,0,.12,.045,7.2);
  const tailRotor=new THREE.Group();tailRotor.position.set(.02,.55,4.14);tailRotor.rotation.y=Math.PI/2;g.add(tailRotor);
  part(tailRotor,G.box,M.rotor,0,0,0,1.45,.05,.08);
  part(tailRotor,G.box,M.rotor,0,0,0,.08,.05,1.45);
  for(const x of[-.82,.82]){
   part(g,G.cyl,M.edge,x,-.72,.15,.055,3.6,.055,Math.PI/2,0,0);
   part(g,G.cyl,M.edge,x,-.46,0,.035,.62,.035,0,0,x<0?-.35:.35);
  }
  part(g,G.box,M.dark,-.68,-.04,-1.72,.20,.20,.65);
  part(g,G.box,M.dark,.68,-.04,-1.72,.20,.20,.65);
  g.userData.mainRotor=rotor;g.userData.tailRotor=tailRotor;return g;
 }
 function buildTruck(){
  const g=new THREE.Group();
  part(g,G.box,M.armor,0,.15,.42,2.65,1.75,5.35);
  part(g,G.box,M.dark,0,.32,-2.47,2.55,1.55,1.35);
  part(g,G.box,M.glass,0,.72,-3.13,1.85,.55,.05,-.16,0,0);
  part(g,G.box,M.edge,0,1.13,.45,2.56,.16,5.1);
  part(g,G.box,M.dark,0,-.68,-3.08,2.4,.25,.20);
  part(g,G.box,M.dark,0,-.10,3.10,2.45,1.35,.18);
  for(const x of[-1.28,1.28])for(const z of[-2.25,1.75]){
   const w=part(g,G.wheel,M.tire,x,-.75,z,1,1,1,0,0,Math.PI/2);w.castShadow=true;
  }
  part(g,G.box,M.edge,-1.33,.10,.42,.10,1.45,5.15);
  part(g,G.box,M.edge,1.33,.10,.42,.10,1.45,5.15);
  part(g,G.box,M.lampR,-.68,-.06,3.22,.24,.18,.05);
  part(g,G.box,M.lampB,.68,-.06,3.22,.24,.18,.05);
  return g;
 }
 Object.assign(KINDS,{
  escudop:['un escudo táctico',[.9,1.25,.12],'#7290a0',12],
  helicoptero:['un helicóptero',[2.6,1.8,5.6],'#202a32',280],
  blindado:['un transporte blindado',[2.8,2.7,7.1],'#202830',520]
 });
 Object.assign(BUILD,{escudop:buildShield,helicoptero:buildHelicopter,blindado:buildTruck});

 // ---------------------------------------------------------------------------
 // Combos y estilo.
 const STYLE_NAMES=['Bien','Genial','Brutal','Imparable','Leyenda'];
 const STYLE_VALUE={
  grab:5,catch:18,throw:12,crush:22,blast:18,wave:22,push:22,bolt:24,ice:22,mag:20,
  torn:24,timestop:20,ret:28,disarm:25,fire:18,handFire:14,deflect:24,levThrow:24,
  mega:35,megaThrow:45,special:35,block:12,derribo:28,crash:45
 };
 const style={score:0,best:0,combo:0,rank:0,bestRank:0,mult:1,last:'',timer:0,flash:0,lastAt:Object.create(null)};
 function hasPerk(n){return campaign.done.has(n-1)}
 function styleReset(){
  style.score=0;style.best=0;style.combo=0;style.rank=0;style.bestRank=0;style.mult=1;
  style.last='';style.timer=0;style.flash=0;style.lastAt=Object.create(null);
 }
 function styleAction(name){
  const value=STYLE_VALUE[name];if(!value||state!=='play')return;
  const now=performance.now();if(now-(style.lastAt[name]||0)<320)return;style.lastAt[name]=now;
  const live=style.timer>0,different=name!==style.last;
  if(!live){style.combo=0;style.last=''}
  if(different){style.combo++;style.timer=4;style.last=name}else style.timer=Math.max(style.timer,2.2);
  style.rank=style.combo>=10?4:style.combo>=7?3:style.combo>=4?2:style.combo>=2?1:0;
  const cap=hasPerk(4)?6:5;
  style.mult=Math.min(cap,style.rank+1+(style.rank===4&&style.combo>=14?1:0));
  style.score+=Math.max(1,Math.round(value*(different?1:.18)*style.mult));
  style.best=Math.max(style.best,style.score);style.bestRank=Math.max(style.bestRank,style.rank);style.flash=1;
 }
 function styleHit(){
  if(state!=='play'||P.shield)return;
  style.rank=Math.max(0,style.rank-1);style.combo=style.rank===0?0:[2,4,7,10][style.rank-1];
  style.mult=Math.min(hasPerk(4)?6:5,style.rank+1);style.timer=Math.min(style.timer,2);style.flash=-1;
 }
 EXT.events.push(name=>{try{styleAction(name)}catch(e){logError('style-event',e)}});

 // Encadena las funciones existentes para convivir con las otras extensiones.
 const hitPlayerBeforeExtras=hitPlayer;
 hitPlayer=function(d,p){
  try{styleHit();if(hasPerk(2))d*=.85}catch(e){logError('hit-player',e)}
  return hitPlayerBeforeExtras(d,p);
 };

 // ---------------------------------------------------------------------------
 // Bullet time cinematografico y remate.
 const cine={amount:0,force:0,cool:0,lastThreats:0};
 const camBaseP=cam.position.clone(),camBaseQ=cam.quaternion.clone();
 const camEuler=new THREE.Euler(),camDriftQ=new THREE.Quaternion();
 const projA=new THREE.Vector3(),projB=new THREE.Vector3(),tail=new THREE.Vector3();
 const xyA=[0,0,0],xyB=[0,0,0];
 function restoreCamera(){
  cam.position.copy(camBaseP);cam.quaternion.copy(camBaseQ);cine.amount=0;cine.force=0;
 }
 function updateCinema(dt){
  cine.force=Math.max(0,cine.force-dt);cine.cool=Math.max(0,cine.cool-dt);
  const target=(stopOn||slow<.5||cine.force>0)?1:0;
  cine.amount+=(target-cine.amount)*Math.min(1,dt*(target?4.2:3));
 }
 function applyCameraDrift(){
  const a=cine.amount;
  cam.position.copy(camBaseP);cam.position.x+=Math.sin(performance.now()*.00047)*.35*a;
  cam.position.y+=Math.sin(performance.now()*.00031)*.035*a;
  camEuler.set(0,Math.sin(performance.now()*.00039)*.010*a,Math.sin(performance.now()*.00061)*.013*a,'XYZ');
  camDriftQ.setFromEuler(camEuler);cam.quaternion.copy(camBaseQ).multiply(camDriftQ);
 }
 function project(v,scratch,out){
  scratch.copy(v).project(cam);if(scratch.z>1||scratch.z<-1)return 0;
  out[0]=(scratch.x+1)*.5*innerWidth;out[1]=(1-scratch.y)*.5*innerHeight;out[2]=scratch.z;return 1;
 }
 function finalHit(){
  if(cine.cool>0)return;cine.cool=1.5;cine.force=1.4;cine.amount=Math.max(cine.amount,.86);
  slowFor(.12,1.4);big('¡Remate!',1.25);tone(72,.7,'sine',.055,0,38);
 }
 function activeThreats(){
  let n=0;
  if(riv&&riv.hp>0)n++;
  for(let i=0;i<objs.length;i++){
   const o=objs[i];if(!o.alive)continue;
   if((o.drive&&!o.held&&!o.fly&&o.asleep)||(o.cop&&!o.cop.down&&!o.cop.unarmed)||(o.alertHeli&&!o.alertHeli.crashed)||(o.alertTruck&&!o.alertTruck.unloaded&&!o.alertTruck.neutral))n++;
  }
  return n;
 }
 const hitRivalBeforeExtras=hitRival;
 hitRival=function(d,p){
  const before=riv&&riv.hp;const result=hitRivalBeforeExtras(d,p);
  try{if(before>0&&riv&&riv.hp<=0)finalHit()}catch(e){logError('rival-remate',e)}
  return result;
 };

 // ---------------------------------------------------------------------------
 // Nivel de alerta.
 const HEAT_STEP=75;
 const chaosValue={throw:12,crush:25,mega:55,fire:10,handFire:8};
 const alertState={active:0,level:0,max:0,points:0,calm:0,decay:0,spawnT:0,elapsed:0,takedowns:0,reached5:0,stage5Grace:0,ended:0,reason:''};
 function resetAlert(startLevel){
  alertState.active=MODE==='city'||MODE==='alerta';alertState.level=startLevel||0;alertState.max=alertState.level;
  alertState.points=alertState.level*HEAT_STEP;alertState.calm=0;alertState.decay=0;alertState.spawnT=12;
  alertState.elapsed=0;alertState.takedowns=0;alertState.reached5=0;alertState.stage5Grace=0;alertState.ended=0;alertState.reason='';
 }
 function spawnFoot(count){
  for(let i=0;i<count;i++){
   const side=i%2?-1:1,z=-12-Math.random()*50,x=side*(20+Math.random()*1.5);
   const o=addObj('poli',x,undefined,z);o.alertUnit=1;
   o.cop={t:.7+Math.random(),st:'idle',down:0,walk:[side*(7+Math.random()*3),z+(Math.random()-.5)*8]};
  }
 }
 function attachShield(o){
  const s=buildShield();s.position.set(-.39,.20,.24);s.rotation.y=-.08;o.m.add(s);
  o.cop.shieldOn=1;o.cop.shieldMesh=s;o.cop.alertTactical=1;
 }
 function spawnTacticalAt(x,z,walk){
  const o=addObj('poli',x,undefined,z);o.alertUnit=1;
  o.cop={t:.6+Math.random()*.8,st:'idle',down:0,rate:.68,walk:walk||null};attachShield(o);return o;
 }
 function spawnTactical(count){
  for(let i=0;i<count;i++){
   const side=i%2?-1:1,z=-18-Math.random()*42,x=side*(20+Math.random());
   spawnTacticalAt(x,z,[side*(6+Math.random()*3),z+(Math.random()-.5)*6]);
  }
 }
 function spawnAlertPatrol(){const o=spawnPatrol(-96-Math.random()*12);o.alertUnit=1;return o}
 function spawnHelicopter(){
  if(objs.some(o=>o.alive&&o.alertHeli&&!o.alertHeli.crashed))return;
  const a=Math.random()*Math.PI*2,o=addObj('helicoptero',Math.cos(a)*16,13.5,-42+Math.sin(a)*16,{asleep:true});
  o.alertUnit=1;o.alertHeli={angle:a,shot:1.4+Math.random(),crashed:0,detached:0,fallT:0};return o;
 }
 function spawnTruck(){
  if(objs.some(o=>o.alive&&o.alertTruck&&!o.alertTruck.neutral))return;
  const o=addObj('blindado',4.2,undefined,-96,{asleep:true});o.alertUnit=1;
  o.alertTruck={tz:-30,sp:12,unloaded:0,neutral:0};siren();return o;
 }
 function unloadTruck(o){
  const t=o.alertTruck;if(!t||t.unloaded)return;t.unloaded=1;o.asleep=true;
  const spots=[[-2.2,1.2],[2.2,1.2],[-2.2,-1.2],[2.2,-1.2]];
  for(let i=0;i<spots.length;i++){
   const x=clamp(o.p.x+spots[i][0],-BND.x+1,BND.x-1),z=o.p.z+spots[i][1];
   spawnTacticalAt(x,z,[clamp(x+(Math.random()-.5)*5,-10,10),-10-Math.random()*13]);
  }
  tone(260,.16,'square',.025);tone(390,.18,'square',.02,.18);say('¡Desciende el equipo táctico!');
 }
 function spawnForLevel(level){
  if(!alertState.active)return;
  if(level===1)spawnFoot(2);
  else if(level===2){spawnAlertPatrol();siren()}
  else if(level===3)spawnTactical(2);
  else if(level===4){spawnHelicopter();spawnAlertPatrol();siren()}
  else if(level===5){alertState.reached5=1;spawnTruck();big('¡Alerta maxima!',1.2)}
 }
 function setAlertLevel(level){
  level=clamp(level,0,5);const old=alertState.level;if(level===old)return;
  alertState.level=level;alertState.max=Math.max(alertState.max,level);alertState.spawnT=10;
  if(level>old)for(let n=old+1;n<=level;n++)spawnForLevel(n);
  say(level?'Alerta '+level:'Zona tranquila');
 }
 function addHeat(amount){
  if(!alertState.active||state!=='play')return;
  alertState.calm=0;alertState.decay=0;alertState.points=Math.min(HEAT_STEP*5,alertState.points+amount);
  setAlertLevel(Math.min(5,Math.floor(alertState.points/HEAT_STEP)));
 }
 function ripShield(){
  if(!held||!held.cop||!held.cop.shieldOn)return;
  const cop=held,c=cop.cop;c.shieldOn=0;held=null;cop.held=null;cop.own=null;cop.fly=0;
  if(c.shieldMesh&&c.shieldMesh.parent)c.shieldMesh.parent.remove(c.shieldMesh);c.shieldMesh=null;
  const s=addObj('escudop',cop.p.x,cop.p.y+.28,cop.p.z+.25);s.m.rotation.copy(cop.m.rotation);
  s.v.set((Math.random()-.5)*5,4.8,4+Math.random()*2);s.fly=1;s.own='p';s.spin.set(3,5,2);
  say('¡Le quitaste el escudo!');tone(520,.16,'triangle',.04,0,980);ring(s.p.clone(),'#bfe8ff',2,.35);styleAction('disarm');
 }
 function crashHelicopter(o){
  const h=o.alertHeli;if(!h||h.crashed)return;h.crashed=1;alertState.takedowns++;
  burst(o.p.clone().setY(Math.max(.5,o.p.y)),'#ffb060',45,11);flatRing(o.p.clone().setY(.15),'#e8d7bf',7,.8);
  noise(1.2,.45,260);tone(52,1.1,'sawtooth',.09,0,28);shake=Math.max(shake,.72);big('¡Helicóptero neutralizado!',1.15);
  styleAction('crash');addHeat(38);killObj(o);
  if((wave||MODE==='alerta')&&!activeThreats())finalHit();
 }
 function updateAlertVehicles(sdt){
  for(let i=0;i<objs.length;i++){
   const o=objs[i];if(!o.alive)continue;
   if(o.alertHeli){
    const h=o.alertHeli,rot=o.m.userData.mainRotor,tailRotor=o.m.userData.tailRotor;
    if(rot)rot.rotation.y+=sdt*18;if(tailRotor)tailRotor.rotation.z+=sdt*24;
    if(o.held&&!h.detached){h.detached=1;o.asleep=false;say('¡El helicóptero pierde control!')}
    if(!h.detached&&!o.held&&!o.fly){
     h.angle+=sdt*.22;o.asleep=true;o.p.set(Math.cos(h.angle)*16,13.5+Math.sin(h.angle*1.7)*1.1,-42+Math.sin(h.angle)*18);
     o.m.position.copy(o.p);o.m.rotation.y=-h.angle;
     h.shot-=sdt;if(h.shot<=0){h.shot=2.2+Math.random()*1.6;
      const from=o.p.clone().add(new V(0,-.42,0)),target=cam.position.clone().add(new V((Math.random()-.5)*.45,-.10,0));
      const s=shoot(from,target,'r',8,'#ffcf72',.065,24,1);s.src=o;burst(from,'#fff0a0',6,2);tone(115,.12,'square',.04,0,58);
     }
    }else if(h.detached&&!o.held){h.fallT+=sdt;if(o.p.y<=o.hh+.08||(h.fallT>.5&&!o.fly&&o.v.lengthSq()<2))crashHelicopter(o)}
   }
   if(o.alertTruck){
    const t=o.alertTruck;
    if((o.held||o.fly||!o.asleep)&&!t.unloaded&&!t.neutral){t.neutral=1;alertState.takedowns++;say('¡Transporte neutralizado!');styleAction('derribo')}
    if(!t.unloaded&&!t.neutral){const d=t.tz-o.p.z;o.p.z+=Math.min(t.sp,Math.max(2,d*1.35))*sdt;o.m.position.copy(o.p);if(d<.35)unloadTruck(o)}
   }
  }
 }
 function reinforce(){
  const l=alertState.level;if(l<=0||l>=5)return;
  const wanted=[0,2,3,4,5][l];if(activeThreats()>=wanted)return;
  if(l===1)spawnFoot(1);else if(l===2)spawnAlertPatrol();else if(l===3)spawnTactical(1);else if(l===4)spawnHelicopter();
 }
 function updateAlert(sdt,dt){
  if(!alertState.active)return;
  ripShield();updateAlertVehicles(sdt);alertState.elapsed+=dt;alertState.calm+=dt;alertState.spawnT-=dt;
  if(alertState.spawnT<=0){alertState.spawnT=14+Math.random()*5;reinforce()}
  if(alertState.level>0&&alertState.calm>8&&(MODE==='city'||!alertState.reached5)){
   alertState.decay+=dt;if(alertState.decay>=12){alertState.decay=0;alertState.points=Math.max(0,(alertState.level-1)*HEAT_STEP);setAlertLevel(alertState.level-1)}
  }
 }
 EXT.events.push(name=>{try{if(chaosValue[name])addHeat(chaosValue[name])}catch(e){logError('heat-event',e)}});
 EXT.copDown.push(o=>{
  try{
   if(alertState.active){alertState.takedowns++;addHeat(30);styleAction('derribo')}
   queueMicrotask(()=>{try{if((wave||MODE==='alerta')&&!bankQ.length&&!activeThreats())finalHit()}catch(e){logError('cop-remate',e)}});
  }catch(e){logError('cop-down',e)}
 });

 EXT.modes.alerta={
  fight:true,
  start(){
   try{
    resetWorld();buildStreet();BIG=1;setArena(true);roofG.visible=false;bankG.visible=false;streetG.visible=true;
    resetAlert(1);spawnForLevel(1);$('rnd').textContent='PERSECUCIÓN · 3:00';$('rname').textContent='FUERZAS TÁCTICAS';
    state='play';big('¡Provoca el nivel 5!',1.35);say('Mano o clic para lanzar; voz, teclas u otra mano para poderes');
   }catch(e){logError('alerta-start',e);state='menu';$('menu').hidden=false}
  },
  update(sdt,dt){
   try{
    if(alertState.ended)return;const left=Math.max(0,180-alertState.elapsed),m=Math.floor(left/60),s=Math.floor(left%60);
    $('rnd').textContent='PERSECUCIÓN · '+m+':'+String(s).padStart(2,'0');
    if(alertState.reached5&&!activeThreats())alertState.stage5Grace+=dt;else alertState.stage5Grace=0;
    if(alertState.stage5Grace>1){alertState.ended=1;alertState.reason='clear';finish(1)}
    else if(alertState.elapsed>=180){alertState.ended=1;alertState.reason='time';finish(1)}
   }catch(e){logError('alerta-update',e)}
  },
  finish(win){
   const names=['Eco','Pulso','Vendaval','Centella','Tormenta'],rank=names[clamp(alertState.max-1,0,4)];
   if(win)return['¡Persecución superada!','Rango '+rank+'. '+(alertState.reason==='clear'?'Despejaste el nivel 5.':'Sobreviviste tres minutos.')+' Mano/clic: lanza; otra mano, voz o teclas: poderes.'];
   return['La ciudad te detuvo','Rango '+rank+'. Llegaste al nivel '+alertState.max+'. Usa mano/clic, voz o teclas para combinar poderes.'];
  }
 };
 EXT.addMode('alerta','🚨 Persecución','Causa caos y sobrevive mientras sube el nivel de alerta',true);

 // ---------------------------------------------------------------------------
 // Historia y ventajas persistentes.
 const CHAPTERS=[
  {title:'El banco',mode:'bank',story:'Iria Soto entrega paquetes de noche cuando descubre que puede mover metal sin tocarlo. En el Banco Aurora encuentra la primera pista del Consorcio Nadir, una red que compra el silencio de la ciudad.',perk:'Recuperas energía 30% más rápido.'},
  {title:'La bodega',mode:'sigilo',story:'Una guia de reparto conduce a Iria hasta una bodega sin registro. Debe entrar sin levantar la alarma y recuperar la lista de personas vigiladas por Nadir.',perk:'Recibes 15% menos de daño.'},
  {title:'La avenida',mode:'alerta',story:'La lista revela un traslado en plena avenida. Iria atrae a las fuerzas corruptas hacia ella para abrir una ruta segura a quienes huyen.',perk:'La parada de tiempo dura cerca de 5 s.'},
  {title:'La azotea',mode:'espadas',story:'En la azotea de una torre de comunicaciones la espera el ejecutor de Nadir. Iria solo tiene una hoja, su pulso mental y la verdad que consiguió proteger.',perk:'El multiplicador de estilo puede llegar a x6.'},
  {title:'La ciudad',mode:'max',story:'Nadir activa a toda su estructura para borrar las pruebas. Iria convierte la ciudad en un tablero y decide que su poder servira para exponerlos, no para reemplazarlos.',perk:'Historia completa: todas las ventajas siguen activas.'}
 ];
 function loadDone(){
  const out=new Set();try{const raw=localStorage.getItem('pm_hist');if(!raw)return out;
   if(/^\d+$/.test(raw)){const n=clamp(parseInt(raw,10)||0,0,5);for(let i=0;i<n;i++)out.add(i);return out}
   const data=JSON.parse(raw),a=Array.isArray(data)?data:data.done;if(Array.isArray(a))for(const n of a)if(Number.isInteger(n)&&n>=0&&n<5)out.add(n);
  }catch(e){}return out;
 }
 const campaign={done:loadDone(),active:null,overlay:null};
 function saveDone(){try{localStorage.setItem('pm_hist',JSON.stringify({done:Array.from(campaign.done).sort()}))}catch(e){}}
 function chapterAvailable(c){return c.mode==='bank'||c.mode==='max'||!!EXT.modes[c.mode]}
 function nextChapter(){for(let i=0;i<CHAPTERS.length;i++)if(!campaign.done.has(i)&&chapterAvailable(CHAPTERS[i]))return i;return-1}
 function perkText(){
  const a=[];for(let i=0;i<4;i++)if(campaign.done.has(i))a.push(CHAPTERS[i].perk);
  return a.length?'Ventajas activas: '+a.join(' '):'Ventaja activa: ninguna todavía.';
 }
 function makeStoryOverlay(){
  const ov=document.createElement('div');ov.id='historiaOv';ov.className='ov';ov.hidden=true;
  const card=document.createElement('div');card.className='card';
  const h=document.createElement('h1'),p=document.createElement('p'),perk=document.createElement('p'),hint=document.createElement('p');
  perk.style.color='#8fffb7';hint.style.fontSize='13px';hint.textContent='Controles: mano cerrada o clic para agarrar; otra mano, voz o teclas para activar poderes.';
  const play=document.createElement('button');play.type='button';play.textContent='Jugar capítulo';
  const close=document.createElement('button');close.type='button';close.className='sec';close.textContent='Cerrar';
  card.append(h,p,perk,hint,play,close);ov.appendChild(card);document.body.appendChild(ov);
  close.addEventListener('click',()=>{ov.hidden=true});
  play.addEventListener('click',()=>{
   const idx=Number(play.dataset.chapter);if(!Number.isInteger(idx)||!CHAPTERS[idx]||!chapterAvailable(CHAPTERS[idx]))return;
   campaign.active={index:idx,mode:CHAPTERS[idx].mode};ov.hidden=true;go(CHAPTERS[idx].mode);
  });
  campaign.overlay={ov,h,p,perk,play};return campaign.overlay;
 }
 function openStory(){
  try{
   const ui=campaign.overlay||makeStoryOverlay(),idx=nextChapter();ui.ov.hidden=false;
   if(idx<0){ui.h.textContent='Historia completa';ui.p.textContent='Iria entrego las pruebas y la ciudad ya conoce al Consorcio Nadir. Puedes volver a cualquier modo desde el menu.';ui.perk.textContent=perkText();ui.play.hidden=true;return}
   const c=CHAPTERS[idx];ui.h.textContent='Capítulo '+(idx+1)+' · '+c.title;ui.p.textContent=c.story;
   ui.perk.textContent=perkText()+' Al completar: '+c.perk;ui.play.hidden=false;ui.play.dataset.chapter=String(idx);
  }catch(e){logError('historia-card',e)}
 }
 const historyButton=EXT.addMode('historia','📖 Historia','Cinco misiones, una ciudad, tu mente',true);
 if(historyButton.parentNode)historyButton.parentNode.insertBefore(historyButton,historyButton.parentNode.firstChild);
 historyButton.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();openStory()},{capture:true});
 addEventListener('keydown',e=>{if(e.key==='Escape'&&campaign.overlay&&!campaign.overlay.ov.hidden)campaign.overlay.ov.hidden=true});

 function addNextChapterButton(){
  const card=$('end').querySelector('.card');if(!card||card.querySelector('#histNext'))return;
  if(nextChapter()<0)return;const b=document.createElement('button');b.id='histNext';b.type='button';b.textContent='Siguiente capítulo';
  b.addEventListener('click',()=>{$('end').hidden=true;openStory()});card.appendChild(b);
 }
 function removeNextButton(){const b=document.getElementById('histNext');if(b)b.remove()}

 // ---------------------------------------------------------------------------
 // Actualizacion y dibujo comun. Todo queda protegido por try/catch.
 EXT.start.push(m=>{
  try{
   restoreCamera();cine.lastThreats=0;styleReset();removeNextButton();
   if(campaign.active&&campaign.active.mode!==m)campaign.active=null;
   if(m==='city')resetAlert(0);else if(m!=='alerta'){alertState.active=0;alertState.level=0}
  }catch(e){logError('start',e)}
 });
 EXT.update.push((sdt,dt)=>{
  try{
   if(style.timer>0){style.timer-=dt;if(style.timer<=0){style.combo=0;style.rank=0;style.mult=1;style.last=''}}
   style.flash*=Math.max(0,1-dt*3.5);
   if(hasPerk(1))P.st=Math.min(100,P.st+3.9*dt);
   if(hasPerk(3)&&stopOn)offStopT=Math.max(0,offStopT-dt*.3);
   updateCinema(dt);if(MODE==='city'||MODE==='alerta')updateAlert(sdt,dt);
   if(wave||MODE==='alerta'){
    const threats=activeThreats()+(MODE==='bank'?bankQ.length:0);
    if(cine.lastThreats>0&&threats===0)finalHit();cine.lastThreats=threats;
   }else cine.lastThreats=0;
  }catch(e){logError('update',e)}
 });

 function drawStar(ctx,x,y,r,on){
  ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.46:r,px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.closePath();
  ctx.fillStyle=on?'#ffcf4a':'rgba(255,255,255,.16)';ctx.fill();ctx.strokeStyle=on?'#fff0a0':'rgba(255,255,255,.25)';ctx.lineWidth=1.5;ctx.stroke();
 }
 function drawCinematic(ctx,w,h){
  const a=cine.amount;if(a<.02)return;
  ctx.fillStyle='rgba(86,125,160,'+(.095*a)+')';ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  for(let i=0;i<shots.length;i++){
   const s=shots[i],speed=Math.sqrt(s.v.lengthSq());if(!project(s.p,projA,xyA)||speed<.1)continue;
   tail.copy(s.p).addScaledVector(s.v,-Math.min(4,.7+speed*.09)/speed);if(!project(tail,projB,xyB))continue;
   ctx.strokeStyle=s.owner==='r'?'rgba(255,190,105,'+(.85*a)+')':'rgba(155,255,215,'+(.85*a)+')';ctx.lineWidth=s.bul?2.4:3.6;
   ctx.beginPath();ctx.moveTo(xyA[0],xyA[1]);ctx.lineTo(xyB[0],xyB[1]);ctx.stroke();
  }
  for(let i=0;i<objs.length;i++){
   const o=objs[i],v2=o.v.lengthSq();if(!o.alive||!o.fly||v2<20||!project(o.p,projA,xyA))continue;
   const speed=Math.sqrt(v2);tail.copy(o.p).addScaledVector(o.v,-Math.min(3.5,.35+speed*.07)/speed);if(!project(tail,projB,xyB))continue;
   ctx.strokeStyle='rgba(205,232,255,'+(.38*a)+')';ctx.lineWidth=clamp(o.r*2,1.2,5);
   ctx.beginPath();ctx.moveTo(xyA[0],xyA[1]);ctx.lineTo(xyB[0],xyB[1]);ctx.stroke();
  }
  ctx.globalCompositeOperation='source-over';
  const bh=Math.min(76,h*.105)*a;ctx.fillStyle='rgba(2,5,9,'+(.96*a)+')';ctx.fillRect(0,0,w,bh);ctx.fillRect(0,h-bh,w,bh);
 }
 function drawAlert(ctx,w){
  if(!alertState.active)return;const cx=w/2,y=62,r=11,gap=27;
  ctx.fillStyle='rgba(5,9,13,.74)';ctx.fillRect(cx-93,y-27,186,54);ctx.textAlign='center';ctx.font='800 11px system-ui';ctx.fillStyle='#d8e1e8';ctx.fillText('NIVEL DE ALERTA',cx,y-10);
  for(let i=0;i<5;i++)drawStar(ctx,cx+(i-2)*gap,y+8,r,i<alertState.level);
 }
 function drawStyle(ctx,w,h){
  if(state!=='play')return;const x=w-18,y=Math.min(150,h*.22),rank=STYLE_NAMES[style.rank];
  ctx.textAlign='right';ctx.font='800 11px system-ui';ctx.fillStyle='#b8c5cf';ctx.fillText('ESTILO',x,y);
  ctx.font='900 '+(20+style.rank*2)+'px system-ui';ctx.fillStyle=style.flash<0?'#ff7b72':style.rank>2?'#ffd46a':'#8fffc0';ctx.fillText(rank,x,y+28);
  ctx.font='800 15px system-ui';ctx.fillStyle='#fff';ctx.fillText(style.score.toLocaleString('es-MX')+' · x'+style.mult,x,y+49);
  ctx.fillStyle='rgba(255,255,255,.16)';ctx.fillRect(x-150,y+58,150,5);ctx.fillStyle='#5dff9a';ctx.fillRect(x-150,y+58,150*clamp(style.timer/4,0,1),5);
 }
 EXT.draw.push((ctx,w,h)=>{
   try{drawCinematic(ctx,w,h);drawAlert(ctx,w);drawStyle(ctx,w,h);
   if(alertState.active&&state==='play'){ctx.textAlign='center';ctx.font='600 12px system-ui';ctx.fillStyle='rgba(235,245,250,.84)';ctx.fillText('Mano/clic: lanza · otra mano o voz/teclas: poderes',w/2,h-18)}
   queueMicrotask(()=>{try{applyCameraDrift()}catch(e){logError('camera-drift',e)}});
  }catch(e){logError('draw',e);ctx.globalCompositeOperation='source-over'}
 });

 EXT.finish.push((win,mode)=>{
  try{
   restoreCamera();removeNextButton();
   const active=campaign.active&&campaign.active.mode===mode?campaign.active:null;
   if(active&&win){campaign.done.add(active.index);saveDone();campaign.active=null}
   queueMicrotask(()=>{
    try{
     const p=$('endP');if(p&&style.best>0)p.textContent+=(p.textContent?' · ':'')+'Mejor estilo: '+style.best.toLocaleString('es-MX')+' ('+STYLE_NAMES[style.bestRank]+').';
     if(active&&win)addNextChapterButton();
    }catch(e){logError('finish-dom',e)}
   });
  }catch(e){logError('finish',e)}
 });
 for(const id of['bMenu','toMenu']){const b=$(id);if(b)b.addEventListener('click',()=>{restoreCamera();campaign.active=null})}
})();
