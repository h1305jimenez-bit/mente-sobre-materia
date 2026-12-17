// Onda de energía de Duelo y Libre. El teclado y el botón táctil usan
// el mismo ciclo de carga, vuelo, impacto y recuperación que las palmas.
const ONDA=(()=>{
 const T=THREE, MIN=.57, FULL=1.28, COST=32;
 const group=new T.Group(),ball=new T.Group();
 group.name='Onda de energía';
 ball.name='Energía entre las palmas';
 const blue='#69deff',gold='#ffbc68';
 const touched=new Set(),velocity=new V(),origin=new V(),direction=new V(),front=new V();
 const course=new V(),reach=new V();
 let tracking=false;
 let elapsed=0,gather=0,cooldown=0,travel=0,power=0,impact=false;
 let sample=null,nearFrames=0,spreadFrames=0,rearm=false,casting=false,armedKey=false;
 let afterGrip=false,clashing=false;

 // Superficie luminosa en volumen, filamentos de plasma y dos corrientes
 // de chispas. Todas las geometrías se reutilizan en cada lanzamiento.
 const plasma=new T.ShaderMaterial({
  uniforms:{clock:{value:0},strength:{value:0},caught:{value:0}},
  vertexShader:`
   varying vec3 normalV,local;
   void main(){
    local=position;
    normalV=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 normalV,local;
   uniform float clock,strength,caught;
   void main(){
    vec3 p=normalize(local);
    float t=clock*2.3;
    float rim=pow(1.-abs(normalize(normalV).z),1.8);
    float f=sin(8.*p.y+sin(p.z*8.+t)*1.1+sin(p.x*7.-t)*1.6+t);
    float g=sin(6.*p.x+1.5*f+sin(7.*p.z+t*.6)-t);
    vec3 hue=mix(vec3(.09,.39,.94),vec3(.26,.92,1.),.5+.5*g);
    hue=mix(hue,mix(vec3(1.,.28,.045),vec3(1.,.82,.32),.5+.5*g),caught);
    float vein=pow(1.-abs(f*g),5.);
    vec3 c=mix(hue,vec3(1.,.99,.85),vein*.8+.2*strength);
    gl_FragColor=vec4(mix(c,vec3(.94,1.,1.),rim),1.);
   }`
 });
 const core=new T.Mesh(new T.SphereGeometry(1,32,22),plasma);
 const halo=glowSprite(blue,7,.94);
 const sparks=new T.BufferAttribute(new Float32Array(156*3),3);
 const particles=new T.BufferGeometry();
 particles.setAttribute('position',sparks);
 const swarm=new T.Points(particles,new T.PointsMaterial({
  color:0xffbe69,map:glowTex,opacity:.9,transparent:true,depthWrite:false,blending:T.AdditiveBlending
 }));
 swarm.frustumCulled=false;
 ball.add(core,halo,swarm);
 const loops=[];
 for(let i=0;i<4;i++){
  const line=new T.BufferGeometry();
  line.setAttribute('position',new T.BufferAttribute(new Float32Array(72*3),3));
  const arc=new T.Line(line,new T.LineBasicMaterial({color:i%2?0xffd397:0x8eefff,
   transparent:true,opacity:.9,depthWrite:false,blending:T.AdditiveBlending}));
  arc.frustumCulled=false;
  loops.push(arc);
  ball.add(arc);
 }
 const wake=new T.Mesh(new T.TorusGeometry(1,.014,6,72),new T.MeshBasicMaterial({
  color:0xc6efff,transparent:true,depthWrite:false,blending:T.AdditiveBlending
 }));
 group.add(ball,wake);
 group.visible=false;
 S.add(group);

 function cancel(){
  if(gather)RESONANCIA.channel(0);
  gather=nearFrames=spreadFrames=0;
  sample=null;
  armedKey=false;
  if(!casting)group.visible=false;
 }
 function reset(){
  ENERGIA.clear();
  casting=rearm=impact=afterGrip=clashing=false;
  plasma.uniforms.caught.value=0;
  cooldown=power=travel=elapsed=0;
  touched.clear();
  cancel();
 }
 function launch(){
  power=Math.min(1,gather/FULL);
  casting=true;
  impact=false;
  travel=0;
  cooldown=2.6;
  rearm=!!useCam;
  P.st=Math.max(0,P.st-COST);
  origin.copy(ball.position);
  // El duelo fija el rumbo hacia la rival. En Libre la onda abre un
  // corredor por la avenida y desvía objetos hacia los lados.
  const rival=PULSO.target();
  tracking=!!rival;
  const aim=rival||(PULSO.city?camRayPoint(innerWidth/2,innerHeight/2,19):new V(0,1.3,-16));
  direction.copy(aim).sub(origin).normalize();
  course.copy(direction);
  touched.clear();
  cancel();
  RESONANCIA.wave(origin,power);
  ring(origin,blue,.8,.24);
 }

 function input(dt){
  if(!PULSO.duel&&!PULSO.free)return;
  cooldown=Math.max(0,cooldown-dt);
  // Al lanzar un objeto con la izquierda abierta quedan dos palmas abiertas.
  // Para cargar otra onda hay que separar las manos o relajar la izquierda.
  if(useCam&&(held||ELEMENTOS.guardWave||PULSO.city&&URBE.steering))afterGrip=true;
  else if(!useCam||!H.offPresent||!PULSO.city&&H.offG!=='open')afterGrip=false;
  if(!H.offPresent||H.offG!=='open')rearm=false;
  if(held||arenaMenu.over||casting||cooldown>0||rearm||P.st<COST){
   cancel();
   return;
  }
  if(!useCam){
   if(!kb.q){
    if(armedKey&&gather>=MIN)launch();
    else cancel();
    return;
   }
   armedKey=true;
  }else{
   const a=H.raw,b=H.offRaw;
   if(!a||!b||!H.leadPresent||!H.offPresent||H.pinch||!H.open||H.offG!=='open'){
    cancel();
    return;
   }
   // Distancias en anchos de palma, independientes de la calibración y el zoom.
   const size=T.MathUtils.clamp((a.dz+b.dz)/2,.045,.17);
   const aspect=vid.videoWidth&&vid.videoHeight?vid.videoWidth/vid.videoHeight:1;
   const gap=Math.abs(a.x-b.x)/size, height=Math.abs(a.y-b.y)/aspect/size;
   // Al cruzarse las palmas durante la carga, cancelar antes de que la
   // distancia vuelva a crecer por el lado contrario y parezca un lanzamiento.
   if(PULSO.city&&a.x<=b.x){cancel();return}
   if(afterGrip){
    if(gap>2.15||height>1.65)afterGrip=false;
    cancel();
    return;
   }
   const fresh=sample!==a;
   sample=a;
   if(height>1.65){cancel();return}
   if(gap>(gather?2.15:1.85)){
    if(gather<MIN){cancel();return}
    if(fresh)spreadFrames=gap>=2.85?spreadFrames+1:0;
    if(spreadFrames>=2)launch();
    return;
   }
   if(fresh){nearFrames++;spreadFrames=0}
   if(gap<.48){cancel();return}
   if(nearFrames<3)return;
  }
  if(gather<MIN&&gather+dt>=MIN)tone(590,.17,'sine',.04,0,890);
  gather=Math.min(FULL,gather+dt);
  RESONANCIA.channel(gather/FULL);
 }

 function endClash(){
  if(!clashing)return;
  clashing=casting=group.visible=false;
  plasma.uniforms.caught.value=0;
  touched.clear();
 }

 function step(sdt,dt,target,enemy){
  if(!gather&&!casting)return 0;
  group.visible=true;
  const strength=casting?power:gather/FULL;
  const tick=casting?sdt:dt;
  elapsed+=tick;
  let hit=0;
  wake.visible=casting&&!clashing;
  if(!casting){
   const width=innerWidth,height=innerHeight;
   const size=Math.min(width,height);
   const y=height>width?.71:.705;
   ball.position.copy(camRayPoint(width*.5,height*y,1.35));
   const focal=height*cam.projectionMatrix.elements[5]*.5;
   const depth=-front.copy(ball.position).applyMatrix4(cam.matrixWorldInverse).z;
   ball.scale.setScalar((.027+.045*strength)*size*depth/focal);
   ENERGIA.connect(ball.position,null,elapsed,strength);
  }else if(clashing){
   ball.scale.setScalar(.31+.075*Math.sin(elapsed*48));
  }else{
   // Guiar la onda hasta la esfera en vuelo. Barrer el tramo del fotograma
   // evita atravesar el núcleo a baja frecuencia. Un contacto consume la onda.
   const stride=tick*26;
   const intercept=!impact&&enemy&&front.copy(enemy).sub(ball.position).dot(course)>-.28;
   if(intercept)direction.copy(enemy).sub(ball.position).normalize();
   else if(!impact&&target&&(PULSO.timed||PULSO.city&&tracking))direction.copy(target).sub(ball.position).normalize();
   const gap=intercept?ball.position.distanceTo(enemy)-.28-ball.scale.x:Infinity;
   const advance=Math.max(0,Math.min(stride,gap));
   travel+=advance;
   ball.position.addScaledVector(direction,advance);
   ball.scale.setScalar(.18+travel*.065*strength);
   wake.position.copy(ball.position);
   wake.lookAt(cam.position);
   wake.scale.setScalar(.32+travel*(.26+.16*strength));
   wake.material.opacity=.86*(1-travel/24);
   if(tick>0&&gap<=stride){
    clashing=impact=true;
    wake.visible=false;
    plasma.uniforms.caught.value=1;
    hit={clash:power};
   }else if(!intercept&&!impact&&target&&tracking&&
     (PULSO.city?target.distanceTo(ball.position)<1.05:-ball.position.z>=-target.z-.55)){
    impact=true;
    hit={direct:power};
    burst(target,blue,22,7);
    ring(target,gold,5,.43);
    RESONANCIA.hit(target,100,1);
   }
   if(travel>24){
    group.visible=casting=false;
    touched.clear();
   }
  }
  core.rotation.set(.6*elapsed,elapsed*1.3,elapsed*.4);
  plasma.uniforms.clock.value=elapsed;
  plasma.uniforms.strength.value=strength;
  halo.material.opacity=.63+.25*strength;
  // En Three r128 los puntos ignoran la escala heredada del grupo.
  swarm.material.size=ball.scale.x*.17;
  for(const [i,arc] of loops.entries()){
   const p=arc.geometry.attributes.position;
   const t=elapsed*(i%2?2.7:-2.3)+i*2;
   arc.rotation.set(.54*Math.sin(t)+.37,i*1.35+t*.33,t);
   for(let j=0;j<p.count;j++){
    const a=4.95*j/(p.count-1);
    const r=1.23+.11*i+.08*Math.sin(a*5+t)+.033*Math.cos(a*23-t);
    p.setXYZ(j,r*Math.cos(a),r*Math.sin(a),.27*Math.cos(a*3+t));
   }
   p.needsUpdate=true;
  }
  for(let i=0;i<sparks.count;i++){
   const u=(i*.618+elapsed*(.62+.07*(i%5)))%1;
   const r=1+(1-u)**2*2.5;
   const a=u*3.9+Math.sin(i*23)*.32;
   const sign=i%2?1:-1;
   sparks.setXYZ(i,sign*r*Math.cos(a),sign*r*Math.sin(a)*.78,.62*Math.sin(i+a));
  }
  sparks.needsUpdate=true;
  return hit;
 }

 // Un impulso por cuerpo al cruzar el frente de onda. En la carga solo
 // flotan objetos ligeros. Los vehículos conservan su inercia y su peso.
 function affect(o,dt){
  if(clashing||(!casting&&gather<.22)||o.held||o.fly||o.avTree||o.avPanel||o.locked||o._av.suspended)return;
  const body=o.rb,p=o.p;
  if(PULSO.city){
   if(!casting)cam.getWorldDirection(course);
   const base=casting?origin:cam.position;
   const depth=reach.copy(p).sub(base).dot(course);
   if(depth<.2||depth>23||!MANZANAS.clearLine(base,p))return;
   if(casting){
    if(touched.has(o)||depth>travel+.65)return;
    reach.addScaledVector(course,-depth);
    const span=2.5+depth*.27;
    if(reach.length()>span+o.r)return;
    touched.add(o);
    const speed=(10+power*14)*Math.min(1,6/Math.sqrt(Math.max(.5,o.mass)));
    velocity.copy(course).addScaledVector(reach,.68/span);
    velocity.y=Math.max(.28,velocity.y);
    body.setLinvel(velocity.multiplyScalar(speed),true);
    body.setAngvel(velocity.set(-.23,.16,.12).multiplyScalar(speed),true);
   }else if(o.mass<12&&depth<10&&reach.lengthSq()<105){
    velocity.copy(base).addScaledVector(course,3.4).sub(p).multiplyScalar(2).clampLength(0,8);
    velocity.multiplyScalar(gather/FULL);velocity.y+=1.6;
    body.setLinvel(velocity.lerp(body.linvel(),Math.exp(-dt*7)),true);
   }
   return;
  }
  const depth=-p.z;
  if(depth<.8||depth>23)return;
  if(casting){
   if(touched.has(o)||depth>-ball.position.z+.25)return;
   if(Math.abs(direction.z)<.01)return;
   front.copy(direction).multiplyScalar((p.z-ball.position.z)/direction.z).add(ball.position);
   const dx=p.x-front.x;
   const span=2.65+depth*.38;
   if(Math.abs(dx)>span+o.r||p.y>span)return;
   touched.add(o);
   const speed=(10+power*14)*Math.min(1,6/Math.sqrt(Math.max(.5,o.mass)));
   body.setLinvel(velocity.set(dx/span*.6,.32,-1).multiplyScalar(speed),true);
   body.setAngvel(velocity.set(-.25,dx*.04,.12).multiplyScalar(speed),true);
  }else if(o.mass<12&&depth<11&&Math.abs(p.x)<5.5){
   const v=body.linvel();
   const k=gather/FULL;
   velocity.set(-p.x*1.25,(1.55+VUELO.height*.6-p.y)*4+1.5,(depth-3.4)*1.3).clampLength(0,8);
   velocity.multiplyScalar(k);
   velocity.y+=1.6;
   body.setLinvel(velocity.lerp(v,Math.exp(-dt*7)),true);
  }
 }

 function hint(){
  if(PULSO.city&&afterGrip&&!held&&!casting&&H.open&&H.offG==='open')return 'Separa las manos antes de volver a cargar';
  if(gather>.1){
   const percent=Math.floor(gather/FULL*100);
   const how=useCam?'Separa las palmas':IS_TOUCH?'Suelta Onda':'Suelta Q';
   const threshold=(PULSO.timed||PULSO.city)&&PULSO.incoming?.85*FULL:MIN;
   return 'Onda '+percent+' % · '+(gather>=threshold?how:threshold>MIN?'Llega al 85 %':'Sigue cargando');
  }
  if(casting)return 'Onda de energía';
  return '';
 }
 return {input,step,affect,reset,cancel,endClash,hint,createPlasma:()=>plasma.clone(),get cooldown(){return cooldown},
  get cost(){return COST},get clashing(){return clashing},
  get busy(){return !!gather||casting},
  get amount(){return gather/FULL},get ready(){return gather>=MIN},
  get cast(){return casting?Math.max(0,1-travel/12):0},
  get point(){return group.visible?ball.position:null}};
})();
