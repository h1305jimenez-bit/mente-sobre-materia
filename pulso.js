// Variantes de La avenida. Comparten las manos, la calle y los cuerpos de Rapier.
const PULSO = (() => {
 const pitches = {
  duelo: $('pitch').textContent,
  ciudad: 'Libera dos taxis y enfrenta a Nyra en la plaza. Prueba el rayo con el índice derecho y llama meteoritos con los dos puños.',
  reto: 'Rompe el escudo de Nyra en 60 s. Detén las balas, aplasta un coche y enfrenta tu onda a su esfera.',
  tormenta: TORMENTA.pitch,
  puente: 'Construye un puente con telequinesis. Coloca dos pilares y tres tramos para que cruce el camión. Si algo cae, repara solo esa parte.',
  mision: 'Alza un coche, cruza un árbol en la calle y desprende una fachada en cinco etapas.',
  libre: 'Levita sobre la avenida y practica el rayo, los meteoritos y la onda de energía sin rivales ni reloj.'
 };
 let selected = 'duelo', mode = null;
 for (const id of Object.keys(pitches)) {
  $(id).onclick = () => {
   if (state !== 'menu') return;
   selected = id;
   $('basicGuide').hidden=id==='ciudad'||id==='puente';
   $('gazeOption').hidden=id==='puente';
   $('bridgeGuide').hidden=id!=='puente';
   $('cityGuide').hidden=id!=='ciudad';
   $('leanHelp').hidden=!['reto','ciudad'].includes(id);
   $('leanHelp').textContent=id==='ciudad'?'Acerca el rostro para avanzar e inclina la cabeza para girar (experimental).':'En el reto, inclina la cabeza al hombro para esquivar (experimental).';
   for (const key of Object.keys(pitches)) $(key).setAttribute('aria-pressed', String(key === id));
   $('pitch').textContent = typeof pitches[id]==='function' ? pitches[id]() : pitches[id];
  };
 }

 // Un enlace puede seleccionar una partida sin activar sensores.
 function fromLink(){
  const id=location.hash.slice(1);
  if(Object.hasOwn(pitches,id)&&state==='menu')$(id).click();
 }
 fromLink();
 addEventListener('hashchange',fromLink);

 const BLUE = '#67deff', GOLD = '#ffc482', MAX_SHIELD = 10;
 const RECORD = 'mente.duelo.record.v1';
 const center = new V(), origin = new V(), tmp = new V(), clashHand = new V();
 // El escudo de Nyra es un blanco agarrable. El movimiento del personaje se
 // resuelve abajo, el resto del control comparte el agarre de los objetos.
 const link={kind:'vinculo',name:'Nyra',r:.87,mass:14,p:center,v:new V(),alive:true};
 const satellites = [], launches = new Map();
 let nyra, orb, halo, light, duel, result, focus, charge, angle, total, counter;
 const storm = () => mode === 'tormenta';
 const timed = () => mode==='duelo'&&selected==='reto';
 const city = () => mode==='duelo'&&selected==='ciudad';
 const challenge = () => timed()||city();
 const volley = () => challenge()&&duel.turn%3===0;
 const engaged = () => !city()||duel.shield>0&&URBE.nearPlaza()&&MANZANAS.clearLine(cam.position,center);
 const aimed = () => !!duel&&(!city()||engaged()&&URBE.focus(center));
 const bridge=()=>mode==='puente';
 const active = () => mode === 'duelo' || mode === 'libre' || storm() || bridge();

 function createRival() {
  nyra = makeRival(RIVALS.find(r=>r.n==='NYRA'));
  nyra.g.name='Nyra';
  nyra.g.scale.setScalar(1.24);
  nyra.orb.name='Carga';
  nyra.shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
   new THREE.MeshBasicMaterial({map:glowTex,color:0x010510,transparent:true,depthWrite:false}));
  nyra.shadow.name='Sombra de Nyra';
  // Borde luminoso en ángulos rasantes, transparente delante del rostro.
  nyra.shield.material.dispose();
  nyra.shield.material=new THREE.ShaderMaterial({
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   uniforms:{glow:{value:.5},bound:{value:0},clock:{value:0},hit:{value:0}},
   vertexShader:`
    varying float rim;
    varying vec3 surface;
    void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     surface=normalize(normalMatrix*normal);
     rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz)));
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    varying float rim;
    varying vec3 surface;
    uniform float glow,bound,clock,hit;
    void main(){
     vec3 n=normalize(surface);
     float a=clock*2.1;
     float curl=sin(7.*n.y+3.*sin(4.*n.x-a)+a)+sin(9.*n.x+5.*n.z-a);
     float filament=pow(.5+.5*cos(21.*n.z+curl*2.+a),12.);
     float edge=pow(clamp(rim,0.,1.),2.6);
     float ripple=abs(acos(clamp(n.z,0.,1.))-(.4-hit)*4.6);
     float shock=hit*1.75*(1.-smoothstep(.015,.105,ripple));
     vec3 tint=mix(vec3(.24,.77,1.),vec3(1.,.56,.17),bound);
     float light=.009+edge*(.7+.26*curl)+filament*(.018+.48*rim);
     gl_FragColor=vec4(tint+shock*.62,glow*light+shock);
    }`
  });
  const m = new THREE.Group();
  m.name='Esfera de Nyra';
  // Un mismo núcleo viaja de la mano de Nyra a la del jugador. Su color
  // identifica quién controla la energía incluso cuando el tiempo se para.
  const plasma=ONDA.createPlasma();
  nyra.orb.traverse(part=>{
   if(part.isMesh){part.material.dispose();part.material=plasma}
   if(part.isSprite)part.material.opacity*=.64;
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(.165,24,16),plasma);
  halo = glowSprite(BLUE,1.85,1);
  const orbit = new THREE.TorusGeometry(.28,.009,6,48);
  const edge = new THREE.MeshBasicMaterial({color:0xbaf3ff});
  for(let i=0;i<3;i++) {
   const band = new THREE.Mesh(orbit,edge);
   band.rotation.set(i*.92,i*1.15,i*.7);
   m.add(band);
  }
  m.add(halo,core);
  orb = {m,plasma,kind:'esfera',name:'esfera',p:new V(),v:new V(),r:.28,mass:.3,alive:false};
  light = new THREE.PointLight(col(BLUE),2.8,7,1.6);
 }

 function start() {
  mode=['reto','ciudad'].includes(selected)?'duelo':selected;
  document.body.classList.add(mode);
  document.body.classList.toggle('reto',timed());
  document.body.classList.toggle('ciudad',city());
  $('lanes').hidden=!timed();
  charge=angle=total=0;
  $('againPause').textContent=mode==='duelo'?'Reiniciar duelo':'Restablecer calle';
  if(city()){
   URBE.start();
   $('againPause').textContent='Reiniciar ciudad';
  }
  if(storm()){TORMENTA.start();return}
  if(bridge()){PUENTE.start();return}
  VUELO.start();
  if(mode==='libre'){
   $('rnd').textContent='Juego libre';
   big('SIN LÍMITES',1);
   return;
  }
  // Reutilizar la figura, la esfera y su luz entre revanchas.
  if(!nyra)createRival();
  S.add(nyra.g,nyra.shadow,orb.m,light);
  nyra.shield.scale.setScalar(1);
  duel={shield:MAX_SHIELD,points:0,streak:0,catches:0,blocks:0,turn:0,perfect:false,
   stored:false,
   remaining:60,crushes:0,stops:0,clashes:0,wonClashes:0,expired:false,
   range:9.6,speed:0,x:0,lift:0,grip:0,recover:0,stagger:0,pulses:0,evades:0,
   phase:'charge',clock:0,elapsed:0,hit:0,quick:0,dodge:0,direction:1,parry:0,notice:'',noticeTime:0,side:1};
  orb.alive=orb.m.visible=false;
  orb.held=null;
  $('rnd').textContent='Duelo';
  $('br').style.visibility='visible';
  $('rname').textContent='Nyra';
  $('hpR').style.width='100%';
  if(city())Object.assign(duel,{range:40,streetZ:-40});
  big(city()?'LOS ARCOS':timed()?'60 SEGUNDOS':'NYRA',.9);
  animateRival(0);
  hud();
 }

 function clear(){
  MOVIMIENTO.clear();
  ELEMENTOS.clear();
  for(const o of satellites){o.orbit=null;o.held=null}
  satellites.length=0;
  launches.clear();
  ONDA.reset();
  RAFAGA.clear();
  PRENSA.reset();
  if(city())URBE.clear();
  if(bridge())PUENTE.clear();
  $('lanes').hidden=true;
  $('rnd').classList.remove('urgent');
  VUELO.reset();
  focus=counter=null;
  if(storm())TORMENTA.clear();
  if(mode==='duelo'&&nyra){
   if(held===orb||held===link)held=null;
   link.held=null;
   S.remove(nyra.g,nyra.shadow,orb.m,light);
   orb.alive=false;
   duel=null;
  }
  $('againPause').textContent='Reiniciar misión';
  $('bp').querySelector('b').textContent='Tú';
  document.body.classList.remove('duelo','libre','tormenta','reto','ciudad','puente');
  const restoreView=bridge();
  mode=null;
  if(restoreView)resize();
 }

 function message(text){
  duel.notice=text;
  duel.noticeTime=1.2;
 }

 function score(points){
  duel.streak++;
  duel.points+=points*Math.min(duel.streak,4);
 }

 function strike(damage,points,label){
  // La ráfaga detenida alimenta un único impacto, incluso si llegan a la
  // vez la órbita, un objeto aplastado y la onda. Soltar en V no la consume.
  if(city()&&duel.stored){
   duel.stored=false;
   damage++;points+=100;
   label='Combo temporal';
   ring(center,GOLD,6,.55);
  }
  duel.shield=Math.max(0,duel.shield-damage);
  duel.hit=.4;
  score(points);
  message(label+'  ·  −'+damage+' de escudo');
  ring(center,BLUE,4,.36);
  burst(center.clone(),GOLD,18,6);
  tone(170,.28,'triangle',.09,0,60);
  tone(510+duel.streak*27,.24,'sine',.045,.08);
  slowFor(.36,.18);
 }

 // Los objetos pequeños siguen objetivos móviles mediante los resortes de la misión.
 function circle(dt){
  if(focus!==held){focus=held;charge=0}
  if(!held || held.avPanel||held===link)return;
  const previous=charge;
  charge+=dt;
  // Sesenta intervalos de 1/60 s pueden sumar 0.99999999999.
  if(Math.abs(charge-1)<1e-8)charge=1;
  if(previous<1 && charge>=1){
   const nearby=objs.filter(o=>o!==held && o.alive && o._av && !o.held && !o.fly
    && !o.locked && o.mass<12 && !o.ttl && o.p.distanceTo(cam.position)<33
    && (!city()||o.p.distanceTo(held.p)<11&&MANZANAS.clearLine(held.p,o.p)));
   nearby.sort((a,b)=>a.p.distanceToSquared(held.p)-b.p.distanceToSquared(held.p));
   for(const o of nearby.slice(0,4)){
    o.held='lev';o.own='p';o.orbit=o.p.clone();
    satellites.push(o);
   }
   if(satellites.length){
    tone(210,.45,'sine',.055,0,680);
    ring(held.p,GOLD,2,.45);
   }
  }
  angle+=dt*1.9;
  const radius=Math.max(1.05,held.r+.7);
  satellites.forEach((o,i)=>{
   const a=angle+i*2*Math.PI/satellites.length;
   o.orbit.set(held.p.x+Math.cos(a)*radius,
    Math.max(.7,held.p.y+Math.sin(a)*radius*.84),
    held.p.z+Math.sin(a)*radius*.42);
  });
 }

 function release(o,fast,target){
  if(!active())return false;
  const charged=satellites.length>0;
  for(const item of satellites){
   item.held=null;
   item.orbit=null;
   item.fly=fast?1:0;
   if(fast){
    item.v.copy(target).sub(item.p).normalize().multiplyScalar(24);
    item.spin.set(2,4,3);
   }
  }
  if(fast)total+=satellites.length+1;
  satellites.length=0;
  focus=null;charge=0;
  if(storm())return TORMENTA.release(o,fast,charged);
  if(mode!=='duelo')return false;
  if(o===link){
   duel.grip=0;
   duel.recover=fast?2.6:1.15;
   if(fast){
    const near=duel.range<6.3;
    repel(17);
    strike(near?2:1,near?160:90,near?'Impulso cercano':'Impulso');
    RESONANCIA.fly(center);
    ev('throw');
   }
   return true;
  }
  if(o!==orb){
   if(city()&&!aimed())return false;
   if(fast){
    // Una salva representa un único impacto aunque contenga varios objetos.
    // Aprende de los lanzamientos rápidos. Las órbitas y los vehículos
    // siempre rompen la defensa y reinician la secuencia.
    duel.quick=charged||o.mass>=60||o.crushed?0:duel.quick+1;
    const dodge=!city()&&duel.quick===2;
    const reflect=!city()&&duel.quick>=3&&!counter;
    if(dodge){
     duel.dodge=.86;
     duel.direction=center.x>0?-1:1;
     message('Nyra esquiva · Carga la órbita');
    }
    if(reflect){
     duel.quick=0;
     duel.parry=.8;
     message('Nyra bloquea · Prepárate para atrapar');
    }
    launches.set(o,{time:0,dodge,reflect,damage:(o.mass>=60?2:1)+(charged?1:0)+(o.crushed?1:0)});
   }
   return false;
  }
  if(!fast){resetSphere();return true}
  duel.quick=0;
  origin.copy(o.p);
  duel.phase='return';
  duel.clock=0;
  duel.damage=charged?3:2;
  RESONANCIA.fly(orb.p);
  ring(o.p,GOLD,2.1,.4);
  ev('throw');
  return true;
 }

 function resetSphere(){
  if(duel.phase==='volley'&&!RAFAGA.falling)RAFAGA.clear();
  orb.alive=orb.m.visible=false;
  duel.phase='charge';
  duel.turn++;
  duel.side*=-1;
  duel.clock=0;
 }

 function repel(speed){
  duel.speed=speed;
  duel.stagger=.88;
  duel.quick=0;
  flatRing(new V(center.x,.12,center.z),GOLD,6,.52);
 }

 // Se anticipa el avance al cargar y el repliegue al soltar la esfera.
 // Al sujetarla, la distancia de la mano toma el control incluso en el alto.
 function moveRival(sdt,dt){
  const d=duel;
  const locked=held===link;
  const step=locked?dt:sdt;
  d.stagger=Math.max(0,d.stagger-sdt);
  d.recover=Math.max(0,d.recover-sdt);
  if(city()){
   // En la plaza Nyra permanece en coordenadas del mundo. Girar la cámara
   // no desplaza a la rival ni cambia el punto de llegada de sus ataques.
   const aim=locked?camRayPoint(H.x,H.y,holdD):null;
   const blend=1-Math.exp(-(locked?8:3)*step);
   const x=locked?aim.x:2.6*Math.sin(d.elapsed*.68);
   const z=locked?aim.z:-40+1.6*Math.sin(d.elapsed*.95);
   const distance=Math.max(.1,d.range);
   const push=d.speed*step/distance;
   d.x=THREE.MathUtils.clamp(d.x+(x-d.x)*blend+(d.x-cam.position.x)*push,-6,6);
   d.streetZ=THREE.MathUtils.clamp(d.streetZ+(z-d.streetZ)*blend+(d.streetZ-cam.position.z)*push,-46,-34);
   d.speed*=Math.exp(-step*2.5);
   d.lift+=((locked?THREE.MathUtils.clamp(aim.y-1.45,0,4):0)-d.lift)*blend;
   d.range=Math.max(.5,Math.hypot(d.x-cam.position.x,d.streetZ-cam.position.z));
   if(locked&&(d.grip+=dt)>=2.8){throwHeld(false);message('Nyra se libera')}
   return;
  }
  let targetX=2.15*Math.sin(d.elapsed*.69),height=0;
  const assault=THREE.MathUtils.smoothstep(d.clock,0,d.turn?1.24:1.92);
  const approach=d.shield<=5?4.7:5.9;
  let distance=d.phase==='charge'?11+(approach-11)*assault:11.8;
  if(locked){
   d.grip+=dt;
   const aim=camRayPoint(H.x,H.y,holdD);
   distance=THREE.MathUtils.clamp(-aim.z,3.9,16);
   targetX=aim.x;
   height=THREE.MathUtils.clamp(aim.y-1.45,.08,2.8);
  }
  if(!step)return;
  const drift=d.stagger>0&&!locked;
  const k=locked?8:4.5;
  // Solución exacta del resorte con amortiguación crítica. Mientras retrocede
  // conserva el impulso del golpe antes de volver a perseguir al jugador.
  if(drift){
   d.range+=d.speed*(1-Math.exp(-2.2*step))/2.2;
   d.speed*=Math.exp(-step*2.2);
  }else{
   const error=d.range-distance, v=d.speed+k*error, decay=Math.exp(-k*step);
   d.range=distance+(error+v*step)*decay;
   d.speed=(d.speed-k*v*step)*decay;
  }
  d.range=THREE.MathUtils.clamp(d.range,3.9,18);
  d.x+=(targetX-d.x)*(1-Math.exp(-step*(locked?10:6)));
  d.lift+=(height-d.lift)*(1-Math.exp(-step*7));
  if(locked&&d.grip>=2.8){
   throwHeld(false);
   message('Nyra se libera');
  }
 }

 function animateRival(sdt){
  const d=duel, t=d.elapsed;
  const locked=held===link;
  const charging=d.phase==='charge'&&!locked&&d.stagger<=0&&engaged();
  const power=charging?Math.min(1,d.clock/(d.turn===0?2:1.35)):0;
  // La mano recoge la esfera y se extiende justo antes de soltarla.
  // Todos los movimientos comparten el reloj que se detiene con el índice.
  const reach=d.phase==='clash'?1:charging?THREE.MathUtils.smoothstep(power,.78,1):
   d.phase==='incoming'?1-THREE.MathUtils.smoothstep(d.clock,.08,.84):0;
  const gather=THREE.MathUtils.smoothstep(power,0,.75)*(1-reach);
  const drift=Math.sin(t*.69), breath=Math.sin(t*2.35);
  const sidestep=d.direction*Math.sin(d.dodge/.86*Math.PI);
  const limit=Math.min(7,.68*d.range/cam.projectionMatrix.elements[0]);
  const x=city()?d.x:THREE.MathUtils.clamp(d.x+1.65*sidestep,cam.position.x-limit,cam.position.x+limit);
  const guard=.5+.5*Math.sin(t*1.6);
  const twist=.28*Math.cos(t*1.25)+d.side*(.37*gather-.43*reach);
  nyra.g.position.set(x,Math.max(.04,.34+.14*breath+d.lift-d.hit*.65),city()?d.streetZ:-d.range);
  nyra.g.rotation.set(-d.hit*.42+THREE.MathUtils.clamp(-d.speed*.014,-.26,.14),Math.atan2(cam.position.x-x,cam.position.z-nyra.g.position.z),.06*drift-.23*sidestep);
  nyra.spine.rotation.set(.05+.13*reach-.09*gather,twist,-.07*Math.cos(t*.69));
  nyra.head.rotation.set(.11+.035*breath,-twist*.87,.04*Math.cos(t*.69));
  for(const [i,arm] of nyra.arms.entries()){
   const side=i===0?-1:1;
   const active=side===d.side;
   const pull=active?gather:0, push=active?reach:0;
   const balance=active?0:gather+reach;
   const rest=(i?guard:1-guard)*(1-gather-reach);
   arm.rotation.set(-.14-.42*pull-1.29*push+.32*balance-.28*rest,
    side*(.22*pull-.1*push),side*(.35+.56*pull-.17*push+.22*balance+.09*breath+.33*rest));
   arm.userData.elbow.rotation.set(-.32-1.46*pull+.11*push-1.04*rest,-side*.25*rest,-side*(.14+.12*pull+.34*rest));
   const leg=nyra.legs[i];
   const stride=side*(.66+.27*Math.sin(t*1.38)+twist*.44);
   leg.rotation.set(-.26+.44*stride,side*.26,side*(.19+.04*breath));
   leg.userData.knee.rotation.x=.49-.23*stride;
  }
  if(locked||d.stagger>0){
   const brace=locked?1:Math.min(1,d.stagger*2.6);
   for(const [i,arm] of nyra.arms.entries()){
    arm.rotation.z+=(i?1:-1)*.82*brace;
    arm.rotation.x-=.34*brace;
    nyra.legs[i].userData.knee.rotation.x+=.35*brace;
   }
  }
  if(d.parry>0){
   const arm=d.side>0?nyra.aL:nyra.aR;
   const raise=Math.sin(d.parry/.8*Math.PI);
   arm.rotation.x-=raise;
   arm.userData.elbow.rotation.x-=raise*.5;
  }
  nyra.coat.rotation.set(.12+.09*Math.sin(t*2.35-.7),-.13*Math.cos(t*1.38),.1*Math.cos(t*.69));
  nyra.aura.material.opacity=.09+power*.08;
  nyra.shield.material.uniforms.glow.value=.46+power*.24+d.hit*2.4+d.parry;
  nyra.shield.material.uniforms.bound.value=locked?1:0;
  nyra.shield.material.uniforms.clock.value=t;
  nyra.shield.material.uniforms.hit.value=d.hit;
  const altitude=nyra.g.position.y;
  nyra.shadow.position.set(x,.029,nyra.g.position.z);
  nyra.shadow.scale.set(2.35+altitude,1,1.7+altitude);
  nyra.shadow.material.opacity=.88/(1+altitude*1.6);
  nyra.orb.visible=charging;
  orb.plasma.uniforms.clock.value=t;
  orb.plasma.uniforms.strength.value=power;
  const captured=d.phase==='held'||d.phase==='return'||held===orb;
  const warm=captured||charging&&volley();
  orb.plasma.uniforms.caught.value=warm?1:0;
  light.color.setHex(warm?0xffa74e:0x67deff).convertSRGBToLinear();
  center.copy(nyra.g.position);
  center.y+=1.25;
  const hand=ACTORES.palm(nyra,d.side,t);
  if(d.phase==='clash')hand.getWorldPosition(clashHand);
  if(charging){
   hand.getWorldPosition(tmp);
   nyra.g.worldToLocal(tmp);
   nyra.orb.position.set(tmp.x+d.side*.06,tmp.y+.17*(1-reach),tmp.z+.14+power*.13);
   nyra.orb.scale.setScalar(.56+power*1.17);
   nyra.orb.getWorldPosition(origin);
   light.position.copy(origin);
   light.intensity=.72+power*1.82;
   if(power===1){
    d.phase='incoming';d.clock=0;
    d.aimX=cam.position.x;
    d.aimZ=cam.position.z;
    d.aimHeight=cam.position.y;
    if(volley()){
     d.phase='volley';
     d.duration=d.turn?2.15:3.3;
     nyra.orb.visible=false;
     RAFAGA.start(origin);
     return;
    }
    d.duration=d.shield<=5?2.3:3.2;
    Object.assign(orb,{alive:true,held:null,own:'r',fly:1});
    orb.p.copy(origin);
    orb.m.visible=true;
    nyra.orb.visible=false;
    halo.material.color.copy(col(BLUE));
    RESONANCIA.fly(orb.p,true);
   }
  }
  orb.m.rotation.z+=sdt*2.7;
 }

 function pick(x,y){
  if(storm())return TORMENTA.pick(x,y);
  if(!duel||(!counter&&duel.phase!=='incoming'))return null;
  const target=counter||orb;
  if(city()&&!URBE.focus(target.p))return null;
  const [sx,sy]=toScreen(target.p);
  const r=Math.max(42,Math.min(85,innerHeight*.09));
  return Math.hypot(x-sx,y-sy)<r?target:null;
 }

 function rivalAt(x,y){
  if(!duel||duel.recover>0||duel.stagger>0||duel.shield===0||!aimed())return null;
  const [sx,sy]=toScreen(center);
  const pixels=innerHeight*cam.projectionMatrix.elements[5]/(2*duel.range);
  const rx=Math.max(23,pixels*.6),ry=Math.max(36,pixels*1.07);
  return ((x-sx)/rx)**2+((y-sy)/ry)**2<=1?link:null;
 }

 function blocked(point){
  if(!held||held===link||held===orb||duel.clock<.32)return false;
  if(city()&&(!URBE.focus(point)||!URBE.focus(held.p)))return false;
  const [x,y]=toScreen(held.p);
  const [sx,sy]=toScreen(point);
  const size=held.r*innerHeight*cam.projectionMatrix.elements[5]/(2*held.p.distanceTo(cam.position));
  return Math.hypot(x-sx,y-sy)<Math.max(26,Math.min(size,innerHeight*.23))+14;
 }

 function evaded(){
  return Math.abs(cam.position.y-duel.aimHeight)>1.8||Math.hypot(cam.position.x-duel.aimX,cam.position.z-duel.aimZ)>1;
 }

 function volleyStep(sdt,dt){
  const d=duel, k=Math.min(1,d.clock/d.duration);
  RAFAGA.step(k,sdt);
  light.position.copy(RAFAGA.center);
  light.intensity=1.3;
  if(RAFAGA.freeze(dt)){
   d.stops+=5;
   score(150);
   P.st=Math.min(100,P.st+12);
   if(city())d.stored=true;
   message(city()?'5 balas · Próximo golpe +1':'5 balas detenidas');
   resetSphere();
  }else if(!stopOn&&blocked(RAFAGA.center)){
   d.blocks++;score(75);
   burst(held.p,GOLD,14,5);
   RESONANCIA.hit(held.p,held.mass,.6);
   message('Ráfaga bloqueada');
   resetSphere();
  }else if(k>=1&&!stopOn){
   if(evaded()){
    d.evades++;score(100);message('Ráfaga esquivada');
   }else{
    d.streak=0;
    hitPlayer(25,RAFAGA.center);
    message('Ráfaga · −1');
   }
   resetSphere();
  }
 }

 function startClash(power){
  duel.phase='clash';duel.clock=0;duel.clashes++;
  duel.clashPower=power;
  duel.pulses++;
  ring(orb.p,GOLD,2.4,.42);
  burst(orb.p,BLUE,12,3);
  tone(81,.5,'triangle',.086,0,310);
 }

 function clashStep(){
  const d=duel;
  ENERGIA.connect(orb.p,clashHand,d.clock,d.clashPower);
  light.intensity=3+2*Math.sin(d.clock*39);
  if(d.clock<.48)return;
  ONDA.endClash();
  ENERGIA.detonate(orb.p,d.clashPower);
  d.blocks++;
  burst(orb.p,GOLD,24,7);
  flatRing(orb.p,BLUE,7,.48);
  ring(orb.p,'#fff4d2',5,.42);
  RESONANCIA.hit(orb.p,120,1);
  shake=.19;
  if(d.clashPower>=.85){
   d.wonClashes++;
   origin.copy(orb.p);
   d.phase='return';d.clock=0;
   d.damage=3;
   d.perfect=false;
   d.rebound=true;
   message('Choque ganado');
  }else{
   message('Empate · Carga al 85 %');
   score(75);
   resetSphere();
  }
 }

 function sphereStep(){
  const d=duel;
  if(d.phase==='incoming'){
   if(held===orb){
    d.catches++;
    d.perfect=!stopOn && d.clock/d.duration>=.74;
    if(d.perfect)message('¡En el último instante!');
    d.phase='held';
    halo.material.color.copy(col(GOLD));
    P.st=Math.min(100,P.st+16);
   }else{
    const k=Math.min(1,d.clock/d.duration);
    // Nyra apunta a la altura al soltar la esfera. La trayectoria queda
    // fijada y un cambio de altura posterior permite esquivarla.
    orb.p.copy(origin).lerp(tmp.set(d.aimX,d.aimHeight,d.aimZ),k*(city()?.96:.85));
    // Curvar el vuelo en coordenadas de pantalla mantiene la esfera al
    // alcance de ambas manos también al girar el teléfono a vertical.
    const lens=cam.projectionMatrix.elements[0];
    const startX=THREE.MathUtils.clamp((origin.x-d.aimX)*lens/-origin.z,-.7,.7);
    const offset=startX*(1-k)+d.side*.28*Math.sin(k*Math.PI);
    if(!city())orb.p.x=d.aimX+offset*-orb.p.z/lens;
    orb.p.y+=(d.turn%3===2?-1.2:.68)*Math.sin(k*Math.PI);
    if(blocked(orb.p)){
     d.blocks++;
     score(75);
     message('Bloqueo  ·  +'+75*Math.min(d.streak,4));
     burst(orb.p.clone(),BLUE,16,5);
     tone(470,.32,'triangle',.08,0,750);
     resetSphere();
    }else if(k>=1&&evaded()){
     d.evades++;
     score(100);
     message('Esquiva · +'+100*Math.min(d.streak,4));
     noise(.32,.075,1450);
     resetSphere();
    }else if(k>=1){
     d.streak=0;
     message('Impacto  ·  −1');
     resetSphere();
     hitPlayer(25,orb.p);
    }
   }
  }else if(d.phase==='return'){
   const k=Math.min(1,d.clock/.52);
   orb.p.copy(origin).lerp(center,k);
   orb.p.y+=Math.sin(k*Math.PI)*.8;
   if(k>=1){
    if(d.rebound){
     repel(19);
     strike(d.damage,250,'Choque ganado');
     d.rebound=false;
    }else strike(d.damage,d.perfect?250:150,d.perfect?'Devolución perfecta':'Devolución');
    resetSphere();
   }
  }
  if(orb.alive){
   orb.m.position.copy(orb.p);
   light.position.copy(orb.p);
   if(d.phase!=='clash')light.intensity=2.4;
  }
 }

 // La defensa devuelve el mismo cuerpo físico que se lanzó. Sustituye
 // el ataque en curso para que nunca haya dos avisos de captura a la vez.
 function redirect(o){
  counter=o;
  o.fly=1;
  o.own='nyra';
  orb.m.visible=orb.alive=nyra.orb.visible=false;
  duel.phase='counter';
  duel.clock=0;
  duel.duration=2.7;
  duel.parry=.8;
  origin.copy(o.p);
  ring(o.p,BLUE,2,.32);
  message('¡Te lo devuelve!');
  RESONANCIA.fly(o.p,true);
 }

 function counterStep(sdt){
  const o=counter,d=duel;
  if(!o.alive||!o._av){counter=null;resetSphere();return}
  if(held===o){
   counter=null;
   d.catches++;
   score(100);
   message('Contraataque atrapado');
   resetSphere();
   return;
  }
  if(!sdt||o._av.suspended)return;
  const k=Math.min(1,d.clock/d.duration);
  light.position.copy(o.p);
  light.intensity=2;
  const guarded=blocked(o.p);
  if(guarded||k===1){
   if(guarded){d.blocks++;score(75);message('Bloqueo')}
   else if(o.p.distanceTo(cam.position)<2.4){
    d.streak=0;hitPlayer(25,o.p);message('Impacto  ·  −1');
   }
   o.rb.setLinvel({x:0,y:1,z:-2},true);
   o.fly=0;o.own=null;
   counter=null;
   resetSphere();
   return;
  }
  // Un objetivo móvil mantiene el arco al alcance de la mano en vertical.
  tmp.copy(origin).lerp(cam.position,k*.86);
  tmp.x=cam.position.x+(tmp.x-cam.position.x)*(1-k);
  tmp.y+=Math.sin(k*Math.PI)*.5;
  o.rb.setLinvel(tmp.sub(o.p).multiplyScalar(16).clampLength(0,12),true);
 }

 function guideLaunches(sdt){
  for(const [o,salvo] of launches){
   salvo.time+=sdt;
   if(!o.alive||!o._av||o.held||salvo.time>2.4){launches.delete(o);continue}
   if(salvo.dodge){
    if(sdt>0&&!o._av.wasHeld&&!o._av.suspended){
     // El lanzamiento sigue en línea recta y pasa junto a Nyra.
     o.rb.setLinvel({x:o.v.x,y:o.v.y,z:-16},true);
     launches.delete(o);
    }
    continue;
   }
   // El escudo de Nyra atrae las salvas. Rapier sigue resolviendo los obstáculos.
   if(sdt>0 && !o._av.wasHeld && !o._av.suspended){
    const speed=o.mass>=60?14:21;
    o.rb.setLinvel(tmp.copy(center).sub(o.p).normalize().multiplyScalar(speed),true);
   }
  }
 }

 function update(sdt,dt){
  if(bridge()){P.st=100;return}
  circle(dt);
  if(storm()){TORMENTA.update(sdt,dt);return}
  if(PRENSA.step(dt)&&duel){
   duel.crushes++;
   score(80);
   message('Aplastado · +1 de daño');
  }
  if(challenge()){
   if(timed()&&!stopOn)duel.remaining=Math.max(0,duel.remaining-dt);
   if(RAFAGA.falling)RAFAGA.step(0,sdt);
  }
  if(city())URBE.update(sdt,duel);
  const enemy=challenge()&&duel.phase==='incoming'&&held!==orb&&(!city()||URBE.focus(orb.p))?orb.p:null;
  const focusPoint=aimed()?center:null;
  const hit=ONDA.step(sdt,dt,focusPoint,enemy);
  ELEMENTOS.step(sdt,dt,focusPoint,duel?.shield?center:null,strike);
  if(!duel){P.st=100;return}
  if(city()&&duel.cleared){duel.noticeTime=Math.max(0,duel.noticeTime-dt);return}
  if(hit.clash)startClash(hit.clash);
  if(hit.direct){
   const impact=hit.direct;
   if(held===link)throwHeld(false);
   if(!challenge()&&duel.phase==='incoming'){
    burst(orb.p,BLUE,18,5);
    duel.blocks++;
    resetSphere();
   }
   repel(10+impact*11);
   duel.pulses++;
   strike(impact>=.94?2:1,130,'Onda de energía');
  }
  moveRival(sdt,dt);
  if(duel.phase!=='charge'||(held!==link&&duel.stagger<=0&&engaged()))duel.clock+=sdt;
  if(city()&&!engaged()&&duel.phase==='charge')duel.clock=0;
  duel.elapsed+=sdt;
  duel.hit=Math.max(0,duel.hit-sdt);
  duel.dodge=Math.max(0,duel.dodge-sdt);
  duel.parry=Math.max(0,duel.parry-sdt);
  duel.noticeTime=Math.max(0,duel.noticeTime-dt);
  animateRival(sdt);
  if(duel.phase==='volley')volleyStep(sdt,dt);
  else if(counter)counterStep(sdt);
  else{
   if(duel.phase==='clash')clashStep();
   sphereStep();
  }
  if(state==='lose'){ONDA.reset();ELEMENTOS.clear();VUELO.close();RAFAGA.clear()}
  guideLaunches(sdt);
 }

 function afterPhysics(sdt){
  if(bridge()){PUENTE.step(sdt);return}
  if(storm()){TORMENTA.afterPhysics(sdt);return}
  if(duel && sdt>0 && state==='play'){
   for(const [o,salvo] of launches){
    if(salvo.dodge||o.p.distanceTo(center)>1.15+Math.min(2.4,o.r))continue;
    launches.delete(o);
    if(salvo.reflect&&!counter&&['charge','incoming'].includes(duel.phase)){
     redirect(o);
     continue;
    }
    o.rb.setLinvel({x:0,y:2,z:-3},true);
    strike(salvo.damage,100,salvo.damage>1?'Impacto potente':'Impacto');
   }
   if(city()&&duel.shield===0&&!duel.cleared){
    duel.cleared=true;
    if(held===orb||held===link)throwHeld(false);
    ONDA.reset();RAFAGA.clear();launches.clear();
    orb.alive=false;duel.phase='explore';
    S.remove(nyra.g,nyra.shadow,orb.m,light);
    burst(center,BLUE,32,8);
    flatRing(center.clone().setY(.12),GOLD,14,.82);
    message('Plaza liberada');
   }else if(!city()&&duel.shield===0){
    // Dejar que se vea el último impacto antes de presentar el resultado.
    state='victory';
    ELEMENTOS.clear();
    RAFAGA.clear();
    VUELO.close();
    ONDA.reset();
    cancelArenaInput();
    duel.clock=0;
    duel.altitude=nyra.g.position.y;
    nyra.orb.visible=orb.m.visible=false;
    light.position.copy(center);
    burst(center.clone(),BLUE,38,10);
    flatRing(center.clone().setY(.15),GOLD,14,.85);
    tone(392,.6,'sine',.08);
    tone(494,.6,'sine',.075,.16);
    tone(587,.8,'sine',.07,.33);
   }else if(timed()&&duel.remaining<=0){
    duel.expired=true;
    ELEMENTOS.clear();
    state='lose';stT=1.25;
    big('TIEMPO',1.25);
    VUELO.close();ONDA.reset();RAFAGA.clear();cancelArenaInput();
   }
  }
  hud();
 }

 function victoryStep(dt){
  duel.clock+=dt;
  const k=Math.min(1,duel.clock/1.25);
  nyra.shield.scale.setScalar(1+3*k);
  nyra.shield.material.uniforms.glow.value=1.4*Math.pow(1-k,3);
  nyra.g.position.y=duel.altitude*(1-k*k);
  nyra.g.rotation.x=-.18*Math.sin(k*Math.PI);
  light.intensity=6*(1-k);
  if(k===1)finish(1);
 }

 function hud(){
  const text=city()?URBE.objective(duel):duel?(duel.noticeTime>0?duel.notice:
   duel.points+' pts'+(duel.streak>1?'  ·  ×'+Math.min(4,duel.streak):'')):
   satellites.length?'En órbita  ·  '+satellites.length:'Objetos lanzados  ·  '+total;
  if($('objective').textContent!==text)$('objective').textContent=text;
  if(!duel)return;
  $('hpR').style.width=100*duel.shield/MAX_SHIELD+'%';
  const health=$('bp').querySelector('b');
  const hearts='Tú  ·  '+Math.ceil(P.hp/25);
  if(health.textContent!==hearts)health.textContent=hearts;
  const name=city()&&duel.cleared?'Plaza libre':'Nyra  ·  '+duel.shield;
  const pace=city()?'Ciudad':timed()?Math.ceil(duel.remaining)+' s':duel.shield<=5?'Ráfaga':'Duelo';
  $('rnd').classList.toggle('urgent',timed()&&duel.remaining<=10);
  if($('rname').textContent!==name)$('rname').textContent=name;
  if($('rnd').textContent!==pace)$('rnd').textContent=pace;
 }

 function hint(){
  if(bridge())return PUENTE.hint();
  if(storm())return TORMENTA.hint();
  const elemental=ELEMENTOS.hint();
  if(elemental)return elemental;
  if(challenge()){
   if(duel.phase==='clash')return 'Choque de poderes · '+Math.floor(duel.clashPower*100)+' %';
   if(RAFAGA.falling&&stopOn)return useCam?'Baja el índice para dejar caer las balas':'Suelta '+(IS_TOUCH?'Alto':'Espacio')+' para dejar caer las balas';
   if(duel.phase==='volley'&&!held){
    if(stopOn)return 'Frenando balas · '+Math.floor(100*RAFAGA.progress)+' %';
    if(evaded())return 'Ráfaga fuera de tu carril';
    return useCam?'Balas · Mantén solo el índice izquierdo arriba':IS_TOUCH?'Balas · Mantén Alto':'Balas · Mantén Espacio';
   }
   if(engaged()&&duel.phase==='charge'&&volley()&&!held&&!ONDA.amount)return useCam?'Vienen balas · Prepara el índice izquierdo':'Vienen balas · Prepara '+(IS_TOUCH?'Alto':'Espacio');
  }
  const waveHint=ONDA.hint();
  if(waveHint)return waveHint;
  if(city()&&URBE.steering)return 'V izquierda · Sube para avanzar, relaja para parar';
  if(held===link){
   if(duel.grip>1.95)return '¡Nyra se libera! Lánzala ya';
   return useCam?'Acerca o aleja el puño · Abre la derecha para repeler':IS_TOUCH?'Ajusta la distancia o toca Lanzar':'Rueda para mover a Nyra · Pulsa 2 para empujar';
  }
  if(held?.avPanel&&!held.avPanel.loose)return useCam?'Cierra también la izquierda':IS_TOUCH?'Mantén Alto':'Mantén F';
  if(held){
   const launch=useCam?'Abre la derecha para lanzar · V para soltar':IS_TOUCH?'Toca Lanzar con otro dedo':'Pulsa 2 para lanzar';
   if(AVENIDA.canCrush(held)){
    if(PRENSA.progress)return 'Aplastando · '+Math.round(100*PRENSA.progress)+' %';
    if(useCam)return PRENSA.armed?'Cierra también la izquierda para aplastar':'Abre la izquierda y luego ciérrala para aplastar';
    return IS_TOUCH?'Mantén Aplastar con otro dedo':'Mantén C para aplastar · 2 para lanzar';
   }
   if(held.crushed)return 'Aplastado · '+launch;
   return (satellites.length?'En órbita · ':'')+launch;
  }
  if(P.st<5)return 'Recuperando energía…';
  if(useCam&&H.pinch)return 'Abre la derecha para apuntar';
  if(counter)return 'Atrapa el objeto que Nyra te devuelve';
  if(city()&&(duel.phase==='charge'||duel.cleared))return URBE.hint(duel);
  if(challenge()&&duel.phase==='incoming'&&!evaded()){
   if(ONDA.cooldown)return 'Onda en '+ONDA.cooldown.toFixed(1)+' s · Atrapa o esquiva';
   if(P.st<ONDA.cost)return 'Recuperando energía · Atrapa o esquiva';
   return useCam?'Junta las palmas · Separa al 85 % para ganar':'Mantén '+(IS_TOUCH?'Onda':'Q')+' y suelta al 85 % para ganar';
  }
  if(duel?.phase==='incoming'){
   if(Math.hypot(cam.position.x-duel.aimX,cam.position.z-duel.aimZ)>1)return 'La esfera pasará por otro carril';
   const offset=cam.position.y-duel.aimHeight;
   if(Math.abs(offset)>1.8)return offset>0?'La esfera pasará por debajo':'La esfera pasará por encima';
   if(!duel.turn&&!stopOn)return 'Atrapa la esfera o cambia de altura para esquivarla';
   return useCam?'Cierra la derecha sobre la esfera':IS_TOUCH?'Mantén pulsada la esfera':'Mantén el clic sobre la esfera';
  }
  if(stopOn)return 'Tiempo detenido';
  if(timed()&&duel.phase==='charge')return useCam?'Agarra un coche y cierra también la izquierda':'Agarra un coche y mantén '+(IS_TOUCH?'Aplastar':'C');
  if(duel?.phase==='return')return 'Devolviendo la esfera';
  if(duel&&rivalAt(H.x,H.y))return useCam?'Cierra la derecha sobre Nyra':IS_TOUCH?'Mantén pulsada a Nyra':'Mantén el clic sobre Nyra';
  if((!duel||duel.turn===0)&&!ONDA.cooldown)return useCam?'Acerca las dos palmas abiertas para cargar':IS_TOUCH?'Mantén Onda y suelta para empujar':'Mantén Q y suelta para lanzar una onda';
  if(duel)return duel.turn===0?'Atrapa su esfera o levanta un objeto para bloquearla':
   useCam?'Levanta el índice izquierdo para ganar tiempo':IS_TOUCH?'Mantén Alto para ganar tiempo':'Mantén Espacio para ganar tiempo';
  return 'Sostén un objeto un segundo para levantar varios';
 }

 function draw(g,w,h){
  if(!active())return;
  if(bridge()){PUENTE.draw(g,w,h);return}
  if(storm())TORMENTA.draw(g,w,h);
  if(city())URBE.draw(g,w,h,duel,center);
  g.save();
  g.lineWidth=2.5;
  g.shadowBlur=5;g.shadowColor='#000b';
  // El anillo se vacía al acercarse la esfera y se congela con el tiempo.
  if(counter||duel?.phase==='incoming'&&(!city()||URBE.focus(orb.p))){
   const [x,y]=toScreen((counter||orb).p);
   const k=duel.clock/duel.duration;
   const r=Math.min(w*.14,Math.max(26,h*.05)+k*k*32);
   g.strokeStyle='#ffffff52';
   g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();
   g.strokeStyle=k>.74?'#ffc38c':BLUE;
   g.beginPath();g.arc(x,y,r,-Math.PI*.5,Math.PI*(1.5-2*k));g.stroke();
  }
  if(PRENSA.progress){
   g.strokeStyle=GOLD;
   g.beginPath();g.arc(H.x,H.y,30,-Math.PI/2,Math.PI*(2*PRENSA.progress-.5));g.stroke();
  }else if(held===link){
   g.strokeStyle=duel.grip>1.95?'#ff805c':GOLD;
   g.beginPath();g.arc(H.x,H.y,24,-Math.PI/2,Math.PI*(1.5-2*duel.grip/2.8));g.stroke();
  }else if(held&&!held.avPanel&&charge<1){
   g.strokeStyle=GOLD;
   g.beginPath();g.arc(H.x,H.y,23,-Math.PI*.5,Math.PI*(2*charge-.5));g.stroke();
  }
  g.restore();
 }

 function end(win){
  if(bridge()){result=PUENTE.result();return}
  if(storm()){result=TORMENTA.end(win);return}
  if(city()){
   result=['La ciudad te necesita',duel.points+' puntos · Taxis a salvo '+URBE.saved+'/2\nChoques ganados '+duel.wonClashes+' · Balas detenidas '+duel.stops];
   return;
  }
  let record=0;
  const key=timed()?'mente.reto.record.v1':RECORD;
  try{
   record=Number(localStorage.getItem(key))||0;
   if(duel.points>record)localStorage.setItem(key,String(duel.points));
  }catch{}
  const best=Math.max(record,duel.points);
  result=[win?'Escudo roto':duel.expired?'Se acabó el tiempo':'Nyra ganó el duelo',
   duel.points+' puntos · '+(duel.points>record?'Nuevo récord':'Récord de '+best)+
   '\nCapturas '+duel.catches+' · Bloqueos '+duel.blocks+' · Esquivas '+duel.evades];
  if(timed())result[1]+='\nBalas detenidas '+duel.stops+' · Objetos aplastados '+duel.crushes+
   '\nChoques ganados '+duel.wonClashes+' de '+duel.clashes;
 }

 return {
  get selected(){return selected},get active(){return active()},get free(){return mode==='libre'},
  get bridge(){return bridge()},
  get duel(){return mode==='duelo'},get result(){return result},
  get timed(){return timed()},get city(){return city()},get incoming(){return duel?.phase==='incoming'},
  get storm(){return storm()},
  target:()=>storm()?TORMENTA.target():aimed()?center.clone():null,
  start,clear,update,afterPhysics,draw,hint,release,pick,rivalAt,end,victoryStep,
  state:()=>({mode,orbit:satellites.length,total,...duel,...(storm()?TORMENTA.state():{}),
   ...(challenge()?{bullets:RAFAGA.positions()}:{}),
   ...(city()?{saved:URBE.saved,finished:URBE.finished,steering:URBE.steering}:{}),
   rival:duel?toScreen(center).slice(0,2):null,counter:counter?.kind||null,
   sphere:orb?.alive?toScreen(orb.p).slice(0,2):null})
 };
})();
