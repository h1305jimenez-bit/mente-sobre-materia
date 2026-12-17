// Las piezas rectangulares comparten geometría y material de dibujo. El
// selector, el resorte de la mano y Rapier conservan cada cuerpo por separado.
function agruparPiezas(objects){
 const T=THREE,groups=new Map(),cube=new T.BoxGeometry(),tmp=new T.Matrix4();
 const bodies=objects.filter(o=>o.avPanel||o._av?.vehicle);
 for(const o of bodies)for(const part of o.m.children){
  if(!part.isMesh||part.geometry.type!=='BoxGeometry'||part.material.transparent||part.children.length||!part.visible)continue;
  const {width,height,depth}=part.geometry.parameters;
  part.updateMatrix();
  const local=part.matrix.clone().scale(new V(width,height,depth));
  if(!groups.has(part.material))groups.set(part.material,[]);
  groups.get(part.material).push({o,part,local});
 }
 const sets=[];
 for(const [material,parts] of groups){
  if(parts.length<3)continue;
  const mesh=new T.InstancedMesh(cube,material,parts.length);
  mesh.name='Piezas de la avenida';
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  for(const item of parts)item.part.visible=false;
  S.add(mesh);
  sets.push({mesh,parts});
 }
 const props=objects.filter(o=>o.util||o.pieza||['avBotella','avLata','avBolsa','avCono','banca'].includes(o.kind));
 const shadows=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),
  new T.MeshBasicMaterial({color:0x020711,map:glowTex,transparent:true,depthWrite:false}),props.length);
 shadows.frustumCulled=false;
 shadows.name='Contacto con el suelo';
 shadows.renderOrder=1;
 S.add(shadows);
 const prior=new Map();
 function sync(){
  let count=0;
  for(const o of props){
   if(!o.alive||!o.m.visible)continue;
   const y=Math.abs(o.p.x)>8.1?.182:.027;
   const proximity=1-Math.min(1,Math.max(0,o.p.y-o.hh-y)/1.8);
   if(!proximity)continue;
   const w=Math.max(o.hx,o.hh*.52),d=Math.max(o.hz,o.hh*.52);
   shadows.setMatrixAt(count++,tmp.makeScale(w*6*proximity,1,d*5*proximity).setPosition(o.p.x,y,o.p.z));
  }
  shadows.count=count;
  shadows.instanceMatrix.needsUpdate=true;
  let dirty=false;
  for(const o of bodies){
   o.m.updateMatrix();
   const seen=prior.get(o),visible=!!(o.alive&&o.m.visible);
   if(!seen){
    prior.set(o,{matrix:o.m.matrix.clone(),visible});
    dirty=true;
   }else if(seen.visible!==visible||!seen.matrix.equals(o.m.matrix)){
    dirty=true;
    seen.visible=visible;
    seen.matrix.copy(o.m.matrix);
   }
  }
  if(!dirty)return;
  for(const {mesh,parts} of sets){
   let n=0;
   for(const {o,local} of parts)if(o.alive&&o.m.visible)
    mesh.setMatrixAt(n++,tmp.multiplyMatrices(o.m.matrix,local));
   mesh.count=n;
   mesh.instanceMatrix.needsUpdate=true;
  }
 }
 sync();
 return {sync,dispose(){
  S.remove(shadows);
  shadows.dispose();
  shadows.material.dispose();
  shadows.geometry.dispose();
  for(const {mesh,parts} of sets){
   for(const item of parts)item.part.visible=true;
   S.remove(mesh);
   mesh.dispose();
  }
  cube.dispose();
 }};
}

// Ocho impactos simultáneos. Cada frente de onda y su corona de gotas
// comparten un reloj de simulación, incluida la pausa telequinética.
function crearSalpicaduras(){
 const T=THREE,slots=8,drops=32,life=.83;
 const events=Array.from({length:slots},()=>({t:life}));
 const positions=new T.BufferAttribute(new Float32Array(slots*drops*3),3);
 positions.setUsage(T.DynamicDrawUsage);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',positions);
 const spray=new T.Points(geo,new T.PointsMaterial({
  size:.061,color:0xd1f4ff,map:glowTex,transparent:true,opacity:.72,
  blending:T.AdditiveBlending,depthWrite:false
 }));
 const plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
 const ages=new T.InstancedBufferAttribute(new Float32Array(slots),1);
 plane.setAttribute('age',ages);
 const rings=new T.InstancedMesh(plane,new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
   attribute float age;
   varying vec2 at;
   varying float fade;
   void main(){
    at=uv*2.-1.;fade=1.-age;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 at;
   varying float fade;
   void main(){
    float r=length(at)+.012*sin(at.x*44.)*sin(at.y*55.);
    float band=1.-smoothstep(.004,.045,abs(r-.93));
    band+=.42*(1.-smoothstep(.01,.095,abs(r-.72)));
    gl_FragColor=vec4(.62,.85,1.,band*fade*fade*.68);
   }`
 }),slots);
 rings.name='Ondas de impacto';
 spray.name='Agua desplazada';
 for(const mesh of [rings,spray]){
  mesh.frustumCulled=mesh.visible=false;
  S.add(mesh);
 }
 const matrix=new T.Matrix4();
 let cursor=0;
 function hit(p,mass,force){
  const e=events[cursor++%slots];
  e.x=p.x;e.z=p.z;e.t=0;
  e.size=(.35+.65*force)*Math.min(2.6,.52+Math.sqrt(mass)*.14);
  e.speed=1.45+2.35*force;
 }
 function update(dt){
  let n=0,k=0;
  for(const e of events){
   if(e.t>=life)continue;
   const t=e.t+=dt;
   const radius=e.size*(.18+Math.sqrt(t/life));
   rings.setMatrixAt(n,matrix.makeScale(2*radius,1,2*radius).setPosition(e.x,.033,e.z));
   ages.setX(n++,Math.min(1,t/life));
   for(let j=0;j<drops;j++){
    const a=j*2.4;
    const y=.04+(e.speed*(.78+.22*Math.sin(5*a))-4.905*t)*t;
    if(y<.03)continue;
    const d=e.size*(.12+t*(1.17+.56*Math.sin(3*a)));
    positions.setXYZ(k++,e.x+Math.sin(a)*d,y,e.z+Math.cos(a)*d);
   }
  }
  rings.visible=!!n;
  spray.visible=!!k;
  if(n){
   rings.count=n;
   ages.needsUpdate=rings.instanceMatrix.needsUpdate=true;
   geo.setDrawRange(0,k);
   positions.needsUpdate=true;
  }
 }
 return {hit,update,clear(){
  for(const e of events)e.t=life;
  rings.visible=spray.visible=false;
 }};
}
