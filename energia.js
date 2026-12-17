// Una malla por estallido. La parábola se calcula desde el origen, incluso
// tras una pausa o un cambio de FPS. RandomDirection de Effekseer, MIT.
const CHISPAS=(()=>{
 const T=THREE,geometry=new T.SphereGeometry(.05,6,4),free=[];
 const transform=new T.Matrix4(),direction=new V(),up=new V(0,1,0);
 const q=new T.Quaternion(),size=new V(),position=new V();
 function create(count){
  const capacity=Math.max(40,count);
  const m=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false
  }),capacity);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.name='Chispas';m.frustumCulled=false;
  return {m,t:0,life:.6,type:'p',speeds:Array.from({length:capacity},()=>new V())};
 }
 function emit(p,c,n,speed){
  const f=n<=40&&free.length?free.pop():create(n);
  const {m,speeds}=f;
  f.t=0;m.count=n;m.position.copy(p);
  m.material.color.copy(col(c));
  for(let i=0;i<n;i++){
   const cos=1-2*Math.random(),sin=Math.sqrt(1-cos*cos),phi=2*Math.PI*Math.random();
   speeds[i].set(sin*Math.cos(phi),cos+.36,sin*Math.sin(phi))
    .multiplyScalar(speed*(.29+.39*Math.random()));
  }
  update(f);S.add(m);fx.push(f);
 }
 function update({m,speeds,t,life}){
  const fade=1-t/life;
  m.material.opacity=fade;
  for(let i=0;i<m.count;i++){
   const v=speeds[i];
   position.copy(v).multiplyScalar(t);
   position.y-=4.5*t*t;
   direction.copy(v);direction.y-=9*t;
   const length=direction.length();
   q.setFromUnitVectors(up,direction.normalize());
   size.set(.48*fade,.54+length*.28,.48*fade);
   m.setMatrixAt(i,transform.compose(position,q,size));
  }
  m.instanceMatrix.needsUpdate=true;
 }
 function recycle(f){
  if(free.length<12&&f.speeds.length===40)free.push(f);
  else{f.m.dispose();f.m.material.dispose()}
 }
 return {emit,update,recycle};
})();

