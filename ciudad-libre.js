// La ciudad comparte el reloj, los objetos y el combate de La avenida.
// Moverse depende del jugador. Los taxis y las amenazas usan tiempo simulado.
const URBE=(()=>{
 const T=THREE,clamp=T.MathUtils.clamp;
 const rescues=[],buttons=new Set(),temp=new V();
 // Los dos taxis se incorporan al mismo circuito en puntos diferentes.
 // La longitud de arco fija la velocidad al girar y al cambiar de FPS.
 const circuit=new T.CurvePath(),v=(x,z)=>new V(x,0,z);
 let corner=v(0,-15);
 function line(x,z){
  const end=v(x,z);
  circuit.add(new T.LineCurve3(corner,end));
  corner=end;
 }
 function turn(x,z,tx,tz){
  const end=v(tx,tz);
  circuit.add(new T.QuadraticBezierCurve3(corner,v(x,z),end));
  corner=end;
 }
 line(0,-4);turn(0,0,4,0);line(36,0);turn(40,0,40,-4);
 line(40,-76);turn(40,-80,36,-80);line(23,-80);
 const workshop=circuit.getLength();
 line(4,-80);turn(0,-80,0,-76);line(0,-15);
 const length=circuit.getLength(),ahead=new V(),next=new V();
 const rotation=new T.Quaternion(),vertical=new V(0,1,0);
 // CurvePath de Three r128 asigna un vector por consulta. Muestrear una
 // sola vez y reutilizar el mismo búfer en las comprobaciones de tráfico.
 const samples=1024;
 const route=Array.from({length:samples+1},(_,i)=>circuit.getPoint(i/samples));
 function follow(meters,out){
  const s=meters%length/length*samples,i=Math.floor(s);
  out.lerpVectors(route[i],route[i+1],s-i);
 }
 let yaw=0,anchor=null,sample=null,age=0,face=null,finished=false;
 const pad=$('cityPad');
 for(const button of pad.querySelectorAll('button')){
  button.onpointerdown=e=>{
   if(!PULSO.city||state!=='play')return;
   e.preventDefault();
   button.setPointerCapture(e.pointerId);
   buttons.add(button.dataset.move);
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>buttons.delete(button.dataset.move);
 }

 function populate(spawn){
  const parked=(kind,x,z,opts={})=>{
   const body={sleeping:true};
   if(kind==='barril')body.colliders=[{kind:'cylinder',half:.45,r:.35}];
   if(kind==='coche'||kind==='taxi')body.colliders=[{kind:'box',hx:.92,hy:.66,hz:2.04,friction:.9,threshold:70}];
   if(opts.taxi)body.type='kinematic';
   const o=spawn(kind,x,undefined,z,{asleep:true,...opts},body);
   if(kind==='barril')o.hx=o.hz=.35;
   return o;
  };
  for(const [x,z,dir,name] of [[0,-15,0,'Cine'],[23,-80,-Math.PI/2,'Taller']]){
   const car=parked('taxi',x,z,{taxi:true});
   car.locked=true;
   car.m.rotation.y=dir;car.rb.setRotation(car.m.quaternion,true);
   const front=new V(Math.sin(dir),0,Math.cos(dir)),side=new V(front.z,0,-front.x);
   const point=car.p.clone().addScaledVector(front,5);
   const cargo=[-1,1].map(sign=>{
    const p=point.clone().addScaledVector(side,sign*1.04);
    const o=parked('grande',p.x,p.z);
    o.name='un contenedor · '+name;
    o.rescue=true;
    return o;
   });
   rescues.push({car,cargo,point,side,front,name,saved:false,clearTime:0,travel:dir?workshop:0,speed:0});
  }
  for(const [x,z] of [[-4.7,-9],[4.5,-19],[-4.5,-32],[4.5,-48],[-4,-69],
    [36,-18],[-36,-64],[-44,-20],[44,-68],[19,-36],[-18,-44],[21,4],[-23,-76]])parked('coche',x,z);
  for(const lane of [-40,0,40])for(const z of [0,-40,-80]){
   for(const side of [-1,1]){
    parked('barril',lane+side*3.5,z-4.5);
    parked('cajon',lane+side*2.2,z-4.1);
    parked('avCono',lane+side*4.7,z+4.1);
    parked('avLata',lane+side*2.75,z+3.3);
   }
  }
  for(const x of [-20,20])for(const z of [-5,-45,-85]){
   parked('banca',x,z);
   parked('avPeriodico',x+2,z);
  }
 }

 function resetInput(){
  anchor=sample=face=null;age=0;
  buttons.clear();
 }
 function start(){
  resetInput();yaw=0;finished=false;
  cam.rotation.order='YXZ';
  cam.position.set(0,1.6,2);
  cam.updateMatrixWorld();
  pad.hidden=!!useCam;
 }
 function clear(){
  resetInput();
  rescues.length=0;
  yaw=0;finished=false;
  pad.hidden=true;
  cam.position.z=0;
  cam.rotation.set(0,0,0,'XYZ');
 }
 function observe(tilt,zoom){
  face={age:0,turn:axis(tilt,.115,.32),forward:axis(zoom,.085,.22)};
 }
 function axis(value,dead,full){
  return Math.sign(value)*clamp((Math.abs(value)-dead)/(full-dead),0,1);
 }
 function passable(x,z){
  if(Math.abs(x)>49.35||Math.abs(z+40)>49.35||MANZANAS.inside(x,z,.6))return false;
  for(const o of objs){
   if(!o.alive||o.held||o.fly||o.mass<60||Math.abs(o.p.y-cam.position.y)>o.hh+.9)continue;
   temp.set(x-o.p.x,0,z-o.p.z);
   if(temp.lengthSq()>(o.r+1)**2)continue;
   // Proyectar el desplazamiento en la base local del vehículo.
   const angle=Math.atan2(2*(o.m.quaternion.w*o.m.quaternion.y+o.m.quaternion.x*o.m.quaternion.z),
    1-2*(o.m.quaternion.y**2+o.m.quaternion.z**2));
   const c=Math.cos(angle),s=Math.sin(angle);
   if(Math.abs(c*temp.x-s*temp.z)<o.hx+.24&&Math.abs(s*temp.x+c*temp.z)<o.hz+.24){
    // Si un cuerpo acaba de caer sobre el jugador, permitir salir de él.
    if(temp.lengthSq()<=((cam.position.x-o.p.x)**2+(cam.position.z-o.p.z)**2))return false;
   }
  }
  return true;
 }
 function move(dt){
  const on=k=>Number(!!kb[k]||buttons.has(k));
  let f=on('w')-on('s')+on('arrowup')-on('arrowdown');
  let r=on('d')-on('a'),turn=on('arrowright')-on('arrowleft');
  if(face&&(face.age+=dt)>.36)face=null;
  let steering=false;
  if(useCam){
   const hand=H.offRaw;
   if(sample!==hand){sample=hand;age=0}else age+=dt;
   // Una V estable pone el origen donde está la mano. Una lectura antigua
   // o una mano que sale de cuadro nunca mantienen el avance.
   if(H.leadPresent&&H.offPresent&&hand&&H.offG==='two'&&mind.pose==='two'&&
     mind.frames>=3&&mind.since>=.24&&age<.23&&!arenaMenu.over){
    if(!anchor)anchor={x:hand.x,y:hand.y,sx:hand.sx,sy:hand.sy};
    turn=axis(hand.x-anchor.x,.025,.12);
    f=axis(anchor.y-hand.y,.04,.18);
    steering=true;
   }else anchor=null;
   if(!steering&&face&&H.leadPresent&&!arenaMenu.over&&H.offG!=='two'){
    f+=face.forward;turn+=face.turn;
   }
  }
  yaw-=clamp(turn,-1,1)*dt*1.65;
  const step=dt*(VUELO.height>1?9:6.4)/Math.max(1,Math.hypot(f,r));
  const dx=(Math.cos(yaw)*r-Math.sin(yaw)*f)*step;
  const dz=(-Math.sin(yaw)*r-Math.cos(yaw)*f)*step;
  const p=cam.position;
  if(dx&&passable(p.x+dx,p.z))p.x+=dx;
  if(dz&&passable(p.x,p.z+dz))p.z+=dz;
  cam.rotation.y=yaw;
  cam.updateMatrixWorld();
 }
 function focus(p,range=21){
  temp.copy(p).applyMatrix4(cam.matrixWorldInverse);
  return temp.z<-.25&&temp.lengthSq()<range*range&&Math.abs(temp.x*cam.projectionMatrix.elements[0])<-temp.z*.92&&MANZANAS.clearLine(cam.position,p);
 }
 function nearPlaza(){
  return Math.hypot(cam.position.x,cam.position.z+40)<19;
 }

 function clearance(job){
  // Comprobar la curva por delante del parachoques. Un obstáculo que el
  // jugador eleva por encima del techo deja el paso libre de inmediato.
  for(let look=2.4;look<8;look+=.85){
   follow(job.travel+look,ahead);
   const dx=cam.position.x-ahead.x,dz=cam.position.z-ahead.z;
   if(cam.position.y<2.2&&dx*dx+dz*dz<1.6)return look-2.4;
   for(const o of objs){
    if(o===job.car||!o.alive||o.mass<5||o.p.y-o.hh>1.45||o.crushed&&o.hh<.4)continue;
    const x=o.p.x-ahead.x,z=o.p.z-ahead.z;
    const radius=1+Math.max(o.hx,o.hz);
    if(x*x+z*z<radius*radius)return look-2.4;
   }
  }
  return 6;
 }
 function drive(dt){
  for(const job of rescues){
   if(!job.saved)continue;
   const free=clearance(job);
   const limit=Math.min(6,Math.sqrt(2*5*free));
   job.speed=Math.min(limit,job.speed+3.5*dt);
   if(!job.speed)continue;
   job.travel=(job.travel+job.speed*dt)%length;
   follow(job.travel,next);follow(job.travel+.18,ahead);
   rotation.setFromAxisAngle(vertical,Math.atan2(ahead.x-next.x,ahead.z-next.z));
   job.car.rb.setNextKinematicRotation(rotation);
   job.car.rb.setNextKinematicTranslation(next.setY(job.car.p.y));
  }
 }
 function update(dt,d){
  for(const job of rescues){
   if(job.saved)continue;
   let blocked=false;
   for(const o of job.cargo){
    temp.copy(o.p).sub(job.point);
    o.rescue=!!(o.alive&&!o.crushed&&Math.abs(temp.dot(job.side))<2.4&&
      Math.abs(temp.dot(job.front))<4.2&&o.p.y<3.3);
    if(o.rescue)blocked=true;
   }
   job.clearTime=blocked?0:job.clearTime+dt;
   if(job.clearTime<.45)continue;
   job.saved=true;
   d.points+=350;P.hp=Math.min(100,P.hp+25);P.st=100;
   big('TAXI A SALVO',1.2);
   tone(392,.39,'sine',.075);tone(587,.51,'sine',.06,.12);
   flatRing(job.point,'#79ffdb',8,.54);
  }
  if(!finished&&d.shield===0&&rescues.every(j=>j.saved)){
   finished=true;
   big('CIUDAD A SALVO',2);
   tone(784,.65,'sine',.06,.32);
  }
 }
 const count=()=>rescues.filter(j=>j.saved).length;
 function objective(d){
  if(d.noticeTime>0)return d.notice;
  if(finished)return 'Ciudad a salvo · '+d.points+' pts';
  return 'Taxis '+count()+'/2 · '+(d.stored?'Golpe +1':d.points+' pts');
 }
 function hint(d){
  if(stopOn)return 'Tiempo detenido · Puedes moverte y levantar objetos';
  if(d.shield&&nearPlaza())return 'Plaza · Enfrenta tu onda a la esfera de Nyra';
  if(finished)return 'Ciudad a salvo · Sigue explorando';
  if(rescues.some(j=>!j.saved&&j.point.distanceTo(cam.position)<17))return 'Despeja el paso del taxi · Mueve o aplasta los dos contenedores';
  if(count()===2)return 'Encuentra a Nyra · Punto naranja en el mapa';
  return useCam?'V izquierda para moverte · Busca las cruces del mapa':IS_TOUCH?'Mantén las flechas para moverte · Busca las cruces':'WASD para moverte · ← → para girar · Busca las cruces';
 }

 function draw(g,w,h,d,center){
  // El círculo señala la zona neutra de la V, sin sustituir el retículo
  // que sigue el objeto sujeto con la derecha.
  if(anchor&&H.offRaw){
   g.save();
   const x=clamp(anchor.sx,40,w-40),y=clamp(anchor.sy,65,h-50);
   const dx=H.offRaw.sx-anchor.sx,dy=H.offRaw.sy-anchor.sy;
   const k=Math.min(1,33/Math.max(1,Math.hypot(dx,dy)));
   g.strokeStyle='#bdeaffaa';g.lineWidth=1.5;g.fillStyle='#09182499';
   g.beginPath();g.arc(x,y,34,0,2*Math.PI);g.fill();g.stroke();
   g.beginPath();g.moveTo(x,y);g.lineTo(x+k*dx,y+k*dy);g.stroke();
   g.fillStyle='#b6ecff';
   g.beginPath();g.arc(x+k*dx,y+k*dy,7,0,2*Math.PI);g.fill();g.restore();
  }
  g.save();g.textAlign='center';g.font='bold 12px system-ui';
  for(const job of rescues){
   if(job.saved)continue;
   for(const o of job.cargo){
    if(!o.rescue||!focus(o.p,27))continue;
    const [x,y]=toScreen(temp.copy(o.p).setY(o.p.y+o.hh+.3));
    g.fillStyle='#ffce87';g.beginPath();g.moveTo(x-6,y-7);g.lineTo(x+6,y-7);g.lineTo(x,y);g.fill();
   }
   if(focus(job.car.p,32)){
    const [x,y]=toScreen(temp.copy(job.car.p).setY(2.8));
    g.fillStyle='#07212ae6';g.fillRect(x-55,y-15,110,22);
    g.fillStyle='#86ffd7';g.fillText('✚  Taxi · '+job.name,x,y);
   }
  }
  const size=Math.min(w<600?91:126,h*.23),scale=size/108;
  g.translate(w-size/2-14,(w<800?100:115)+size/2);
  g.scale(scale,scale);g.lineWidth=1.5;
  g.fillStyle='#091824d9';g.fillRect(-54,-54,108,108);
  g.strokeStyle='#afd9e244';g.strokeRect(-54,-54,108,108);
  g.fillStyle='#49616c';
  for(const b of MANZANAS.blocks)g.fillRect(b.x-12,b.z+28,24,24);
  for(const job of rescues)if(!job.saved){
   const x=job.point.x,y=job.point.z+40;
   g.fillStyle='#73ffd1';g.fillRect(x-5,y-1.5,10,3);g.fillRect(x-1.5,y-5,3,10);
  }else{
   g.fillStyle='#ffd278';g.fillRect(job.car.p.x-2,job.car.p.z+38,4,4);
  }
  if(d.shield){
   g.fillStyle='#ff965a';g.beginPath();g.arc(center.x,center.z+40,4,0,Math.PI*2);g.fill();
  }
  g.translate(cam.position.x,cam.position.z+40);g.rotate(-yaw);
  g.fillStyle='#90defb40';g.beginPath();g.moveTo(0,0);g.arc(0,0,19,-2.22,-.92);g.fill();
  g.fillStyle='#fff';g.beginPath();g.moveTo(0,-6);g.lineTo(4,5);g.lineTo(0,3);g.lineTo(-4,5);g.fill();
  g.restore();
 }
 return {populate,start,clear,move,resetInput,observe,focus,nearPlaza,update,drive,draw,hint,objective,
  get steering(){return !!anchor},get saved(){return count()},get finished(){return finished}};
})();
