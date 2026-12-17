// Índice para el tiempo. El puño depende del objeto que sostiene la derecha.
const mind = {pose:'', since:0, sample:null, frames:0, freeze:false, grip:false, missing:0};
const arenaMenu = {target:null, since:0, anchor:null, over:false};
const STOP_HOLD=.28, MAX_STOP=3.5;
function resetOffState(){
 Object.assign(mind,{pose:'',since:0,sample:null,frames:0,freeze:false,grip:false,missing:0});
}
function offLogic(dt){
 if(!useCam)return;
 if(!H.offPresent || arenaMenu.over){
  mind.freeze=mind.grip=false;
  mind.pose='';mind.since=0;mind.sample=null;mind.frames=0;
  return;
 }
 const pose=H.offG;
 if(pose!==mind.pose){
  mind.pose=pose;mind.since=0;mind.frames=0;
  mind.freeze=mind.grip=false;
 }
 mind.since+=dt;
 // Varias imágenes del juego pueden mostrar una sola lectura de la cámara.
 if(mind.sample!==H.offRaw){
  mind.sample=H.offRaw;
  mind.frames++;
  // Exigir una lectura nueva al completar el gesto. Una transición fugaz
  // entre puño y palma no debe detener el tiempo si la cámara se retrasa.
  if(pose==='indexUp'&&mind.frames>=3&&mind.since>=STOP_HOLD)mind.freeze=true;
 }
 if(mind.since>=STOP_HOLD+MAX_STOP)mind.freeze=false;
 mind.grip=!!H.leadPresent&&pose==='fist'&&mind.frames>=2&&mind.since>=.16;
}

// El puño que ya estaba cerrado al agarrar no cuenta. Para comprimir
// exigimos una transición independiente y lecturas nuevas de ambas manos.
const PRENSA=(()=>{
 let target=null,armed=false,press=0,last=null;
 function reset(){
  target=last=null;
  armed=false;press=0;
 }
 function step(dt){
  if(!AVENIDA.canCrush(held)){reset();return false}
  if(target!==held){reset();target=held}
  if(useCam){
   if(!H.leadPresent||!H.offPresent||!H.pinch||!H.raw.fist||ELEMENTOS.points(H.raw)||arenaMenu.over){
    reset();return false;
   }
   if(H.offG!=='fist'){
    if(PULSO.city&&(URBE.steering||mind.freeze))armed=false;
    if(H.offG==='open'||!PULSO.city&&H.offG==='two')armed=true;
    press=0;
    return false;
   }
   if(!armed||!mind.grip){press=0;return false}
  }else if(!kb.c){press=0;return false}
  press+=dt;
  const fresh=last!==H.offRaw;
  last=H.offRaw;
  if(press<.32||useCam&&!fresh)return false;
  AVENIDA.crush(held);
  reset();
  return true;
 }
 return {step,reset,get progress(){return Math.min(1,press/.32)},get armed(){return armed}};
})();

