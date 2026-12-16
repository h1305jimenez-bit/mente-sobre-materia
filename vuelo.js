// La cámara del jugador se eleva en el mundo 3D. La mirada y el botón
// comparten la misma trayectoria, también durante el tiempo detenido.
const VUELO=(()=>{
 const TOP=4, EYE=1.6;
 const button=$('flightButton'),label=$('flightAction'),status=$('gazeStatus');
 const enabled=()=>PULSO.duel||PULSO.free;
 let height=0,speed=0,up=false;
 let lane=0,lean=0,leanSince=0;
 const spacing=1.55;
 let tracker=null,ready=false,lastVideo=-1,requested=0,epoch=0;
 let base=null,rest=[],lastSample=null,armed=false,lookingSince=null,samples=0;
 const guide=()=>up?'Mira abajo para aterrizar':'Mira arriba para levitar';

 function show(text){
  if(status.textContent!==text)status.textContent=text;
  status.hidden=!text;
 }

 function clearGesture(){
  lean=0;
  lookingSince=null;
  samples=0;
  status.style.setProperty('--progress','0%');
 }

 function interrupt(){
  if(PULSO.city)URBE.observe(0,0);
  epoch++;
  clearGesture();
  rest=[];
  armed=false;
  lastSample=null;
 }

 function close(){
  interrupt();
  tracker?.close();
  tracker=null;
  ready=false;
  lastVideo=-1;
  requested=0;
  base=null;
  show('');
 }

 function unavailable(){
  close();
  show('Sin lectura facial · Usa el botón');
 }

 async function start(){
  if(!enabled()||!useCam||!$('gaze').checked||tracker)return;
  show('Preparando mirada…');
  // Otro detector, con su propio límite de frecuencia. Un fallo de este
  // modelo no debe apagar la cámara ni interrumpir el control con las manos.
  let handle;
  try{
   handle=tracker=CAMARA.open({face:true});
   if(!await handle.started||handle!==tracker)return;
   ready=true;
   show('Mira al frente un segundo');
  }catch{if(tracker===handle||!handle)unavailable()}
 }

 function setFlight(value){
  if(!enabled()||state!=='play'||up===value)return;
  up=value;
  interrupt();
  if(ready)show('Vuelve al frente');
  label.textContent=up?'Aterrizar':'Levitar';
  button.classList.toggle('aloft',up);
  tone(up?95:310,.68,'sine',.05,0,up?420:82);
  noise(.72,.078,up?870:410);
  if(up)flatRing(camRayPoint(innerWidth/2,innerHeight/2,1.2).setY(.06),'#83e6ff',6,.66);
 }

 function shift(side){
  if(!PULSO.timed||state!=='play')return;
  const next=THREE.MathUtils.clamp(lane+side,-1,1);
  if(next!==lane)noise(.23,.055,680);
  lane=next;
  $('laneLeft').disabled=lane===-1;
  $('laneRight').disabled=lane===1;
 }
 $('laneLeft').onclick=()=>shift(-1);
 $('laneRight').onclick=()=>shift(1);

 // Referencia local de cada partida. La mediana evita que una sola lectura
 // sesgada desplace el centro. Un gesto requiere varias capturas distintas.
 function observe(look,ts){
  if(lastSample!==null&&ts<=lastSample)return;
  if(lastSample!==null&&ts-lastSample>380)interrupt();
  lastSample=ts;
  if(!look){
   if(PULSO.city)URBE.observe(0,0);
   clearGesture();
   rest=[];
   armed=false;
   show('Mira al frente');
   return;
  }
  if(!base){
   const first=rest[0];
   if(first&&(Math.abs(look.pitch-first.pitch)>.10||Math.abs(look.eyes-first.eyes)>.23))rest=[];
   rest.push({roll:0,span:0,...look,ts});
   if(rest.length<6||ts-rest[0].ts<720){
    show('Mira al frente un segundo');
    return;
   }
   const median=key=>rest.map(r=>r[key]).sort((a,b)=>a-b)[Math.floor(rest.length/2)];
   base={eyes:median('eyes'),pitch:median('pitch'),roll:median('roll'),span:median('span')};
   rest=[];
   armed=true;
   show(guide());
   return;
  }

  const sign=up?-1:1;
  const gaze=sign*(look.eyes-base.eyes),pitch=sign*(look.pitch-base.pitch);
  const tilt=PULSO.timed||PULSO.city?(look.roll||0)-base.roll:0;
  const zoom=PULSO.city&&base.span>.02&&look.span>.02?look.span/base.span-1:0;
  if(!armed){
   if(Math.abs(gaze)<.13&&Math.abs(pitch)<.115&&Math.abs(tilt)<.11&&Math.abs(zoom)<.08)armed=true;
   show(armed?guide():'Vuelve al frente');
   return;
  }
  if(PULSO.city){
   URBE.observe(tilt,zoom);
   if(Math.abs(tilt)>.115||Math.abs(zoom)>.085){
    clearGesture();
    show('Vuelve al centro para parar');
    return;
   }
  }
  // Un paso por inclinación. Las manos pueden seguir sujetando o cargando.
  if(Math.abs(tilt)>.18&&!arenaMenu.over){
   const side=Math.sign(tilt);
   if(lean!==side){clearGesture();lean=side;leanSince=ts}
   show(side<0?'Esquiva a la izquierda':'Esquiva a la derecha');
   if(++samples>=3&&ts-leanSince>=210){
    shift(side);
    clearGesture();armed=false;
    show('Vuelve al frente');
   }
   return;
  }
  if(lean)clearGesture();
  // Levantar o bajar un poco la barbilla también sirve si las gafas o la
  // distancia dificultan la lectura de los ojos. La zona de reposo es amplia.
  const intent=gaze>.22||pitch>.205||(gaze>.13&&pitch>.09);
  if(!intent||arenaMenu.over){
   clearGesture();
   show(guide());
   return;
  }
  if(lookingSince===null)lookingSince=ts;
  samples++;
  const progress=Math.min(1,(ts-lookingSince)/480);
  show(up?'Mantén hacia abajo':'Mantén hacia arriba');
  status.style.setProperty('--progress',100*progress+'%');
  if(samples>=4&&progress===1)setFlight(!up);
 }

 function read(video,ts){
  if(!ready||state!=='play'||tracker.busy||video.readyState<2||
    video.currentTime===lastVideo||ts-requested<(tracker.threaded?95:150))return;
  lastVideo=video.currentTime;
  requested=ts;
  const current=epoch;
  tracker.read(video,ts,r=>{
   if(current!==epoch||state!=='play'||document.hidden)return;
   if(!r||r.error){unavailable();return}
   observe(performance.now()-ts<360?r.look:null,ts);
  });
 }

 function place(){
  cam.position.y=EYE+height;
  // El eje de la calle queda a la vista al ganar altura.
  cam.rotation.x=-Math.atan(.025+height/9.2);
  cam.updateMatrixWorld();
  const alt=$('altitude');
  const text=height>.01?'+'+height.toFixed(1).replace('.',',')+' m':'';
  if(alt.textContent!==text)alt.textContent=text;
 }

 function step(dt){
  if(!enabled())return;
  const dx=lane*spacing-cam.position.x;
  if(dx&&!PULSO.city){
   cam.position.x+=Math.abs(dx)<.003?dx:dx*(1-Math.exp(-dt*9));
   cam.updateMatrixWorld();
  }
  const target=up?TOP:0;
  if(height===target&&speed===0)return;
  // Resorte con amortiguación crítica. Si inviertes la dirección en vuelo,
  // se conserva la velocidad y no hay un salto de posición.
  const k=up?4.55:3.9,err=height-target,v=speed+k*err,c=Math.exp(-k*dt);
  height=target+(err+v*dt)*c;
  speed=(speed-k*v*dt)*c;
  if(Math.abs(height-target)<.006&&Math.abs(speed)<.04){
   height=target;
   speed=0;
   if(!up){
    flatRing(camRayPoint(innerWidth/2,innerHeight/2,1.3).setY(.05),'#ffce95',4,.47);
    tone(89,.25,'sine',.046,0,46);
   }
  }
  place();
 }

 function reset(){
  close();
  height=speed=0;
  lane=cam.position.x=0;
  $('laneLeft').disabled=$('laneRight').disabled=false;
  up=false;
  label.textContent='Levitar';
  button.classList.remove('aloft');
  place();
 }

 button.onclick=()=>setFlight(!up);
 $('centerGaze').onclick=()=>{
  interrupt();
  base=null;
  show('Mira al frente un segundo');
  resumeGame();
 };
 return {start,close,interrupt,read,step,reset,shift,
  get active(){return !!tracker}, get height(){return height}};
})();
