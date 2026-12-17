// La estela se calcula en el espacio de la escena para conservar la
// perspectiva, las ocultaciones y el reflejo en el asfalto. Una sola malla.
const MOVIMIENTO=(()=>{
 const T=THREE,n=36,ribbons=5;
 const geometry=new T.BufferGeometry(),indices=[];
 const xyz=new T.BufferAttribute(new Float32Array((n+1)*6*ribbons),3);
 const uv=new T.BufferAttribute(new Float32Array(xyz.count*3),3);
 xyz.setUsage(T.DynamicDrawUsage);
 for(let band=0;band<ribbons;band++)for(let i=0;i<=n;i++){
  const k=2*((n+1)*band+i);
  uv.setXYZ(k,i/n,-1,band);uv.setXYZ(k+1,i/n,1,band);
  if(i<n)indices.push(k,k+1,k+2,k+2,k+1,k+3);
 }
 geometry.setAttribute('position',xyz);geometry.setAttribute('flow',uv);geometry.setIndex(indices);
 const uniforms={power:{value:0},speed:{value:0},shade:{value:new T.Color()},clock:{value:0}};
 const trail=new T.Mesh(geometry,new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`
   varying vec3 v;
   attribute vec3 flow;
   void main(){
    v=flow;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 v;
   uniform float power,speed,clock;
   uniform vec3 shade;
   void main(){
    float u=v.x,d=abs(v.y),wake=step(1.5,v.z);
    float intensity=pow(max(0.,1.-u),1.3)*smoothstep(.0,.05,u);
    float knot=1.-smoothstep(.0,.08,abs(u-.095));
    float flare=exp(-d*3.)*.73+exp(-d*18.)+knot*.56*(1.-d);
    float ripples=.79+.21*cos(19.*u+clock*5.+v.z);
    vec3 rgb=shade*flare+vec3(.9,.99,1.)*(1.-smoothstep(.0,.125,d));
    gl_FragColor=vec4(rgb,power*intensity*ripples*mix(1.,speed,wake));
   }`
 }));
 trail.name='Estela de telequinesis';trail.frustumCulled=trail.visible=false;
 S.add(trail);
 const path=Array.from({length:n+1},()=>new V());
 const view=new T.Quaternion(),side=new V(),up=new V(),depth=new V(),at=new V(),width=new V(),v=new V();
 const wrist=new V();
 let target=null,t=0,fade=0,recoil=0,pulse=0,active=false;
 function clear(){
  trail.visible=active=false;target=null;fade=recoil=pulse=0;wrist.set(0,0,0);
 }
 function update(dt){
  const selected=held?._av&&held.alive?held:null;
  if(active&&!selected){
   recoil=target.fly?.36:.24;
   active=false;
  }
  if(selected&&(!active||selected!==target)){
   target=selected;active=true;fade=0;
   for(const p of path)p.copy(target.p);
  }
  if(!active&&stopOn)dt=0;
  recoil=Math.max(0,recoil-dt);
  pulse=Math.sin(Math.PI*Math.min(1,recoil/(target?.fly?.36:.24)));
  fade=active?Math.min(1,fade+dt*7):Math.max(0,fade-dt*2.85);
  if(!target?.alive||(!fade&&!active)){
   clear();return;
  }
  t+=dt;trail.visible=true;
  view.copy(cam.quaternion).invert();
  v.copy(target.v).applyQuaternion(view).multiplyScalar(.08).clampLength(0,1);
  if(!active)v.set(0,0,0);
  wrist.lerp(v,1-Math.exp(-dt*13));
  side.set(1,0,0).applyQuaternion(cam.quaternion);
  up.set(0,1,0).applyQuaternion(cam.quaternion);
  depth.crossVectors(side,up);
  const size=Math.min(1.7,Math.max(.24,target.r)),h=Math.min(target.hh||size,size);
  const speed=Math.min(1,target.v.length()*.135);
  uniforms.power.value=fade;uniforms.speed.value=speed;
  uniforms.clock.value=t;
  if(target.pieza)uniforms.shade.value.setRGB(.14,.96,.91);
  else uniforms.shade.value.setRGB(1,.47,.085);
  // La posición de cada muestra se interpola por tiempo transcurrido.
  // Una caída de FPS no alarga el trazo ni añade energía al objeto.
  const shift=Math.min(n,dt*n/.26);
  for(let j=n;j>0;j--){
   const src=j-shift;
   if(src<=0)path[j].lerpVectors(target.p,path[0],j/shift);
   else{
    const lo=Math.floor(src);
    if(lo<j)path[j].lerpVectors(path[lo],path[lo+1],src-lo);
   }
  }
  path[0].copy(target.p);
  for(let b=0;b<ribbons;b++)for(let j=0;j<=n;j++){
   const u=j/n,k=((n+1)*b+j)*2;
   if(b<2){
    const a=t*(b===0?3.4:-2.7)+b*3.14-u*4.8;
    const ca=Math.cos(a),sa=Math.sin(a),tilt=b?.41:-.32;
    at.copy(target.p).addScaledVector(side,ca*size*1.19)
     .addScaledVector(up,sa*size*.27+tilt*h*ca);
    at.addScaledVector(depth,sa*size);
    width.copy(up).addScaledVector(side,.63*ca).multiplyScalar((.027+size*.055)*fade);
   }else{
    const phase=(b-3)*1.98+t*2.45-u*.97;
    const r=(.24+size*.31)*(1-u*.64);
    at.copy(path[j]).addScaledVector(up,Math.sin(phase)*r).addScaledVector(side,Math.cos(phase)*r);
    width.copy(up).addScaledVector(side,b===3?.86:-.79).multiplyScalar((size*.084+.036)*fade);
   }
   xyz.setXYZ(k,at.x-width.x,at.y-width.y,at.z-width.z);
   xyz.setXYZ(k+1,at.x+width.x,at.y+width.y,at.z+width.z);
  }
  geometry.setDrawRange(0,n*6*(speed>.035?(liteChk.checked?3:ribbons):2));
  xyz.needsUpdate=true;
 }
 return {wrist,update,clear,get recoil(){return pulse}};
})();