function resetArenaMenu(){
 arenaMenu.target?.classList.remove('arena-hover');
 arenaMenu.target=null;
 arenaMenu.over=false;
 $('arenaCursor').hidden=true;
}
function pauseGame(reason=''){
 if(state!=='play')return;
 state='paused';
 cancelArenaInput();
 $('pauseTitle').textContent=reason||'Pausa';
 $('pauseHelp').textContent=useCam
  ? 'Derecha cerrada para agarrar, abierta para lanzar y en V para soltar. Levanta solo el índice izquierdo para detener el tiempo.'
  : 'Mueve con el ratón o el dedo. Usa la tecla 2 o el botón Lanzar.';
 if(PULSO.bridge)$('pauseHelp').textContent=useCam
  ?'Cierra la derecha sobre una pieza y llévala a su silueta. Abre al ver la marca verde. Coloca primero los pilares y luego los tramos.'
  :'Arrastra cada pieza hasta su silueta y suelta cuando veas la marca verde. Apoya los tramos en los pilares. Las piezas caídas regresan al frente.';
 if(PULSO.city)$('pauseHelp').textContent+=useCam
  ?' Mantén una V izquierda y desplázala para caminar o girar. Con un objeto sujeto, abre y cierra la izquierda para aplastar.'
  :' WASD para caminar y flechas para girar. Mantén C para aplastar o Q para cargar energía.';
 if(ELEMENTOS.active)$('pauseHelp').textContent+=useCam
  ?' Para el rayo, apunta con solo el índice derecho. Para los meteoritos, mantén ambos puños vacíos arriba y separados hasta el tono y bájalos de golpe.'
  :' Mantén R o Rayo para electrificar. Pulsa M o Meteoritos para atacar la zona de enfrente.';
 $('previewToggle').hidden=$('recalibrate').hidden=!useCam;
 $('centerGaze').hidden=!VUELO.active;
 $('previewToggle').textContent=$('cam').hidden?'Mostrar cámara':'Ocultar cámara';
 const info=$('cameraTiming');
 info.hidden=!useCam||camTiming.detected<5||camTiming.frameMs<=0;
 if(!info.hidden){
  const fps=Math.round(camTiming.frames*1000/camTiming.frameMs);
  const ms=Math.round(camTiming.detectMs/camTiming.detected);
  info.textContent=fps+' FPS · Detección de manos en '+ms+' ms de media'+(HL?.threaded?' en segundo plano':'');
 }
 $('pause').hidden=false;
}
function resumeGame(){
 if(state!=='paused'&&state!=='cal')return;
 $('pause').hidden=true;
 cancelArenaInput();
 resetCamTiming();
 state='play';
}
function lostCamera(){
 stopArenaCam();
 if(state==='cal'){
  if(calNext!=='resume')calNext=null;
  calFinish(0);
 }
 pauseGame('Se desconectó la cámara');
 $('msg').textContent='Vuelve a conectar la cámara para continuar con gestos.';
 if(state==='paused'){
  $('centerGaze').hidden=true;
  $('pauseTitle').textContent='Se desconectó la cámara';
  $('pauseHelp').textContent='Puedes seguir sin cámara o volver al inicio para conectarla.';
  $('previewToggle').hidden=$('recalibrate').hidden=true;
  $('tb').classList.toggle('on',IS_TOUCH);
 }
}
$('pauseButton').onclick=()=>pauseGame();
$('resume').onclick=resumeGame;
$('againPause').onclick=()=>{$('pause').hidden=true;startMode('avenida')};
$('bMenu').addEventListener('click',()=>{$('pause').hidden=true;resetArenaMenu()});
$('previewToggle').onclick=()=>{
 $('cam').hidden=!$('cam').hidden;
 $('previewToggle').textContent=$('cam').hidden?'Mostrar cámara':'Ocultar cámara';
};
$('recalibrate').onclick=()=>{$('pause').hidden=true;startCal('resume')};
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseGame();updateRainSound();RESONANCIA.refresh();RESONANCIA.music()}});

function setCameraBusy(busy){
 for(const id of ['arenaCam','bScan','bTest'])$(id).disabled=busy;
 $('camLabel').textContent=busy?'Conectando…':'Jugar con cámara';
}
async function withCamera(next){
 if($('arenaCam').disabled)return;
 audio();
 if(!useCam){
  setCameraBusy(true);
  if(!await startCam())return;
  setCameraBusy(false);
 }
 if(state!=='menu'||next==='connect')return;
 if(next==='scan')startCal(null);
 else if(next==='test')startCal(null,true);
 else if(!CAL.done)startCal('avenida');
 else startMode('avenida');
}
$('arenaCam').onclick=()=>withCamera('play');
$('bScan').onclick=()=>withCamera('scan');
$('bTest').onclick=()=>withCamera('test');
$('camOff').onclick=()=>{stopArenaCam();$('msg').textContent='Cámara apagada.'};
$('m_avenida').onclick=()=>{stopArenaCam();$('msg').textContent='';go('avenida')};

