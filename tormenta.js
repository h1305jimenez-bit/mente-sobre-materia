// Cada día local tiene las mismas seis formaciones. La partida conserva su
// fecha de inicio si cruza la medianoche. No necesita servidor de puntuaciones.
const TORMENTA=(()=>{
 const T=THREE, GOLD='#ffbf79', BLUE='#68e3ff', HOT='#ff764b';
 const WAVE_NAMES=['Umbral','Corriente','Tempestad'];
 const RECORD='mente.tormenta.v1';
 const pool=[], shots=new Map(), direction=new V(), sky=new V(0,16,-24);
 let run,group,spot;
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 // La descarga nace en el núcleo y se ramifica hacia la nube. Una sola
 // geometría por núcleo, con el mismo trazado en el asfalto y en el cielo.
 function lightning(i){
  const points=[];
  // Generar las ramas largas primero y añadir irregularidades cada vez
  // menores. Esta semilla es independiente del orden del reto diario.
  let seed=(i+31)*1727;
  function noise(){
   seed=Math.imul(48271,seed)>>>0;
   return seed/4294967296-.5;
  }
  function path(a,b,level,width,main){
   if(!level){
    points.push(a.x,a.y,a.z,b.x,b.y,b.z);
    return;
   }
   const mid=a.clone().lerp(b,.5);
   mid.x+=noise()*width;
   mid.y+=noise()*width*.38;
   mid.z+=noise()*width*.68;
   path(a,mid,level-1,width*.59,main);
   path(mid,b,level-1,width*.59,main);
   if(main&&level>=4&&level<=6&&noise()>.07){
    const end=mid.clone().add(new V((noise()>.0?1:-1)*width,width*(.6+noise()),-.6));
    path(mid,end,4,width*.58,false);
   }
  }
  path(new V(),new V(noise()*8,22,-7),7,6,true);
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));
  return new T.LineSegments(mesh,new T.LineBasicMaterial({
   color:0x99dcff,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending
  }));
 }

 function dayKey(){
  const date=new Date();
  return date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate();
 }
 function record(){
  try{return JSON.parse(localStorage.getItem(RECORD))||{}}catch{return {}}
 }
 function pitch(){
  const best=record();
  return 'Reto diario · Atrapa un núcleo y lánzalo contra otro. Sobrevive a tres oleadas.'+
   (best.day===dayKey()?' Tu récord de hoy es de '+best.points+' puntos.':'');
 }
 function random(){
  run.seed=(Math.imul(run.seed,1664525)+1013904223)>>>0;
  return run.seed/4294967296;
 }

 // Cuatro modelos reutilizables con un corazón de plasma y dos aros metálicos.
 function prepare(){
  if(group)return;
  group=new T.Group();
  group.name='Tormenta';
  spot=new T.PointLight(col(BLUE),1,8,1.8);
  group.add(spot);
  const shell=new T.IcosahedronGeometry(.21,1);
  const arc=new T.TorusGeometry(.335,.026,6,36,Math.PI*1.62);
  const metal=new T.MeshStandardMaterial({color:col('#b2c6da'),metalness:.74,roughness:.27});
  const core=new T.SphereGeometry(.136,16,12);
  const white=new T.MeshBasicMaterial({color:0xffffff});
  for(let i=0;i<4;i++){
   const m=new T.Group(),bands=new T.Group();
   const shine=glowSprite(BLUE,3.45,.96);
   const arcLight=lightning(i);
   m.visible=arcLight.visible=false;
   group.add(arcLight);
   const edge=new T.MeshBasicMaterial({color:col(BLUE),wireframe:true,transparent:true,opacity:.86});
   for(let j=0;j<2;j++){
    const ring=new T.Mesh(arc,metal);
    ring.rotation.set(.57+j*1.28,j*.85,j*2.95);
    bands.add(ring);
   }
   bands.add(new T.Mesh(shell,edge));
   m.add(shine,bands,new T.Mesh(core,white));
   group.add(m);
   pool.push({kind:'nucleo',name:'núcleo',r:.34,mass:.5,p:new V(),v:new V(),m,bands,shine,edge,arcLight,
    alive:false,trail:[],start:new V()});
  }
 }

 function start(){
  prepare();
  S.add(group);
  const day=dayKey();
  run={day,seed:day,round:-1,points:0,chain:0,best:0,cleared:0,hits:0,perfect:0,delay:0,notice:'',ttl:0};
  $('br').style.visibility='visible';
  $('againPause').textContent='Reiniciar reto';
  next();
  hud();
 }
 function next(){
  run.round++;
  run.wave=Math.floor(run.round/2);
  run.delay=0;
  RESONANCIA.thunder(sky);
  const size=run.wave+2, mirror=random()>.5?1:-1;
  const order=Array.from({length:size},(_,i)=>i);
  for(let i=size-1;i>0;i--){
   const j=Math.floor(random()*(i+1));
   [order[i],order[j]]=[order[j],order[i]];
  }
  if(run.round%2===0){
   big(WAVE_NAMES[run.wave].toUpperCase(),1);
   P.st=100;
   tone(110,.78,'sine',.07,0,165);
  }
  for(const [i,slot] of order.entries()){
   const o=pool[i];
   Object.assign(o,{alive:true,held:null,fly:0,own:null,phase:'in',t:0,late:false,
    duration:6.4-run.wave*.78+i*1.25,
    lane:mirror*(slot-(size-1)/2)*(size===2?.78:size===3?.52:.39),
    altitude:.15+random()*.25,wind:random()*Math.PI*2});
   o.trail.length=0;
   o.m.visible=true;
   o.arcLight.visible=false;
   approach(o);
   o.m.position.copy(o.p);
   RESONANCIA.fly(o.p,true);
  }
 }
 function clear(){
  if(!run)return;
  for(const o of pool){
   if(held===o)held=null;
   o.alive=o.m.visible=o.arcLight.visible=false;
   o.held=null;
   o.trail.length=0;
  }
  shots.clear();
  S.remove(group);
  run=null;
 }
 function approach(o){
  const f=Math.min(1,o.t/o.duration), k=f*f;
  const depth=14-12.1*k;
  // Limitar el ángulo mantiene las trayectorias al alcance en pantallas estrechas.
  const swing=.105*Math.sin(o.wind+f*4.7);
  const x=(o.lane+swing)*Math.min(.86,1/cam.projectionMatrix.elements[0]);
  const y=(o.altitude+.112*Math.cos(o.wind+5*f))*(1-.85*k);
  o.p.set(depth*x,1.6+depth*y,-depth);
 }
 function closest(x,y,radius=Infinity){
  let best=null;
  for(const o of pool){
   if(!o.alive||o===held||o.phase!=='in')continue;
   const [sx,sy]=toScreen(o.p);
   const dist=Math.hypot(sx-x,sy-y);
   if(dist<radius){best=o;radius=dist}
  }
  return best;
 }
 function pick(x,y){return closest(x,y,Math.min(85,Math.max(42,innerHeight*.087)))}
 function target(){return (closest(H.x,H.y)?.p||sky).clone()}

 function notice(text){
  run.notice=text;
  run.ttl=1.15;
 }
 function remove(o){
  o.alive=o.m.visible=o.arcLight.visible=false;
  o.trail.length=0;
 }
 function resolve(o,points){
  remove(o);
  run.chain++;
  run.best=Math.max(run.best,run.chain);
  run.cleared++;
  const multiplier=Math.min(5,run.chain);
  run.points+=points*multiplier;
  P.st=Math.min(100,P.st+8);
  ring(o.p,GOLD,3,.42);
  burst(o.p,GOLD,16,5);
  RESONANCIA.hit(o.p,1,.65);
  tone(280+multiplier*64,.28,'triangle',.052,.02,620+multiplier*95);
 }
 function hit(o,charged){
  resolve(o,150);
  notice('Intercepción');
  if(charged){
   const other=closest(...toScreen(o.p).slice(0,2));
   if(other){
    resolve(other,150);
    notice('Doble impacto');
   }
  }
 }
 function release(o,fast,charged){
  // Soltar devuelve el núcleo a su trayectoria, también al pausar o perder la mano.
  if(o.kind==='nucleo'){
   if(!fast){
    o.phase='in';
    o.trail.length=0;
    return true;
   }
   o.phase='out';
   o.start.copy(o.p);
   o.elapsed=0;
   o.target=closest(H.x,H.y);
   o.charged=charged;
   RESONANCIA.fly(o.p);
   ev('throw');
   return true;
  }
  const other=closest(H.x,H.y);
  if(fast&&other)shots.set(o,{target:other,charged:charged||o.mass>=60,t:0});
  return false;
 }
 function guide(dt){
  for(const [o,shot] of shots){
   shot.t+=dt;
   if(!o.alive||!o._av||o.held||shot.t>2||!shot.target.alive||shot.target.phase!=='in'){
    shots.delete(o);
    continue;
   }
   if(dt&&!o._av.suspended&&!o._av.wasHeld){
    direction.copy(shot.target.p).sub(o.p).normalize().multiplyScalar(o.mass>=60?17:24);
    o.rb.setLinvel(direction,true);
   }
  }
 }
 function update(sdt,dt){
  run.ttl=Math.max(0,run.ttl-dt);
  guide(sdt);
  let nearest=null;
  for(const o of pool){
   if(!o.alive)continue;
   if(held===o&&o.phase==='in'){
    o.phase='held';
    o.late=!stopOn&&o.t/o.duration>=.76;
    if(o.late)notice('¡En el último instante!');
    o.trail.length=0;
   }
   if(o.phase==='in'){
    o.t+=sdt;
    if(sdt)approach(o);
    if(!nearest||o.t/o.duration>nearest.t/nearest.duration)nearest=o;
   }else if(o.phase==='out'){
    o.elapsed+=sdt;
    const k=Math.min(1,o.elapsed/.38);
    const other=o.target?.alive&&o.target.phase==='in'?o.target:null;
    o.p.copy(o.start).lerp(other?other.p:sky,k);
    o.p.y+=Math.sin(k*Math.PI)*1.1;
    if(k===1){
     resolve(o,o.late?250:100);
     if(o.late)run.perfect++;
     if(other)hit(other,o.charged);
     continue;
    }
   }
   const c=o.phase!=='in'?GOLD:o.t/o.duration>=.76?HOT:BLUE;
   const arc=o.arcLight;
   arc.visible=o.phase==='in'&&o.t<o.duration*.77;
   if(arc.visible){
    arc.position.copy(o.p);
    arc.scale.y=1+.04*Math.sin(o.t*1.1);
    arc.material.opacity=(calm.matches?.35:.49+.15*Math.sin(o.t*4))*(1-T.MathUtils.smoothstep(o.t/o.duration,.32,.77));
   }
   // Resaltar el objeto distante sin agrandarlo al llegar a la cámara.
   o.m.scale.setScalar(1+Math.max(0,-o.p.z-4)*.052);
   o.edge.color.set(c);
   o.shine.material.color.set(c);
   o.m.position.copy(o.p);
   o.bands.rotation.x+=sdt*2;
   o.bands.rotation.z+=sdt*3.3;
   if(sdt||held===o){
    o.trail.unshift(o.trail.length>=11?o.trail.pop().copy(o.p):o.p.clone());
   }
  }
  spot.intensity=0;
  if(nearest){
   spot.position.copy(nearest.p);
   spot.color.copy(nearest.edge.color);
   spot.intensity=2+3*nearest.t/nearest.duration;
  }
 }
 function afterPhysics(sdt){
  for(const [o,shot] of shots){
   const other=shot.target;
   if(!sdt||!other.alive||other.phase!=='in'||o.p.distanceTo(other.p)>o.r+.68)continue;
   hit(other,shot.charged);
   o.rb.setLinvel({x:0,y:2,z:-3},true);
   shots.delete(o);
  }
  for(const o of pool){
   if(!o.alive||o.phase!=='in'||!sdt)continue;
   if(held?._av&&o.p.distanceTo(held.p)<held.r+.42){
    resolve(o,75);
    notice('Bloqueo');
   }else if(o.t>=o.duration){
    remove(o);
    run.chain=0;
    run.hits++;
    hitPlayer(25,o.p);
    notice('Impacto · −1');
    if(P.hp<=0)break;
   }
  }
  if(state==='play'&&!pool.some(o=>o.alive)){
   if(!run.delay)run.delay=1.12;
   run.delay-=sdt;
   if(run.delay<=0){
    if(run.round===5){finish(1);return}
    shots.clear();
    next();
   }
  }
  hud();
 }
 function hud(){
  const label=(node,text)=>{if(node.textContent!==text)node.textContent=text};
  label($('bp').querySelector('b'),'Tú · '+Math.ceil(P.hp/25));
  label($('rnd'),'Oleada '+(run.wave+1)+'/3');
  label($('rname'),'Núcleos · '+run.cleared+'/18');
  $('hpR').style.width=100*run.cleared/18+'%';
  label($('objective'),(run.ttl>0?run.notice+'  ·  ':'')+run.points+' pts'+(run.chain>1?'  ×'+Math.min(run.chain,5):''));
 }
 function hint(){
  if(run.delay)return run.round===5?'Se despeja el cielo':'Prepárate para el siguiente grupo';
  if(held)return (held.kind==='nucleo'&&!pool.some(o=>o.phase==='in'&&o.alive)?'Lánzalo al cielo':'Apunta a otro núcleo')+
   (useCam?' · Abre la derecha para lanzar':IS_TOUCH?' · Toca Lanzar':' · Pulsa 2');
  if(stopOn)return useCam?'Cierra la derecha sobre un núcleo':'Sujeta un núcleo';
  return useCam?'Levanta el índice izquierdo para detenerlos':IS_TOUCH?'Mantén Alto para detenerlos':'Mantén Espacio para detenerlos';
 }
 function draw(g,w,h){
  const aim=held&&closest(H.x,H.y);
  g.save();
  g.lineCap='round';
  for(const o of pool){
   if(!o.alive)continue;
   const [x,y]=toScreen(o.p);
   const f=Math.min(1,o.t/o.duration);
   const color=o.phase!=='in'?GOLD:f>=.76?HOT:BLUE;
   g.strokeStyle=color;
   let tx=x,ty=y;
   for(let i=1;i<o.trail.length;i++){
    const [px,py]=toScreen(o.trail[i]);
    g.globalAlpha=.55*(1-i/o.trail.length);
    g.lineWidth=5*(1-i/o.trail.length);
    g.beginPath();g.moveTo(tx,ty);g.lineTo(px,py);g.stroke();
    tx=px;ty=py;
   }
   if(o.phase!=='in')continue;
   const r=Math.max(21,.38*h*cam.projectionMatrix.elements[5]/(2*Math.abs(o.p.z))+7);
   g.globalAlpha=.28;g.lineWidth=2;g.strokeStyle='#0b1720';
   g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();
   g.globalAlpha=.95;g.strokeStyle=color;
   g.beginPath();g.arc(x,y,r,-Math.PI/2,1.5*Math.PI-2*Math.PI*f);g.stroke();
   if(o===aim){
    g.strokeStyle=GOLD;g.lineWidth=3;
    for(let j=0;j<4;j++){
     const a=Math.PI*j/2;
     g.beginPath();g.arc(x,y,r+6,a-.41,a+.41);g.stroke();
    }
   }
  }
  g.restore();
 }
 function end(win){
  const previous=record();
  const best=run.day===previous.day?previous.points:0;
  if(run.points>best){
   try{localStorage.setItem(RECORD,JSON.stringify({day:run.day,points:run.points}))}catch{}
  }
  $('pitch').textContent=pitch();
  return [win?(run.hits?'Tormenta superada':'Tormenta perfecta'):'La tormenta te alcanzó',
    run.points+' puntos · '+(run.points>best?'Nuevo récord diario':'Récord diario de '+best)+
    '\nNúcleos neutralizados '+run.cleared+'/18\nMejor racha '+run.best+' · Al límite '+run.perfect];
 }
 return {get intensity(){return run?(run.wave+1)/3:0},pitch,start,clear,pick,target,release,update,afterPhysics,hint,draw,end,
  state:()=>run&&({...run,cores:pool.filter(o=>o.alive).map(o=>({phase:o.phase,xy:toScreen(o.p).slice(0,2),time:o.t,limit:o.duration}))})};
})();
