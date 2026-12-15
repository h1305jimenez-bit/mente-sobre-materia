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

 return {lift,fly,hit,refresh};
})();