function updateArenaMenu(now,dt){
 if(state==='play'&&useCam){
  mind.missing=H.leadPresent?0:mind.missing+dt;
  if(mind.missing>=1.6)pauseGame('Perdí de vista tu mano');
 }
 if(!useCam||!H.leadPresent||document.hidden){resetArenaMenu();return}
 const cursor=$('arenaCursor'), a=arenaMenu;
 const x=Math.min(innerWidth-1,Math.max(0,H.x)),y=Math.min(innerHeight-1,Math.max(0,H.y));
 if(a.anchor&&Math.hypot(x-a.anchor.x,y-a.anchor.y)>32)a.anchor=null;
 let scope=null;
 if(state==='menu')scope=$('menu');
 if(state==='end')scope=$('end');
 if(state==='paused')scope=$('pause');
 if(state==='play'&&!held&&!H.pinch&&!ONDA.amount)scope=$('side');
 if(state==='play'&&PULSO.city&&(H.offG==='two'||mind.freeze))scope=null;
 if(state==='cal'&&cal.i===4)scope=$('calRes');
 if(state==='cal'&&cal.i<3&&H.open)scope=$('cal');
 const item=document.elementFromPoint(x,y)?.closest('button,summary,label.chk,a[href]');
 let hit=item&&scope?.contains(item)&&!item.disabled?item:null;
 if(state==='menu'&&!hit){
  const card=$('menu').querySelector('main');
  if(y<32)card.scrollTop-=dt*390;
  if(y>innerHeight-32)card.scrollTop+=dt*390;
 }
 a.over=!!hit;
 if(a.target!==hit){
  a.target?.classList.remove('arena-hover');
  a.target=hit;a.since=now;hit?.classList.add('arena-hover');
 }
 cursor.hidden=!(scope&&(state!=='play'||hit));
 const dwell=hit===$('calSkip')?2000:1000;
 if(!cursor.hidden){
  cursor.style.left=x+'px';cursor.style.top=y+'px';
  cursor.style.setProperty('--dwell',(hit&&!a.anchor?Math.min(360,(now-a.since)*360/dwell):0)+'deg');
 }
 if(hit&&!a.anchor&&now-a.since>=dwell){
  a.anchor={x,y};resetArenaMenu();hit.click();
 }
}

function elementGuide(){
 const active=state==='play'&&ELEMENTOS.active;
 const touch=active&&IS_TOUCH&&!useCam;
 const ready=touch&&!held;
 $('launchButton').hidden=ready;
 $('rayButton').hidden=$('meteorButton').hidden=!ready;
 $('elementStatus').hidden=!active||touch;
 if(!active)return;
 const ray=ELEMENTOS.recovery,sky=ELEMENTOS.cooldown;
 const a=touch?'Rayo':useCam?'Índice derecho · Rayo':'R · Rayo';
 const b=touch?'Meteoritos':useCam?'Puños ↑ ↓ · Meteoritos':'M · Meteoritos';
 const label=(id,txt)=>{
  const node=$(id);
  if(node.textContent!==txt)node.textContent=txt;
 };
 label(touch?'rayButton':'rayStatus',ray?'Rayo '+Math.ceil(ray)+' s':a);
 label(touch?'meteorButton':'meteorStatus',sky?(touch?'☄ ':'Meteoritos ')+Math.ceil(sky)+' s':b);
}
function updateGuide(){
 elementGuide();
 const crush=state==='play'&&IS_TOUCH&&!useCam&&AVENIDA.canCrush(held);
 $('crushButton').hidden=!crush;
 $('waveButton').hidden=crush;
 if(!crush&&IS_TOUCH)kb.c=0;
 const showDepth=IS_TOUCH&&!useCam&&state==='play'&&!!held&&!PULSO.bridge;
 if($('depthPad').hidden===showDepth)$('depthPad').hidden=!showDepth;
 if(!showDepth)kb.depth=0;
 let text='';
 if(state==='play'){
  if(useCam&&!H.leadPresent)text='Muestra la mano derecha';
  else if(useCam&&stopOn&&!held&&H.relAgo<1.5)text='Tiempo detenido · Baja el índice izquierdo para continuar';
  else if(PULSO.active)text=PULSO.hint();
  else if(held?.avPanel&&!held.avPanel.loose)text=useCam?'Cierra también la izquierda':IS_TOUCH?'Mantén Alto':'Mantén F';
  else if(held?.avTree&&useCam)text='Árbol horizontal · Haz una V con la derecha para soltar';
  else if(held)text=useCam?'Abre la derecha para lanzar · V para soltar':IS_TOUCH?'Toca Lanzar con otro dedo':'Rueda para acercar · 2 para lanzar';
  else if(stopOn)text='Tiempo detenido';
  else if(gestT>0)text=gestTxt;
  else if(useCam)text=H.pinch?'Abre la derecha para apuntar':'Cierra la derecha sobre un objeto';
  else text=IS_TOUCH?'Mantén pulsado un objeto':'Mantén el clic sobre un objeto';
 }
 if($('gest').textContent!==text)$('gest').textContent=text;
 const status=H.leadPresent?(H.offPresent?'Dos manos':'Derecha'):'Buscando la derecha';
 if(useCam&&$('camst').textContent!==status)$('camst').textContent=status;
}

