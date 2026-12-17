// Puente de obra sobre la avenida. Las piezas viajan por delante del andamio
// al arrastrarlas. En cuanto se sueltan, sólo los contactos sostienen su peso.
const PUENTE=(()=>{
 const T=THREE,Z=-12.5,HEIGHT=2.36,TOP=2.88,SPAN=3.4,LEFT=-6.54;
 const clamp=T.MathUtils.clamp,front=new V(),aim=new V(),force=new V(),point=new V();
 const slots=[],pieces=[],wheels=[],group=new T.Group();
 // El barrido indica el volumen de encaje desde cualquier ángulo.
 const halo=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{tint:{value:new T.Color()},clock:{value:0},strength:{value:1}},
  vertexShader:`
   varying vec2 st;
   varying vec3 local;
   void main(){
    st=uv;local=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 st;
   varying vec3 local;
   uniform vec3 tint;
   uniform float clock,strength;
   void main(){
    vec2 d=min(st,1.-st);
    float rim=1.-smoothstep(.0,.09,min(d.x,d.y));
    float band=pow(.5+.5*cos(local.y*3.2-clock*4.),12.);
    float scan=.5+.5*sin(local.y*88.);
    gl_FragColor=vec4(tint,(.105+.22*rim+.16*band+.038*scan)*strength);
   }`
 });
 const lines=new T.LineBasicMaterial({color:0x86f6f0,transparent:true,opacity:.88});
 const green=0x80ffb2,cyan=0x69edf2,amber=0xff9446;
 let truck,beacon,elapsed=0,falls=0,steady=0,crossing=0,notice='',delay=0,checks=0;
 let rescue=0,rescueX=0;
 const complete=()=>slots.filter(slot=>slot.o?.pieza.phase==='placed').length;
 const hasBase=s=>s.supports.every(i=>slots[i].o?.pieza.phase==='placed');
 const gap=s=>s.kind==='tramo'?1.16:.88;
 const openFor=o=>slots.filter(s=>s.kind===o.kind&&!s.o);
 function createSite(){
  group.name='Obra del paso elevado';
  const post=mat('#26394b',{metalness:.6}),lamp=mat('#ffb530',{emissive:col('#ff8f26'),emissiveIntensity:2.2});
  for(const side of [-1,1]){
   const base=TALLER.part('estribo');
   base.position.set(-side*LEFT,TOP/2,Z);group.add(base);
   const lip=box(.74,.38,1.86,post,side*4.74,HEIGHT-.19,Z);
   group.add(lip);
   for(const z of [-1,1]){
    group.add(cyl(.046,.059,1.35,post,side*7.43,TOP+.675,Z+z*.88),
     cyl(.097,.097,.20,lamp,side*7.43,TOP+1.4,Z+z*.88));
    const glow=glowSprite('#ff9e39',.94,.73);
    glow.position.set(side*7.43,TOP+1.47,Z+z*.88);group.add(glow);
   }
   // Guías de posición en el asfalto y vallas al fondo de la calle.
   for(const x of [-.6,.6])
    group.add(box(.07,.017,2.04,lamp,side*1.7+x,.037,Z));
   for(const x of [1.1,3.2,5.3]){
    const barrier=TALLER.part('valla');
    barrier.position.set(side*x,.42,-20.5);group.add(barrier);
   }
  }
  const slot=(kind,x,supports)=>{
   const size=KINDS[kind][1],p=new V(x,kind==='pilar'?HEIGHT/2:HEIGHT+.26,Z);
   const geo=new T.BoxGeometry(...size),guide=new T.Mesh(geo,halo.clone());
   const edge=new T.LineSegments(new T.EdgesGeometry(geo),lines.clone());
   guide.add(edge);guide.position.copy(p);group.add(guide);
   slots.push({kind,p,supports,guide,edge,o:null});
  };
  slot('pilar',-1.7,[]);slot('pilar',1.7,[]);
  slot('tramo',-SPAN,[0]);slot('tramo',0,[0,1]);slot('tramo',SPAN,[1]);
  truck=TALLER.part('camion');truck.name='Camión de prueba';group.add(truck);
  for(const x of [-.68,.67])for(const z of [-.46,.46]){
   const wheel=TALLER.part('rueda');wheel.position.set(x,.291,z);
   wheels.push(wheel);truck.add(wheel);
  }
  beacon=glowSprite('#ff9e28',1.1,.8);
  beacon.position.set(.56,1.56,0);truck.add(beacon);
 }
 function populate(spawn,solid){
  if(!truck)createSite();
  S.add(group);
  solid(0,-.16,-10,12,.16,14,.93);
  for(const side of [-1,1]){
   solid(-side*LEFT,TOP/2,Z,1.45,TOP/2,.98);
   solid(side*4.74,HEIGHT-.19,Z,.37,.19,.93);
  }
  function piece(kind,x,z){
   const [w,h,d]=KINDS[kind][1];
   const o=spawn(kind,x,h/2,z,{asleep:true},{sleeping:true,inertia:true,ccd:true,
    angularDamping:.74,linearDamping:.34,colliders:[{hx:w/2,hy:h/2,hz:d/2,friction:.91,restitution:0}]});
   o.rb.setEnabledRotations(false,false,true,true);
   // Un tramo caído no debe arrastrar las reservas fuera del encuadre.
   o.rb.collider(0).setSensor(true);o.rb.setGravityScale(0,false);
   o.pieza={phase:'stock',home:o.p.clone(),slot:null,age:0,target:new V(),roll:0};
   pieces.push(o);
  }
  piece('pilar',-4.49,-9.63);piece('pilar',4.49,-9.63);
  piece('tramo',-1.92,-9.08);piece('tramo',0,-6.86);piece('tramo',1.92,-9.08);
 }
 function start(){
  elapsed=falls=steady=crossing=delay=checks=rescue=0;notice='';
  cam.position.set(0,5.25,0);cam.lookAt(0,1.22,-11.9);cam.updateMatrixWorld();
  resize();
  truck.position.set(LEFT,TOP,Z);truck.rotation.z=0;
  $('rnd').textContent='El puente';
  $('againPause').textContent='Reiniciar puente';
  $('big').style.opacity=0;
  updateGuides();
 }
 function clear(){
  S.remove(group);
  pieces.length=0;
  for(const slot of slots)slot.o=null;
 }
 function announce(text,sec=1.65){notice=text;delay=sec}
 // Proyectar la mira en el plano de la obra. El jugador sólo necesita
 // desplazar la mano en dos ejes, también con una pantalla vertical.
 function destination(o){
  const dir=rayFrom(H.x,H.y);
  aim.copy(cam.position).addScaledVector(dir,(Z-cam.position.z)/dir.z);
  aim.x=clamp(aim.x,-6.5,6.5);aim.y=clamp(aim.y,-1,7.7);
  let best=null,d=1;
  for(const s of openFor(o)){
   const distance=Math.hypot((aim.x-s.p.x)/gap(s),(aim.y-s.p.y)/(s.kind==='pilar'?1.06:.88));
   if(distance<d){best=s;d=distance}
  }
  return best;
 }
 function pick(x,y){
  let chosen=null,weight=Infinity;
  const f=innerHeight*cam.projectionMatrix.elements[5]/2;
  for(const o of pieces){
   if(!['stock','placed','falling'].includes(o.pieza.phase))continue;
   const [u,v]=toScreen(o.p),scale=f/o.p.distanceTo(cam.position);
   const a=Math.abs(o.m.rotation.z),c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
   const dx=Math.abs(x-u),dy=Math.abs(y-v);
   const rx=scale*(o.hx*c+o.hh*s),ry=scale*(o.hh*c+o.hx*s+o.hz*.37);
   const pad=useCam||IS_TOUCH?15:7;
   if(dx>rx+pad||dy>ry+pad)continue;
   const score=(dx/(rx+pad))**2+(dy/(ry+pad))**2;
   if(score<weight){weight=score;chosen=o}
  }
  return chosen;
 }
 function detach(o){
  const m=o.pieza;
  if(m.slot)m.slot.o=null;
  m.slot=null;
 }
 function control(o,on){
  const rb=o.rb;
  rb.collider(0).setSensor(on);
  rb.setGravityScale(on?0:1,true);
  rb.resetForces(true);rb.resetTorques(true);
  rb.setLinvel(force.set(0,0,0),true);
  rb.setAngvel(force,true);
 }
 function grab(o){
  detach(o);control(o,true);
  const m=o.pieza;
  m.phase='held';m.age=m.roll=0;
  delay=0;
 }
 function restore(o){
  const m=o.pieza;
  detach(o);control(o,true);m.phase='return';m.age=0;m.roll=0;
  m.target.copy(m.home);
 }
 function fall(o,side){
  const m=o.pieza;
  detach(o);control(o,false);
  m.phase='falling';m.age=0;
  falls++;
  // El borde sin apoyo gira hacia el suelo. El pequeño desplazamiento
  // hacia la cámara evita que el tramo se acuñe entre los otros dos.
  o.rb.setLinvel(force.set(side*.36,-.52,2.36),true);
  o.rb.setAngvel(force.set(0,0,-side*1.85),true);
  RESONANCIA.hit(o.p,o.mass,.56);
  burst(o.p,'#ffb453',14,4);
  announce('Cayó '+(o.kind==='pilar'?'un pilar':'un tramo')+' · Vuelve a colocarlo');
 }
 function release(o){
  o.fly=0;o.asleep=1;
  if(!H.ok||state!=='play'||useCam&&!H.leadPresent){restore(o);return}
  const m=o.pieza,s=destination(o);
  // Conservar la reserva durante el acercamiento. Nunca ocupar dos veces
  // el mismo espacio aunque el jugador agarre la siguiente pieza enseguida.
  if(s){
   s.o=o;m.slot=s;m.phase='lower';m.age=0;m.roll=0;
   m.target.copy(s.p);m.target.y+=.115;
  }else if(o.p.distanceTo(m.home)<.65)restore(o);
  else fall(o,aim.x>=0?1:-1);
 }
 function prepare(o){
  const m=o.pieza;
  if(m.phase!=='held')return;
  const s=destination(o);
  if(s){
   m.target.copy(s.p);m.target.y+=.18;m.roll=0;
  }else{
   const depth=-10.09;
   front.copy(cam.position).lerp(aim,depth/Z);
   m.target.set(clamp(front.x,-5.95,5.95),Math.max(front.y,o.hh+.26),depth);
   m.roll=clamp((o.p.x-m.target.x)*.054,-.13,.13);
  }
 }
 // Resorte amortiguado a la frecuencia de Rapier. Al dejar de guiar la
 // pieza se reactiva su colisión. No se fija al mundo ni al soporte.
 function guide(o,dt){
  const m=o.pieza,rb=o.rb;
  if(!['held','lower','return'].includes(m.phase))return;
  const p=rb.translation(),q=rb.rotation(),velocity=rb.linvel();
  const angle=2*Math.atan2(q.z,q.w);
  const error=Math.atan2(Math.sin(m.roll-angle),Math.cos(m.roll-angle));
  const k=m.phase==='return'?9:20;
  const a=1-Math.exp(-k*dt);
  const t=m.target;
  force.set(t.x-p.x,t.y-p.y,t.z-p.z).multiplyScalar(k*.64).lerp(velocity,1-a).clampLength(0,20);
  rb.setLinvel(force,true);
  rb.setAngvel(point.set(0,0,error*k*.74),true);
  if(m.phase==='held'||Math.hypot(t.x-p.x,t.y-p.y,t.z-p.z)>.033||Math.abs(error)>.014)return;
  control(o,m.phase==='return');
  rb.setTranslation(t,true);
  rb.setRotation({x:0,y:0,z:0,w:1},true);
  m.age=0;
  if(m.phase==='return'){m.phase='stock';rb.sleep()}
  else{
   m.phase='settling';
   if(!hasBase(m.slot))fall(o,m.slot.supports[0]===0&&!slots[0].o?-1:1);
  }
 }
 function inspect(o,dt){
  const m=o.pieza,s=m.slot;
  m.age+=dt;
  if(m.phase==='falling'){
   if(m.age>1.45||o.p.y<-.45)restore(o);
   return;
  }
  if(!s||m.phase==='lower')return;
  if(!hasBase(s)||Math.abs(o.p.x-s.p.x)>.37||Math.abs(o.p.y-s.p.y)>.31||
   Math.abs(o.p.z-Z)>.32||Math.abs(o.m.rotation.z)>.18){
   fall(o,s.supports.length&&!slots[s.supports[0]].o?-1:1);
   return;
  }
  if(m.phase==='settling'&&m.age>.34&&o.v.length()<.16&&o.spin.length()<.15){
   m.phase='placed';delay=0;
   flatRing(point.copy(o.p).setY(o.p.y-o.hh+.05),'#83ffe2',o.hx*2,.43);
   tone(325+complete()*69,.24,'sine',.08,0,560+complete()*54);
  }
 }
 function updateGuides(){
  const target=held?destination(held):null;
  for(const s of slots){
   const match=s.kind===held?.kind,ready=hasBase(s);
   s.guide.visible=!s.o&&(match||ready);
   if(!s.guide.visible)continue;
   const selected=target===s;
   const color=ready?(selected?green:cyan):amber;
   const uniforms=s.guide.material.uniforms;
   uniforms.tint.value.setHex(color);
   uniforms.clock.value=elapsed;
   uniforms.strength.value=selected?1.55:match?1.18:.82;
   s.edge.material.color.setHex(color);
   s.edge.material.opacity=selected?1:.69+.22*Math.sin(elapsed*3);
  }
  const count=complete();
  const text=crossing?'Prueba de carga · '+Math.floor(100*crossing)+' %':'Piezas estables  '+count+' / 5';
  if($('objective').textContent!==text)$('objective').textContent=text;
 }
 function testLoad(dt){
  steady+=dt;
  if(steady<.9)return;
  if(!crossing){checks++;tone(320,.26,'triangle',.12,0,490)}
  crossing=Math.min(1,crossing+dt/4.8);
  const x=LEFT*Math.cos(Math.PI*crossing);
  truck.position.x=x;
  truck.position.y=TOP+.008*Math.sin(elapsed*31);
  truck.rotation.z=.008*Math.sin(elapsed*21);
  for(const wheel of wheels)wheel.rotation.z=-(x-LEFT)/.291;
  // Las dos ruedas de cada eje transmiten el peso al tablero que pisan.
  for(const dx of [-.68,.67]){
   const contact=x+dx;
   const i=Math.round(contact/SPAN)+3;
   if(i<2||i>4)continue;
   const deck=slots[i].o;
   if(deck)deck.rb.applyImpulseAtPoint(force.set(0,-33*9.81*dt,0),point.set(contact,TOP,Z),true);
  }
  if(crossing===1)finish(1);
 }
 function step(dt){
  elapsed+=dt;delay=Math.max(0,delay-dt);
  for(const o of pieces)inspect(o,dt);
  beacon.material.opacity=.48+.44*Math.sin(elapsed*8);
  if(complete()===5&&!rescue)testLoad(dt);
  else{
   if(crossing){
    announce('Prueba interrumpida · Repara el puente');
    rescue=1;rescueX=truck.position.x;
    flatRing(truck.position,'#7effed',3,.5);
   }
   steady=crossing=0;
   if(rescue){
    rescue=Math.max(0,rescue-dt/1.4);
    const arc=Math.sin(rescue*Math.PI);
    truck.position.set(LEFT+(rescueX-LEFT)*rescue*rescue*(3-2*rescue),TOP+arc*1.65,Z);
    truck.rotation.z=arc*.09;
   }
  }
  if(state==='play')updateGuides();
 }
 function hint(){
  if(held){
   const s=destination(held);
   if(s&&!hasBase(s))return 'Falta un pilar · El tramo se caerá';
   if(s)return useCam?'¡Alineado! Abre la derecha':'¡Alineado! Suelta para colocar';
   if(held.kind==='tramo'&&!openFor(held).some(hasBase))return 'Coloca primero los pilares · El naranja indica que falta apoyo';
   return 'Lleva '+(held.kind==='pilar'?'el pilar':'el tramo')+' a la silueta turquesa';
  }
  if(delay>0)return notice;
  if(crossing)return 'El camión está cruzando';
  if(complete()===5)return 'Comprobando los apoyos…';
  if(pieces.some(o=>o.pieza.phase==='lower'||o.pieza.phase==='settling'))return 'Verificando el apoyo…';
  const what=slots.slice(0,2).every(s=>s.o)?'un tramo amarillo':'un pilar con flechas';
  return useCam?'Apunta a '+what+' y cierra la derecha':'Arrastra '+what+' hasta su silueta';
 }
 function draw(g,w,h){
  const s=held?destination(held):null;
  if(!s){
   g.save();g.fillStyle='#ffefc0';g.shadowBlur=4;g.shadowColor='#000';
   g.beginPath();g.arc(H.x,H.y,4,0,Math.PI*2);g.fill();g.restore();
   return;
  }
  const [x,y]=toScreen(s.p);
  const ok=hasBase(s);
  g.save();
  g.lineWidth=2.5;g.strokeStyle=ok?'#95ffcc':'#ffac61';
  g.fillStyle='#061823df';g.beginPath();g.arc(x,y,14,0,Math.PI*2);g.fill();g.stroke();
  g.beginPath();
  if(ok){g.moveTo(x-7,y);g.lineTo(x-2,y+5);g.lineTo(x+7,y-5)}
  else{g.moveTo(x-5,y-5);g.lineTo(x+5,y+5);g.moveTo(x+5,y-5);g.lineTo(x-5,y+5)}
  g.stroke();g.restore();
 }
 function result(){
  const secs=Math.ceil(elapsed);
  return ['¡Puente en servicio!','El camión cruzó los tres tramos.\n5 piezas estables · '+Math.floor(secs/60)+' min '+secs%60+' s\nCaídas '+falls+' · Pruebas de carga '+checks];
 }
 return {populate,start,clear,pick,grab,release,prepare,guide,step,hint,draw,result,get testing(){return crossing>0},
  state:()=>({stable:complete(),falls,crossing,checks,elapsed,slots:slots.map(s=>({kind:s.kind,position:s.p.toArray(),phase:s.o?.pieza.phase||'empty'}))})};
})();