// Los filamentos entre las palmas y los dos flujos de un choque comparten
// una geometría. El color ámbar señala la energía que llega desde Nyra.
const ENERGIA=(()=>{
 const T=THREE;
 const source=new T.Vector4(0,0,0,0),shock=new T.Vector4(0,0,0,-1);
 const tint=new T.Color(.11,.63,1);
 const uniforms={pulse:{value:source},pulseTint:{value:tint},frontWave:{value:shock},wear:{value:desgaste}};
 const impact=new V(),pushed=new Set(),range=9,life=.65;
 let flash=0,power=0;
 const streams=6,segments=32;
 const geo=new T.BufferGeometry();
 const vertices=(segments+1)*2*streams;
 const positions=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage);
 const coords=new T.BufferAttribute(new Float32Array(vertices*3),3),indices=[];
 for(let i=0;i<streams;i++)for(let j=0;j<=segments;j++){
  const n=(i*(segments+1)+j)*2;
  coords.setXYZ(n,j/segments,-1,i);
  coords.setXYZ(n+1,j/segments,1,i);
  if(j<segments)indices.push(n,n+1,n+2,n+1,n+3,n+2);
 }
 geo.setAttribute('position',positions);geo.setAttribute('path',coords);geo.setIndex(indices);
 const bands=new T.Mesh(geo,new T.ShaderMaterial({
  uniforms:{clock:{value:0},strength:{value:0},duel:{value:0}},
  side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
   attribute vec3 path;
   varying vec3 trail;
   void main(){
    trail=path;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 trail;
   uniform float clock,strength,duel;
   void main(){
    float u=trail.x,v=abs(trail.y),line=trail.z;
    float pulse=.56+.44*cos(24.*u-15.*clock+line*2.);
    float edge=1.-smoothstep(.0,1.,v);
    float core=1.-smoothstep(.02,.18,v);
    float tint=step(2.5,line)*duel;
    vec3 rgb=mix(vec3(.06,.64,1.),vec3(1.,.36,.035),tint);
    vec3 c=rgb*edge*edge*(.48+pulse)+vec3(.9,.97,1.)*core*(.56+.32*pulse);
    gl_FragColor=vec4(c,strength*smoothstep(0.,.15,u)*(1.-smoothstep(.90,1.,u)));
   }`
 }));
 bands.name='Corrientes de energía';
 bands.visible=bands.frustumCulled=false;
 S.add(bands);

 // Adaptación de CurlNoise::Get de Effekseer (MIT). Usamos un potencial
 // periódico en lugar de tres tablas Perlin. Las derivadas centrales
 // producen remolinos continuos, también al congelar el reloj de la onda.
 const a=new V(),b=new V(),dx=new V(),dy=new V(),dz=new V(),vortex=new V();
 function field(out,x,y,z){
  return out.set(Math.sin(2*y+Math.cos(z)),Math.sin(z-x),Math.cos(2*x+Math.sin(y)));
 }
 function curl(x,y,z){
  const e=1/1024;
  dx.subVectors(field(a,x+e,y,z),field(b,x-e,y,z));
  dy.subVectors(field(a,x,y+e,z),field(b,x,y-e,z));
  dz.subVectors(field(a,x,y,z+e),field(b,x,y,z-e));
  return vortex.set(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x).multiplyScalar(.5/e);
 }
 const start=new V(),point=new V(),axis=new V(),normal=new V(),right=new V(),top=new V();
 function connect(ball,enemy,time,amount){
  bands.visible=true;
  const clash=!!enemy;
  const u=bands.material.uniforms;
  u.clock.value=time;u.strength.value=clash?.71:.24+.65*amount;u.duel.value=+clash;
  const count=liteChk.checked||R.getPixelRatio()<.98?2:streams;
  const first=(streams-count)/2;
  geo.setDrawRange(first*segments*6,count*segments*6);
  for(let i=0;i<count;i++){
   const away=i>=count/2,side=away?1:-1;
   const k=i%(count/2);
   if(clash&&away)start.copy(enemy);
   else{
    // Un punto fijo en cada palma virtual, incluso en pantallas verticales.
    const width=Math.min(1,innerWidth/innerHeight);
    start.set((clash?(k-1)*.12:side*.37)*width,clash?-.44:-.29,-.93)
     .applyQuaternion(cam.quaternion).add(cam.position);
   }
   axis.subVectors(ball,start).normalize();
   right.crossVectors(axis,cam.up);
   if(right.lengthSq()<.001)right.set(1,0,0);
   right.normalize();top.crossVectors(right,axis);
   const span=clash?Math.min(1,ball.distanceTo(start)*.3):.17;
   const angle=side*time*5+k*2.094;
   for(let j=0;j<=segments;j++){
    const t=j/segments,envelope=Math.sin(Math.PI*t),f=angle+t*7;
    const flow=curl(7*t+time*2,angle-t*2,1.5*time+i);
    point.lerpVectors(start,ball,t);
    const width=span*envelope;
    point.addScaledVector(right,width*(.17*Math.sin(f)+.052*flow.x));
    point.addScaledVector(top,width*(.17*Math.cos(f)+.052*flow.y));
    point.addScaledVector(axis,width*.026*flow.z);
    normal.subVectors(cam.position,point).cross(axis);
    if(normal.lengthSq()<.0001)normal.copy(right);
    normal.normalize().multiplyScalar((k?.088:.17)*span*(.48+.52*t));
    const n=((first+i)*(segments+1)+j)*2;
    positions.setXYZ(n,point.x-normal.x,point.y-normal.y,point.z-normal.z);
    positions.setXYZ(n+1,point.x+normal.x,point.y+normal.y,point.z+normal.z);
   }
  }
  positions.needsUpdate=true;
 }

 function detonate(p,strength){
  impact.copy(p);power=strength;flash=1;pushed.clear();
  shock.set(p.x,p.y,p.z,0);
 }
 const spray=new V();
 function step(dt,splashes){
  if(!flash||!dt)return;
  const previous=shock.w;
  flash=Math.max(0,flash-dt/life);
  shock.w=flash?range*(1-flash):-1;
  // Levantar las gotas cuando el frente cruza el asfalto, no al chocar en el aire.
  const distance=Math.hypot(impact.y,2.1);
  if(previous<distance&&shock.w>=distance){
   for(let i=0;i<4;i++){
    const a=Math.PI*(i*.5+.25);
    spray.set(impact.x+2.1*Math.cos(a),0,impact.z+2.1*Math.sin(a));
    if(!PULSO.city||!MANZANAS.inside(spray.x,spray.z,2))splashes.hit(spray,42,.85*power);
   }
  }
  if(!flash)pushed.clear();
 }
 // El frente se expande una sola vez por choque. Mantener la trayectoria
 // de los objetos dirigidos con la mano y de los taxis de rescate.
 const velocity=new V();
 function affect(o){
  if(!flash||o.held||o.locked||o.fly||o.avTree||o.avPanel||o._av.suspended||pushed.has(o))return;
  const dist=velocity.subVectors(o.p,impact).length();
  if(dist>shock.w+Math.min(o.r,1)||dist>=range||PULSO.city&&!MANZANAS.clearLine(impact,o.p))return;
  pushed.add(o);
  const speed=(1-dist/range)*power*17*Math.min(1,4/Math.sqrt(Math.max(1,o.mass)));
  velocity.y=Math.max(.7,Math.hypot(velocity.x,velocity.z)*.48);
  velocity.setLength(speed).add(o.rb.linvel()).clampLength(0,32);
  o.rb.setLinvel(velocity,true);
 }
 function light(dt){
  const hot=flash*flash;
  const ball=ONDA.point,charging=ONDA.amount;
  const extra=ELEMENTOS.light;
  const p=hot?impact:ball||(extra.amount>0?extra.p:null);
  const intensity=hot?hot*2.35:charging?.3+.7*charging:ball?1:extra.amount;
  if(p){
   source.set(p.x,p.y,p.z,intensity);
   if(hot)tint.setRGB(1,.47,.14);
   else if(ball)tint.setRGB(.11,.63,1);
   else if(extra.heat)tint.setRGB(1,.28,.045);
   else tint.setRGB(.45,.36,1);
  }
  else source.w=0;
  const obj=p||(held?.alive?held.p:levs[0]?.p);
  tkLight.color.setHex(hot?0xffb653:ball?0x65caff:p?(extra.heat?0xff701d:0x997aff):0xffcf91);
  if(obj)tkLight.position.copy(obj);
  tkLight.distance=p?12:7;
  const goal=p?intensity*4.3:obj?2.2:0;
  tkLight.intensity+=(goal-tkLight.intensity)*(p?1:1-Math.exp(-dt*14));
  if(!charging&&!ONDA.clashing)bands.visible=false;
 }
 function clear(){
  flash=power=source.w=0;shock.w=-1;
  pushed.clear();bands.visible=false;
 }
 return {uniforms,connect,detonate,affect,step,light,clear};
})();