// Un solo retículo. La marca sobre el objeto sigue su posición física, no el cursor.
function drawFocus(g,w,h){
 if(!H.ok||arenaMenu.over||(useCam&&!H.leadPresent)||ONDA.amount||ONDA.cast)return;
 if(ELEMENTOS.aiming){
  if(!ELEMENTOS.raised&&!IS_TOUCH){
   g.save();g.strokeStyle='#ddd2ff';g.lineWidth=1.8;
   g.beginPath();g.arc(H.x,H.y,11,0,Math.PI*2);g.stroke();g.restore();
  }
  return;
 }
 const obj=held||grabTarget();
 if(PULSO.bridge&&(held||PUENTE.testing))return;
 const color=stopOn?'#b6e1ff':held?'#ffd098':'#e6fff8';
 g.save();
 g.shadowColor='rgba(0,0,0,.8)';g.shadowBlur=5;
 g.lineWidth=1.6;g.strokeStyle=color;g.fillStyle=color;
 if(obj){
  const [x,y]=toScreen(obj.p);
  const r=Math.min(54,Math.max(15,obj.r*h*cam.projectionMatrix.elements[5]/(2*obj.p.distanceTo(cam.position))));
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2;
   g.beginPath();g.arc(x,y,r,a-.36,a+.36);g.stroke();
  }
  const title=obj.name.replace(/^(un|una) /,'')+(held?'  ·  '+obj.p.distanceTo(cam.position).toFixed(1)+' m':'');
  g.font='600 14px system-ui';g.textAlign='center';
  const edge=g.measureText(title).width/2+8;
  g.fillText(title,Math.min(w-edge,Math.max(edge,x)),Math.max(24,y-r-10));
 }
 g.beginPath();g.arc(H.x,H.y,3,0,Math.PI*2);g.fill();
 if(useCam){
  g.beginPath();g.arc(H.x,H.y,10,0,Math.PI*2);g.stroke();
  if(mind.freeze){
   const remaining=1-(mind.since-STOP_HOLD)/MAX_STOP;
   g.beginPath();g.arc(H.x,H.y,17,-Math.PI/2,Math.PI*(2*remaining-.5));g.stroke();
  }
 }
 g.restore();
}

