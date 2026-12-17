// Los poderes se aceptan con las manos libres. La entrada se valida con
// lecturas de cámara distintas. Una vez lanzadas, las rocas usan el reloj
// de la simulación, incluso si se pierde el seguimiento o se detiene el tiempo.
const ELEMENTOS=(()=>{
 const ALTO=.4,ESPERA=.34,CAIDA=.23,PRECIO=55,RECARGA=9;
 const enabled=()=>PULSO.duel||PULSO.free;
 const points=h=>h?.ext===1&&h.ef[0]&&h.pr>=CAL.pinOn;
 const fists=(a,b)=>a?.ext===0&&b?.ext===0;
 const raised=(a,b)=>fists(a,b)&&Math.max(a.sy,b.sy)<innerHeight*ALTO;
 const freeBody=o=>o?.alive&&o._av?.type==='dynamic'&&!o._av.suspended&&!o.held&&
  !o.locked&&!o.fly&&!o.avPanel&&!o.avTree;
 const clearLine=(a,b)=>!PULSO.city||MANZANAS.clearLine(a,b);
 const metals=new Set(['coche','barril','avLata','tubo','extintor','patrulla','bus','grande','maletin','carrete','foco']);
 const direction=new V(),landing=new V(),end=new V(),push=new V(),probe=new V();
 const chain=[],stones=[];
 let fx,request=false,ray=0,tick=0,wait=0,cool=0,elapsed=0,spentHit=false;
 let aimTime=0,frames=0,high=0,drop=0,topA=0,topB=0,used=false;
 let sample=null,age=0,notice='',noticeTime=0;
 const light={p:new V(),amount:0,heat:false};
 const effects=()=>fx||(fx=crearEfectosElementales());

 // readHands se ejecuta antes que tryGrab. Reservar el índice incluso
 // durante la confirmación impide que cuente como puño en el segundo cuadro.
 function reserve(a,b){
  if(state!=='play'||!enabled()||held)return false;
  if(points(a))return true;
  if(raised(a,b)||high||used){
   H.armed=false;
   return true;
  }
  return false;
 }
 function message(text){notice=text;noticeTime=1.05}
 function endRay(){
  if(ray>0)wait=1.25;
  ray=tick=0;
  fx?.extinguish();
 }
 function resetPose(){
  aimTime=frames=high=drop=0;
 }
 function interrupt(){
  resetPose();endRay();
  request=used=false;sample=null;age=0;
  noticeTime=0;
 }
 function clear(){
  interrupt();fx?.clear();
  stones.length=chain.length=0;
  elapsed=cool=wait=light.amount=0;
 }

 // La calle se recorta contra los edificios y el borde del mapa. Evita
 // tanto un disparo que atraviese una fachada como una caída en su interior.
 function open(p){
  return PULSO.city?Math.abs(p.x)<49&&Math.abs(p.z+40)<49&&
   !MANZANAS.inside(p.x,p.z,.75)&&clearLine(cam.position,p):
   Math.abs(p.x)<12.4&&p.z> -100&&p.z<5;
 }
 function ahead(out,dir,distance){
  out.copy(cam.position).addScaledVector(dir,distance);
  if(open(out))return;
  let low=0,hi=distance;
  for(let i=0;i<9;i++){
   const mid=(low+hi)*.5;
   out.copy(cam.position).addScaledVector(dir,mid);
   if(open(out))low=mid;else hi=mid;
  }
  out.copy(cam.position).addScaledVector(dir,low);
 }
 function destination(rival){
  if(rival)landing.copy(rival);
  else{
   cam.getWorldDirection(direction).setY(0).normalize();
   ahead(landing,direction,11);
  }
  landing.y=0;
  return open(landing)&&Math.hypot(landing.x-cam.position.x,landing.z-cam.position.z)>2;
 }
 function cast(rival){
  if(cool>0){message('Meteoritos en '+Math.ceil(cool)+' s');return}
  if(P.st<PRECIO){message('Meteoritos · Necesitas '+PRECIO+' de energía');return}
  if(!destination(rival)){message('Mira hacia una calle despejada');return}
  P.st-=PRECIO;cool=RECARGA;elapsed=0;spentHit=false;
  const radius=3.35;
  for(let i=0;i<5;i++){
   const p=landing.clone();
   if(i){
    const angle=(i-.5)*Math.PI/2;
    for(let d=radius;d>.1;d*=.5){
     p.set(landing.x+d*Math.cos(angle),0,landing.z+d*Math.sin(angle));
     if(open(p)&&clearLine(landing,p))break;
     p.copy(landing);
    }
   }
   stones.push({p,delay:.12+i*.22,hit:false});
  }
  effects();
  message('Lluvia de meteoritos');
  tone(106,.93,'triangle',.084,0,42);
  noise(.68,.09,440);
 }

 function impact(p,i,rival,strike){
  const force=i?.7:1;
  for(const o of objs){
   if(!freeBody(o))continue;
   const dist=push.subVectors(o.p,p).length();
   if(dist>5.3||!clearLine(p,o.p))continue;
   const speed=force*(1-dist/5.3)*18*Math.min(1,5/Math.sqrt(o.mass));
   push.y=Math.max(1.4,push.y);
   push.setLength(speed).add(o.rb.linvel()).clampLength(0,25);
   o.rb.setLinvel(push,true);
   o.rb.setAngvel(direction.set(-push.z,.28,push.x).multiplyScalar(.47),true);
  }
  // Una lluvia completa sólo puede descontar tres puntos de escudo.
  if(!spentHit&&rival&&rival.distanceTo(p)<4.1&&clearLine(p,rival)){
   spentHit=true;strike(3,230,'Meteoritos');
  }
  light.p.copy(p).y=.82;light.amount=1.8*force;light.heat=true;
  probe.copy(p).y=.24;
  burst(probe,'#ff9742',i?15:32,i?8:12);
  flatRing(probe,'#ff9341',i?6:10,.52);
  RESONANCIA.hit(probe,140,force);
  noise(.35,.12*force,630);tone(80,.4,'sine',.11*force,0,27);
  shake=Math.max(shake,.19*force);
 }
 function shower(dt,rival,strike){
  if(!stones.length)return;
  elapsed+=dt;
  for(let i=0;i<stones.length;i++){
   const s=stones[i];
   if(s.hit)continue;
   const progress=(elapsed-s.delay)/.97;
   if(progress<1){fx.fall(i,s.p,progress);continue}
   s.hit=true;fx.hide(i);
   impact(s.p,i,rival,strike);
  }
  if(stones.every(s=>s.hit))stones.length=0;
 }

 function choose(rival){
  const assist=!useCam&&(IS_TOUCH||!H.ok);
  const x=assist?innerWidth*.5:H.x,y=assist?innerHeight*.5:H.y;
  if(rival&&(assist||PULSO.rivalAt(x,y))){
   end.copy(rival);
   return true;
  }
  const focus=assist?null:underCursor(Math.min(60,innerHeight*.08));
  if(freeBody(focus)&&focus.p.distanceToSquared(cam.position)<24*24){
   end.copy(focus.p);return focus;
  }
  // En una pantalla táctil el dedo está en el botón Rayo. Buscar un
  // objeto visible próximo al centro en lugar de apuntar al botón.
  if(assist){
   let best=null,min=.26;
   for(const o of objs){
    if(!freeBody(o)||o.p.distanceToSquared(cam.position)>24*24)continue;
    probe.copy(o.p).project(cam);
    const diff=Math.hypot(probe.x,probe.y);
    if(probe.z<1&&diff<min&&clearLine(cam.position,o.p)){best=o;min=diff}
   }
   if(best){end.copy(best.p);return best}
  }
  const dir=rayFrom(x,y);
  ahead(end,dir,dir.y<0?Math.min(24,(cam.position.y-.03)/-dir.y):24);
  return null;
 }
 function electrify(o){
  const k=Math.min(1,5/Math.sqrt(o.mass));
  push.subVectors(o.p,cam.position).setY(.4).normalize().multiplyScalar(4*k);
  push.y=3.6*k;
  o.rb.setLinvel(push.add(o.rb.linvel()).clampLength(0,15),true);
  o.rb.setAngvel(direction.set(-1,2,-3).multiplyScalar(k),true);
 }
 function lightning(dt,rival,strike){
  if(!ray){
   if(wait>0||P.st<12)return;
   tone(310,.17,'triangle',.044,0,790);
   tick=.28;
  }
  ray+=dt;tick-=dt;
  P.st=Math.max(0,P.st-43*dt);
  const target=choose(rival);
  chain.length=0;
  if(metals.has(target?.kind)){
   for(const o of objs){
    if(o===target||!freeBody(o)||!metals.has(o.kind)||o.p.distanceToSquared(end)>36||!clearLine(end,o.p))continue;
    chain.push(o);
    if(chain.length===2)break;
   }
  }
  effects().bolt(end,chain,ray);
  light.p.copy(end);light.amount=.62+.16*Math.sin(ray*38);light.heat=false;
  if(tick<=0){
   tick+=.83;
   if(target===true)strike(1,70,'Rayo');
   else if(target)electrify(target);
   for(const o of chain)electrify(o);
   burst(end,'#a7caff',10,5);
   noise(.18,.09,3600);tone(540,.19,'sawtooth',.016,0,97);
  }
  if(ray>=2.15||P.st<=0)endRay();
 }

 function gesture(dt,rival){
  const a=H.raw,b=H.offPresent?H.offRaw:null;
  const fresh=a!==sample;
  const ageSinceSample=age+dt;
  const interval=Math.min(.10,ageSinceSample);
  age=fresh?0:age+dt;sample=a;
  if(!H.leadPresent||!a||age>.23||b&&a.x<=b.x){
   resetPose();return false;
  }
  if(!fists(a,b))used=false;
  if(points(a)){
   high=drop=0;
   aimTime+=dt;
   if(fresh)frames++;
   if(aimTime>=.22&&frames>=3&&(ray||fresh)){
    H.armed=false;
    return true;
   }
   return false;
  }
  aimTime=frames=0;
  if(!fists(a,b)||a.x-b.x<.12||used){high=drop=0;return false}
  if(!fresh)return false;
  const y=a.sy/innerHeight,z=b.sy/innerHeight;
  if(high<ESPERA){
   if(!raised(a,b)){high=0;return false}
   high+=interval;
   topA=y;topB=z;
   if(high>=ESPERA)tone(245,.17,'sine',.055,0,570);
  }else{
   topA=Math.min(topA,y);topB=Math.min(topB,z);
   // Dejar margen para el temblor. Desde el primer movimiento de uno
   // de los puños, ambos deben completar el descenso en cuatro décimas.
   if(drop||y-topA>.04||z-topB>.04)drop+=ageSinceSample;
   if(drop>.4){resetPose();used=true}
   else if(y-topA>=CAIDA&&z-topB>=CAIDA){
    used=true;resetPose();cast(rival);
   }
  }
  return false;
 }

 function step(sdt,dt,aimed,rival,strike){
  const trigger=request;request=false;
  wait=Math.max(0,wait-sdt);cool=Math.max(0,cool-sdt);
  noticeTime=Math.max(0,noticeTime-dt);
  light.amount=Math.max(0,light.amount-sdt*4);
  fx?.advance(sdt);
  // Girarse después del lanzamiento no hace desaparecer a Nyra del área.
  shower(sdt,rival,strike);
  if(state!=='play'||held||arenaMenu.over||stopOn||ONDA.busy||useCam&&H.offPresent&&H.offG==='indexUp'){
   resetPose();endRay();return;
  }
  if(trigger&&!useCam&&!kb.r){endRay();cast(aimed);return}
  const fire=useCam?gesture(dt,aimed):kb.r;
  if(fire)lightning(dt,aimed,strike);else endRay();
 }
 function hint(){
  if(!enabled()||held||stopOn||ONDA.busy)return '';
  if(high)return high<ESPERA?'Mantén los puños arriba':'¡Baja los dos puños de golpe!';
  if(ray)return 'Rayo · '+(useCam?'Relaja la derecha para parar':IS_TOUCH?'Suelta para parar':'Suelta R para parar');
  if(noticeTime>0)return notice;
  if(aimTime||!useCam&&kb.r)return wait?'Rayo en '+wait.toFixed(1)+' s':P.st<12?'Rayo · Recupera energía':'Apuntando…';
  return '';
 }
 return {reserve,points,step,hint,interrupt,clear,light,
  request(){if(enabled()&&!useCam&&state==='play')request=true},
  get active(){return enabled()},
  get firing(){return ray>0},
  get aiming(){return !!(aimTime||ray||high)},
  get guardWave(){return !!(used||aimTime||ray||high)},
  get raised(){return Math.min(1,high/ESPERA)},
  get cooldown(){return cool},
  get recovery(){return wait},
  get falling(){return stones.length}
 };
})();
