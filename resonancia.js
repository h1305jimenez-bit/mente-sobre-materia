// Audio procedural. Cada sonido sigue la posición tridimensional de su fuente.
// El oyente de Web Audio mira a -Z desde el origen, igual que la cámara en reposo.
const RESONANCIA=(()=>{
 const voices=new Set(), relative=new V();
 let hiss=null;

 function place(voice,now){
  relative.copy(voice.point).applyMatrix4(cam.matrixWorldInverse);
  const {x,y,z}=relative, node=voice.node;
  if(node.positionX){
   node.positionX.setTargetAtTime(x,now,.03);
   node.positionY.setTargetAtTime(y,now,.03);
   node.positionZ.setTargetAtTime(z,now,.03);
  }else node.setPosition(x,y,z);
 }

 function refresh(){
  if(!AC)return;
  const now=AC.currentTime;
  for(const voice of voices){
   if(state!=='play'||document.hidden||now>voice.end){
    voice.node.disconnect();
    voices.delete(voice);
    continue;
   }
   if(voice.follow)place(voice,now);
  }
 }

 function source(point,duration,follow=true){
  if(!AC||document.hidden||state!=='play')return null;
  refresh();
  if(voices.size>=14)return null;
  const node=AC.createPanner(),now=AC.currentTime;
  node.panningModel='equalpower';
  node.distanceModel='inverse';
  node.refDistance=5;
  node.rolloffFactor=.46;
  node.maxDistance=70;
  node.connect(AC.destination);
  const voice={node,point:follow?point:new V().copy(point),follow,end:now+duration};
  voices.add(voice);
  place(voice,now);

  function envelope(input,level,start,d,attack){
   const g=AC.createGain();
   g.gain.setValueAtTime(0,start);
   g.gain.linearRampToValueAtTime(level,start+attack);
   g.gain.exponentialRampToValueAtTime(.0001,start+d);
   input.connect(g).connect(node);
  }
  function pitch(from,to,level,delay,d,attack=.006){
   const osc=AC.createOscillator(),t=now+delay;
   osc.frequency.setValueAtTime(from,t);
   osc.frequency.exponentialRampToValueAtTime(to,t+d);
   envelope(osc,level,t,d,attack);
   osc.start(t);osc.stop(t+d);
  }
  function air(from,to,level,delay,d,attack){
   if(!hiss){
    hiss=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);
    const samples=hiss.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
   }
   const n=AC.createBufferSource(),filter=AC.createBiquadFilter(),t=now+delay;
   n.buffer=hiss;
   filter.type='bandpass';filter.Q.value=1.2;
   filter.frequency.setValueAtTime(from,t);
   filter.frequency.exponentialRampToValueAtTime(to,t+d);
   n.connect(filter);envelope(filter,level,t,d,attack);
   n.start(t,Math.random()*(2-d));n.stop(t+d);
  }
  return {pitch,air};
 }

 function lift(o){
  const v=source(o.p,o.mass>=60?1.86:1.1);
  if(!v)return;
  if(o.mass>=60){
   v.air(310,85,.25,0,1.66,.48);
   [65,130.5,196].forEach((f,i)=>v.pitch(f,f*1.63,.085/(1+i),0,1.8,.51));
   v.pitch(104,43,.084,.06,.59,.04);
   for(let i=0;i<6;i++)v.air(540+i*88,230,.093,.175+i*.063,.19,.008);
   v.air(350,1960,.13,.28,1.22,.31);
   v.pitch(254,348,.024,.44,1.36,.172);
  }else{
   v.air(900,4700,.14,.01,.42,.024);
   if(o.kind==='avLata'||o.kind==='avBotella'){
    const ratio=o.kind==='avLata'?1:1.37;
    [825,1331,2205,3657].forEach((f,i)=>v.pitch(f*ratio,f*.996*ratio,.032/(i+1),.026,.38+.05*i,.002));
   }
   v.pitch(440,1090,.032,.015,.77,.143);
   v.pitch(663,1590,.013,.032,.89,.163);
   v.air(1950,650,.052,.18,.72,.09);
  }
 }

 function fly(point,enemy=false){
  const v=source(point,1.18);
  if(!v)return;
  v.air(enemy?500:1650,enemy?2300:160,.17,0,.81,.1);
  v.pitch(enemy?790:315,enemy?180:95,.06,0,1,.04);
 }

 function hit(point,mass,strength,glass=false){
  const v=source(point,.55,false);
  if(!v)return;
  v.pitch(Math.max(42,260-Math.log2(Math.max(1,mass))*24),34,.024+strength*.068,0,.15+strength*.22);
  v.air(glass?4300:910,glass?1850:110,.1+strength*.35,0,.12+strength*.28,.006);
 }

 function thunder(point){
  const v=source(point,3.8,false);
  if(!v)return;
  v.air(340,57,.4,.06,2,.23);
  v.air(190,42,.3,1.13,1.87,.6);
  v.pitch(62,31,.18,.26,2.94,.23);
  v.pitch(96,44,.08,.48,2.18,.4);
 }
 // Partitura original en re menor. Programar por el reloj de audio evita
 // alterar el pulso al cambiar la frecuencia de dibujo de la escena.
 const enabled=$('music');
 try{enabled.checked=localStorage.getItem('avenida.musica')!=='0'}catch{}
 enabled.onchange=()=>{
  try{localStorage.setItem('avenida.musica',enabled.checked?'1':'0')}catch{}
  music();
 };
 let mix=null,filter=null,beat=0,due=0,audible=false,pausedTime=false;
 function note(midi,at,volume,attack,length,type='sine'){
  const osc=AC.createOscillator(),gain=AC.createGain();
  osc.type=type;
  osc.frequency.value=440*2**((midi-69)/12);
  gain.gain.setValueAtTime(0,at);
  gain.gain.linearRampToValueAtTime(volume,at+attack);
  gain.gain.exponentialRampToValueAtTime(.0001,at+length);
  osc.connect(gain).connect(filter);
  osc.start(at);osc.stop(at+length);
 }
 function music(){
  if(!AC)return;
  const active=enabled.checked&&!document.hidden&&state==='play'&&MODE==='avenida';
  const now=AC.currentTime;
  if(!mix){
   if(!active)return;
   mix=AC.createGain();mix.gain.value=0;
   filter=AC.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1100;
   filter.connect(mix).connect(AC.destination);
  }
  if(audible!==active){
   audible=active;
   mix.gain.setTargetAtTime(active?.78:0,now,active?.31:.025);
   if(active){beat=0;due=now+.04}
  }
  if(!audible)return;
  if(pausedTime!==!!stopOn){
   pausedTime=!!stopOn;
   filter.frequency.setTargetAtTime(stopOn?120:1100,now,.085);
   if(!stopOn)due=now+.035;
  }
  if(pausedTime)return;
  const intensity=PULSO.storm?TORMENTA.intensity:PULSO.duel?.55:.12;
  const step=30/(64+32*intensity);
  if(due<now)due=now+.01;
  while(due<now+.12){
   const root=[38,34,41,36][Math.floor(beat/8)%4];
   const i=beat%8;
   if(!i){
    note(root,due,.046,.25,step*10);
    note(root+19,due,.015,.5,step*11,'triangle');
    note(root+24,due,.018,.37,step*9);
   }
   if(i%4===0||intensity>.6&&i%2===0)note(root-12,due,.036,.02,.34,'triangle');
   if(i===3||i===6||held&&i%2===0){
    const motif=[69,65,62,64,69,72,67,64];
    note(motif[Math.floor(beat/4)%8],due,held?.024:.014,.038,.95);
   }
   beat=(beat+1)%32;
   due+=step;
  }
 }
 const harmonics=[1,1.51,2.005];
 let hum=null;
 function channel(power){
  if(!AC)return;
  const now=AC.currentTime;
  if(!power){
   if(hum){
    hum.gain.gain.setTargetAtTime(0,now,.025);
    for(const osc of hum.voices)osc.stop(now+.16);
    hum=null;
   }
   return;
  }
  if(!hum){
   const gain=AC.createGain();
   gain.gain.value=0;
   gain.connect(AC.destination);
   const voices=harmonics.map(()=>{
    const osc=AC.createOscillator();
    osc.connect(gain);osc.start();
    return osc;
   });
   hum={voices,gain,level:-1};
  }
  if(hum.level===power)return;
  hum.level=power;
  hum.gain.gain.setTargetAtTime(.008+.026*power,now,.07);
  hum.voices.forEach((osc,i)=>osc.frequency.setTargetAtTime((92+130*power)*harmonics[i],now,.09));
 }
 function wave(point,power){
  const v=source(point,1.45,false);
  if(!v)return;
  v.pitch(240,42,.096,.01,.83);
  v.pitch(123,33,.11*power,.04,1.35);
  v.air(2600,210,.3,.005,.91,.06);
 }
 return {lift,fly,hit,thunder,refresh,music,channel,wave};
})();
