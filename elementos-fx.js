// Efectos de mundo en WebGL. La cámara de los charcos ve las mismas mallas.
// Sólo se crean una vez, al usar uno de los dos poderes.
function crearEfectosElementales(){
 const T=THREE,group=new T.Group();
 group.name='Rayo y meteoritos';S.add(group);
 const additive={transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide};
 const vertexShader=`
  varying vec2 coord;
  void main(){
   coord=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;

 // Tiras de arcos eléctricos. El filamento central y su resplandor se
 // dibujan juntos, sin filtros de pantalla ni líneas de ancho fijo.
 const segments=32,lines=6;
 const arcGeo=new T.BufferGeometry(),indices=[];
 const pos=new T.BufferAttribute(new Float32Array((segments+1)*lines*6),3);
 pos.setUsage(T.DynamicDrawUsage);
 const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2);
 for(let i=0;i<lines;i++)for(let j=0;j<=segments;j++){
  const k=2*(i*(segments+1)+j);
  uv.setXY(k,j/segments,-1);uv.setXY(k+1,j/segments,1);
  if(j<segments)indices.push(k,k+1,k+2,k+1,k+3,k+2);
 }
 arcGeo.setAttribute('position',pos);arcGeo.setAttribute('uv',uv);arcGeo.setIndex(indices);
 const arcs=new T.Mesh(arcGeo,new T.ShaderMaterial({...additive,vertexShader,
  fragmentShader:`
   varying vec2 coord;
   void main(){
    float d=abs(coord.y);
    float hot=1.-smoothstep(.035,.135,d);
    float glow=pow(max(0.,1.-d),2.6);
    vec3 rgb=vec3(.32,.18,1.)*glow+vec3(.19,.72,1.)*exp(-7.*d)+hot;
    gl_FragColor=vec4(rgb,smoothstep(0.,.07,coord.x));
   }`
 }));
 arcs.name='Rayo eléctrico';arcs.frustumCulled=arcs.visible=false;
 const spark=glowSprite('#9680ff',2.3,.96);
 spark.visible=false;group.add(arcs,spark);
 const source=new V(),right=new V(),up=new V(),dir=new V(),view=new V(),point=new V();
 function bolt(target,chain,clock){
  const tip=ACTORES.fingertip();
  source.copy(camRayPoint(tip?.x??innerWidth*.74,tip?.y??innerHeight*.78,.85));
  arcs.visible=spark.visible=true;
  spark.position.copy(target);
  spark.scale.setScalar(1.4+.3*Math.sin(clock*47));
  const branches=liteChk.checked?2:4;
  const count=branches+chain.length;
  const seed=Math.floor(clock*18);
  for(let i=0;i<count;i++){
   const jump=i>=branches,from=jump?target:source,to=jump?chain[i-branches].p:target;
   dir.subVectors(to,from);
   const spread=Math.min(1,dir.length()*.16)*(i===0?.09:jump?.19:.32);
   right.crossVectors(dir,view.subVectors(cam.position,from));
   if(right.lengthSq()<1e-6)right.set(1,0,0).applyQuaternion(cam.quaternion);
   right.normalize();up.crossVectors(dir,right).normalize();
   for(let j=0;j<=segments;j++){
    const u=j/segments,phase=seed*2.7+i*8.3;
    const wave=spread*Math.sin(u*Math.PI);
    point.lerpVectors(from,to,u)
     .addScaledVector(right,wave*(Math.sin(u*13.+phase)+.46*Math.sin(j*37.14+phase*5)))
     .addScaledVector(up,wave*(Math.cos(u*17.+phase)+.52*Math.cos(j*15.1+phase)));
    const r=(i===0?.016:.006)*Math.min(14,point.distanceTo(cam.position));
    const k=(i*(segments+1)+j)*2;
    pos.setXYZ(k,point.x-r*right.x,point.y-r*right.y,point.z-r*right.z);
    pos.setXYZ(k+1,point.x+r*right.x,point.y+r*right.y,point.z+r*right.z);
   }
  }
  arcGeo.setDrawRange(0,count*segments*6);
  pos.needsUpdate=true;
 }
 function extinguish(){arcs.visible=spark.visible=false}

 // Roca de caras irregulares con grietas incandescentes. Las deformaciones
 // dependen de la posición para conservar las uniones de los triángulos.
 const rockGeo=new T.IcosahedronGeometry(1,2),p=rockGeo.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const r=1+.12*Math.sin(7*x-2*z)*Math.cos(5*y+3*z);
  p.setXYZ(i,x*r,y*r,z*r);
 }
 rockGeo.computeVertexNormals();
 const clock={value:0};
 const stone=new T.ShaderMaterial({
  vertexShader:`
   varying vec3 local,n;
   void main(){
    local=position;n=normalMatrix*normal;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec3 local,n;
   void main(){
    vec3 p=local+sin(local.yzx*6.)*.14;
    float seam=abs(sin(p.x*6.+p.y*4.)+cos(p.z*8.+p.y*5.));
    float heat=1.-smoothstep(.015,.23,seam);
    float edge=pow(1.-abs(normalize(n).z),2.);
    vec3 c=vec3(.21,.058,.024)+vec3(1.1,.28,.015)*(heat+edge);
    gl_FragColor=vec4(c+vec3(.32,.43,.06)*heat*heat,1.);
   }`
 });
 const plane=new T.PlaneGeometry(1,1);
 const plume=new T.ShaderMaterial({...additive,uniforms:{clock},vertexShader,
  fragmentShader:`
   varying vec2 coord;
   uniform float clock;
   void main(){
    float t=coord.y;
    float v=sin(18.*t-clock*13.)*.092+sin(t*47.-clock*28.)*.04;
    float r=abs(2.*coord.x-1.+v*t)/(1.01-.93*t);
    float a=(1.-smoothstep(.02,.94,r))*(1.-smoothstep(.12,1.,t));
    vec3 c=mix(vec3(1.,.18,.012),vec3(1.,.87,.38),a*a);
    gl_FragColor=vec4(c,a*smoothstep(.0,.14,t));
   }`
 });
 const mark=new T.ShaderMaterial({...additive,uniforms:{clock},vertexShader,
  fragmentShader:`
   varying vec2 coord;
   uniform float clock;
   void main(){
    vec2 p=coord*2.-1.;float d=length(p);
    float hot=.5+.5*sin(10.*clock);
    float edge=1.-smoothstep(.0,.045,abs(d-.86));
    float wave=1.-smoothstep(.0,.035,abs(d-.16-.6*fract(clock*1.35)));
    gl_FragColor=vec4(1.,.38,.07,edge+.4*wave+(.28+.2*hot)*(1.-smoothstep(.1,1.,d)));
   }`
 });
 const stones=Array.from({length:5},(_,i)=>{
  const ball=new T.Group(),rock=new T.Mesh(rockGeo,stone);
  const tail=new T.Mesh(plane,plume),halo=glowSprite('#ff6814',5,.92);
  const target=new T.Mesh(plane,mark);
  ball.name='Meteorito '+(i+1);target.name='Zona de caída '+(i+1);
  target.rotation.x=-Math.PI/2;
  target.scale.setScalar(i?2.8:4.3);
  tail.scale.set(3.1,6.8,1);tail.position.y=2.7;
  ball.scale.setScalar(i?.54:.89);
  ball.add(rock,tail,halo);group.add(ball,target);
  ball.visible=target.visible=false;
  return {ball,target,rock,tail};
 });
 function fall(index,landing,t){
  const {ball,target,rock,tail}=stones[index];
  target.visible=true;
  target.position.copy(landing);target.position.y=.046;
  ball.visible=t>=0;
  if(t<0)return;
  ball.position.copy(landing);
  ball.position.y=(index?.54:.89)+14*(1.-t)*(.62+.38*t);
  rock.rotation.set(t*4,index+5*t,index+t);
  tail.rotation.y=Math.atan2(cam.position.x-landing.x,cam.position.z-landing.z);
 }
 function hide(index){
  stones[index].target.visible=stones[index].ball.visible=false;
 }
 function clear(){
  extinguish();
  stones.forEach((_,i)=>hide(i));
 }
 return {bolt,extinguish,fall,hide,clear,advance(dt){clock.value+=dt}};
}
