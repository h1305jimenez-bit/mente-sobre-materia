// Cinco trazos reutilizables. La ráfaga es un solo ataque, con su destino
// fijado al salir. Su reloj se para mientras se confirma el gesto de Alto.
const RAFAGA=(()=>{
 const T=THREE, group=new T.Group(),from=new V(),goal=new V(),side=new V();
 const gold=col('#ff9e4a'),ice=col('#79eaff');
 const core=new T.MeshBasicMaterial({color:col('#fff1ca')});
 const trail=new T.MeshBasicMaterial({transparent:true,opacity:.63,depthWrite:false,
  blending:T.AdditiveBlending});
 const tip=new T.SphereGeometry(.049,10,8),tail=new T.ConeGeometry(.038,.63,8);
 tail.rotateX(-Math.PI/2);tail.translate(0,0,-.31);
 const drops=[.22,-.23,.04,.29,-.17];
 const rounds=drops.map(()=>{
  const m=new T.Group(),halo=glowSprite('#ffaf55',.74,.84);
  m.add(new T.Mesh(tip,core),new T.Mesh(tail,trail),halo);
  group.add(m);
  return {m,halo};
 });
 group.name='Ráfaga de Nyra';
 let stopped=0,neutral=false,fall=0;

 function clear(){
  S.remove(group);
  stopped=fall=0;
  neutral=false;
 }
 function start(p){
  clear();
  from.copy(p);goal.copy(cam.position);
  side.set(goal.z-from.z,0,from.x-goal.x).normalize();
  S.add(group);
  noise(.18,.12,1800);
  tone(315,.28,'triangle',.05,0,72);
 }

 function step(k,dt){
  if(neutral){
   if(!dt)return;
   // Caída libre desde el lugar donde se detuvieron.
   fall+=dt;
   for(const {m} of rounds){
    m.position.y-=9.81*(fall-dt/2)*dt;
    m.rotation.x+=dt*6;
    if(m.visible&&m.position.y<.05){
     m.visible=false;
     flatRing(m.position.clone().setY(.04),'#a4ebff',.52,.35);
     tone(940,.08,'sine',.018,0,520);
    }
   }
   if(rounds.every(r=>!r.m.visible))clear();
   return;
  }
  for(const [i,{m,halo}] of rounds.entries()){
   const t=THREE.MathUtils.clamp((k-.036*Math.abs(i-2))/(1-.036*Math.abs(i-2)),0,1);
   m.visible=true;
   m.position.copy(from).lerp(goal,t*.87);
   const spread=.31+Math.sin(t*Math.PI)*.72;
   m.position.addScaledVector(side,(i-2)*.45*spread);
   m.position.y+=drops[i]*spread;
   m.lookAt(goal);
   m.scale.z=stopOn?.23:1;
   halo.material.color.copy(gold).lerp(ice,stopped/.4);
   trail.color.copy(halo.material.color);
  }
 }
 function freeze(dt){
  if(!stopOn){stopped=0;return false}
  stopped=Math.min(.4,stopped+dt);
  if(stopped<.4)return false;
  neutral=true;
  for(const {m,halo} of rounds){
   halo.material.color.copy(ice);
   ring(m.position, '#82edff', .46,.35);
  }
  trail.color.copy(ice);
  tone(770,.32,'sine',.06,0,1390);
  return true;
 }
 return {start,step,freeze,clear,
  get center(){return rounds[2].m.position},
  get falling(){return neutral},
  get progress(){return stopped/.4},
  positions:()=>group.parent?rounds.filter(r=>r.m.visible).map(r=>r.m.position.toArray()):[]};
})();