// Las farolas y su reflejo permanecen en la calle entre intentos.
let wetRoad=null;
function renderStreet(now,dt){
 if((state!=='play'&&state!=='victory')||!streetG.userData.road)return;
 if(!wetRoad){
  const post=mat('#31383a',{metalness:.7,roughness:.36});
  const bulb=mat('#ffe7bd',{emissive:col('#ffc178'),emissiveIntensity:3});
  const lamps=[];
  for(const side of [-1,1])for(const z of [-10,-28,-48,-72]){
   const g=new THREE.Group();
   g.position.set(side*8.45,3.45,z+(side===1?0:3));
   if(side===1)g.rotation.y=Math.PI;
   g.add(cyl(.056,.093,6,post,0,-.45,0),box(1.48,.08,.1,post,.72,2.65,0),
     box(.74,.09,.31,bulb,1.15,2.54,0),cyl(.15,.2,.7,post,0,-2.96,0));
   streetG.add(g);lamps.push({g});
  }
  wetRoad=createRainyAvenue({scene:S,renderer:R,camera:cam,lamps,asphalt:streetG.userData.road,alongZ:true,energy:ENERGIA.uniforms});
 }
 drawField(dt);
 wetRoad.render(now,stopOn?0:dt*slow,liteChk.checked||R.getPixelRatio()<.98,PULSO.city);
}

// Un fondo suave de lluvia. Al detener el tiempo se apagan las gotas.
let rainTrack=null;
function updateRainSound(){
 if(!AC)return;
 const audible=state==='play'&&!document.hidden&&!stopOn;
 if(!rainTrack){
  if(!audible)return;
  const buffer=AC.createBuffer(2,AC.sampleRate*3,AC.sampleRate);
  for(let channel=0;channel<2;channel++){
   const samples=buffer.getChannelData(channel);
   let low=0,drop=0;
   for(let i=0;i<samples.length;i++){
    const noise=Math.random()*2-1;
    low=low*.93+noise*.07;
    drop=Math.random()<.001?Math.random():drop*.988;
    samples[i]=low+noise*(.07+drop*.26);
   }
  }
  const source=AC.createBufferSource(), volume=AC.createGain();
  source.buffer=buffer;
  source.loop=true;
  volume.gain.value=0;
  source.connect(volume).connect(AC.destination);
  source.start();
  rainTrack={volume,audible:false};
 }
 if(rainTrack.audible===audible)return;
 rainTrack.audible=audible;
 rainTrack.volume.gain.setTargetAtTime(audible?.12:0,AC.currentTime,audible?.25:.055);
}

// El campo rodea el objeto en el espacio del juego y también se refleja en el
// asfalto. Se actualiza un único búfer de puntos al mover la mano.
const drawField=(()=>{
 const count=72;
 const geo=new THREE.BufferGeometry();
 const coords=new THREE.BufferAttribute(new Float32Array(count*3),3);
 geo.setAttribute('position',coords);
 const material=new THREE.PointsMaterial({
  size:.066,map:glowTex,color:0xffc481,transparent:true,opacity:.85,depthWrite:false,
  blending:THREE.AdditiveBlending
 });
 const field=new THREE.Points(geo,material);
 field.visible=field.frustumCulled=false;
 field.name='Campo de telequinesis';
 S.add(field);
 let spin=0;
 return dt=>{
  field.visible=!!held&&state==='play';
  if(!field.visible)return;
  spin+=dt*(held.mass>60?.8:1.85);
  const radius=Math.max(.48,held.r*1.22);
  const charge=Math.min(1,H.heldT||0);
  field.position.copy(held.p);
  material.size=Math.max(.023,Math.min(.063,radius*.038));
  material.color.setHex(stopOn?0xa7e5ff:0xffc481);
  geo.setDrawRange(0,liteChk.checked?36:count);
  for(let i=0;i<count;i++){
   const angle=i*2.4+spin*(1+i%5*.21);
   const wave=Math.sin(i*37+spin*1.6);
   const r=radius*(1.3+.24*wave-charge*.17);
   coords.setXYZ(i,r*Math.cos(angle),radius*(.59*Math.sin(angle+2*(i%3))+.23*wave),r*Math.sin(angle));
  }
  coords.needsUpdate=true;
 };
})();
