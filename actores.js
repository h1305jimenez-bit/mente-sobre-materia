// Mallas locales con esqueleto. La puntería y la física no dependen del dibujo.
const ACTORES = (() => {
 const T=THREE, clamp=T.MathUtils.clamp;
 const view=new T.Scene(), lens=new T.OrthographicCamera(-1,1,1,-1,.1,8);
 lens.position.z=3;
 const front=new T.DirectionalLight(0xffebd0,1.16);
 front.position.set(2,4,3);
 const edge=new T.DirectionalLight(0xa9ddff,2.1);
 edge.position.set(-1,2,-1);
 view.add(front,edge,new T.HemisphereLight(0xb1daff,0x8794a6,.86));
 const hands=[];
 const fingers=['thumb','index','middle','ring','pinky'];
 const down=new V(0,-1,0);
 const enabled=$('showHands');
 try{enabled.checked=localStorage.getItem('avenida.manos')!=='0'}catch{}
 enabled.onchange=()=>{try{localStorage.setItem('avenida.manos',enabled.checked?'1':'0')}catch{}};

 // UV en la postura de reposo. La trama se dobla con cada falange.
 const fabric=new T.TextureLoader().load('./assets/tejido.webp');
 fabric.wrapS=fabric.wrapT=T.RepeatWrapping;
 fabric.anisotropy=Math.min(4,R.capabilities.getMaxAnisotropy());
 const wind={value:new T.Vector2()};
 function surface(m){
  const mat=m.material,name=mat.name;
  const cuff=['Guante','Refuerzo','Tela'].includes(name);
  const cloth=cuff||['Cuero','Abrigo','Pantalon'].includes(name);
  if(cloth){
   const pos=m.geometry.attributes.position,uv=new Float32Array(pos.count*2);
   const scale=cuff?6.2:1.9;
   for(let i=0;i<pos.count;i++){
    uv[2*i]=(pos.getX(i)+pos.getZ(i)*.62)*scale;
    uv[2*i+1]=(pos.getY(i)-pos.getZ(i)*.38)*scale;
   }
   m.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
   mat.bumpMap=fabric;
   mat.bumpScale=cuff?.00034:.0012;
   mat.roughnessMap=fabric;
  }
  if(name!=='Abrigo'&&name!=='Laton')return;
  // El bajo y el bordado de los dos faldones se mueven juntos.
  mat.onBeforeCompile=shader=>{
   shader.uniforms.wind=wind;
   shader.vertexShader='uniform vec2 wind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float hem=1.-smoothstep(.12,1.,position.y);
    float phase=wind.x*3.8+position.x*6.+position.y*4.;
    transformed.x+=hem*(.045*sin(phase)+wind.y);
    transformed.z+=hem*(.055*sin(phase*1.6)-.08-abs(wind.y));
   `);
  };
 }

 function prepare(model){
  const bones={};
  model.traverse(m=>{
   if(m.isBone)bones[m.name]=m;
   if(!m.isMesh)return;
   m.frustumCulled=false;
   m.material.side=T.DoubleSide;
   m.material.envMapIntensity=.76;
   surface(m);
  });
  return bones;
 }

 // La orientación de reposo de MPFB es una A. Quitar esa inclinación antes
 // de aplicar los ángulos del duelo. El esqueleto y el abrigo comparten reloj.
 function rigRival(model,clips){
  const b=prepare(model);
  const limbs=['r','l'].map(label=>{
   const upper=b['upperarm_'+label], lower=b['lowerarm_'+label], wrist=b['hand_'+label];
   const armRest=new T.Quaternion().setFromUnitVectors(lower.position.clone().normalize(),down);
   const elbowRest=new T.Quaternion().setFromUnitVectors(wrist.position.clone().normalize(),down);
   return {upper,lower,armRest,elbowRest,undo:armRest.clone().invert(),
    thigh:b['thigh_'+label],knee:b['calf_'+label],palm:b['middle_01_'+label]};
  });
  // Una toma de reposo retargeteada en Blender puede aportar movimiento
  // de hombros, cuello y pies sin desplazar las manos fuera del lanzamiento.
  const idle=clips.find(clip=>clip.name==='Reposo');
  let mixer=null;
  if(idle){
   const clip=idle.clone();
   clip.tracks=clip.tracks.filter(t=>/^(clavicle_[lr]|neck_01|foot_[lr])\.quaternion$/.test(t.name));
   mixer=new T.AnimationMixer(model);
   mixer.clipAction(clip).play();
  }
  return (actor,side,t)=>{
   if(model.parent!==actor.g){
    actor.g.add(model);
    actor.spine.parent.visible=false;
   }
   if(mixer)mixer.setTime(t);
   wind.value.set(t,actor.g.rotation.z*.38);
   b.spine_01.quaternion.copy(actor.spine.quaternion);
   b.head.quaternion.copy(actor.head.quaternion);
   limbs.forEach((limb,i)=>{
    const arm=actor.arms[i],leg=actor.legs[i];
    limb.upper.quaternion.copy(arm.quaternion).multiply(limb.armRest);
    limb.lower.quaternion.copy(limb.undo).multiply(arm.userData.elbow.quaternion).multiply(limb.elbowRest);
    limb.thigh.rotation.set(leg.rotation.x,leg.rotation.y,leg.rotation.z*.54);
    limb.knee.rotation.copy(leg.userData.knee.rotation);
   });
   return limbs[side===1?1:0].palm;
  };
 }

 function makeHand(model,side){
  const b=prepare(model);
  const group=new T.Group();
  group.name=side===1?'Mano derecha':'Mano izquierda';
  const joints=fingers.map(name=>[1,2,3].map(n=>b[name+'_0'+n+'_r']));
  const lamp=new T.PointLight(0xffbf72,0,.54,1.5);
  lamp.position.set(0,.18,.09);
  const band=model.getObjectByProperty('isSkinnedMesh',true);
  let glow;
  model.traverse(m=>{if(m.isMesh&&m.material.name==='Pulso')glow=m.material});
  if(!band||!glow||joints.some(row=>row.some(j=>!j)))throw Error('El guante no tiene los 15 huesos esperados');
  group.add(model,lamp);
  group.visible=false;
  view.add(group);
  hands.push({group,joints,side,lamp,glow});
 }

 function parse(bytes){
  return new Promise((resolve,reject)=>new T.GLTFLoader().parse(bytes,'',resolve,reject));
 }
 async function load(name){
  const res=await fetch('./assets/'+name+'.glb'+(name==='guante'?'?v=35':''));
  if(!res.ok)throw Error(name+' '+res.status);
  return res.arrayBuffer();
 }
 let animate=null;
 const ready=Promise.all([
  load('nyra').then(parse).then(gltf=>{animate=rigRival(gltf.scene,gltf.animations)}),
  load('guante').then(async bytes=>{
   // Dos esqueletos independientes, una única descarga.
   const models=await Promise.all([parse(bytes),parse(bytes)]);
   models.forEach((g,i)=>makeHand(g.scene,i===0?-1:1));
  })
 ].map(task=>task.catch(error=>console.warn('Modelo opcional no disponible',error))));

 // Reproducir la flexión de cada falange con el ángulo entre sus segmentos.
 // La longitud real de los dedos y la resolución de la cámara no cambian el ángulo.
 const from=new V(),to=new V();
 function segment(out,a,b,aspect){
  return out.set(b.x-a.x,(b.y-a.y)/aspect,(b.z||0)-(a.z||0));
 }
 function curl(lm,finger,link,aspect,fallback){
  const n=1+finger*4+link;
  segment(from,lm[link?n-1:0],lm[n],aspect);
  segment(to,lm[n],lm[n+1],aspect);
  if(from.lengthSq()<1e-6||to.lengthSq()<1e-6)return fallback;
  return clamp((from.angleTo(to)-.12)/(link===1?1.55:1.2),0,1);
 }

 function pose(hand,main,dt,w,h){
  const {group,joints,side,lamp,glow}=hand;
  const info=useCam?(main?H.raw:H.offRaw):null;
  const visible=!useCam||(main?H.leadPresent:H.offPresent)&&!!info;
  const blend=group.visible?1-Math.exp(-dt*18):1;
  group.visible=!!visible;
  if(!visible)return;
  const gathering=ONDA.amount;
  const focus=THREE.MathUtils.smoothstep(gathering,0,.37);
  const thrust=ONDA.cast;
  const pointing=main&&ELEMENTOS.firing;
  const down=ELEMENTOS.raised>0||(main?!!H.pinch:useCam?H.offG==='fist':false);
  const open=main?!!held:!!stopOn;
  const lm=info?.a;
  const aspect=vid.videoWidth&&vid.videoHeight?vid.videoWidth/vid.videoHeight:1;
  const aimX=main&&H.ok?H.x/w:info?info.sx/w:.5;
  const aimY=main&&H.ok?H.y/h:info?info.sy/h:.5;
  const swing=main?MOVIMIENTO.wrist.x:0,lift=main?MOVIMIENTO.wrist.y:0;
  const recoil=main&&!gathering&&!pointing?MOVIMIENTO.recoil:0;
  const reach=(pointing?.086:ELEMENTOS.raised?.11:open?.052:0)+recoil*.092;
  const roll=lm?clamp(Math.atan2((lm[9].x-lm[0].x)*aspect,lm[0].y-lm[9].y),-.7,.7):0;
  const size=Math.min(h,w*1.04);
  const depth=info&&main&&held&&!held.pieza?clamp(holdD0/holdD,.75,1.3):1;
  const scale=(1.55+.25*(depth-1)-.18*recoil)*size/h;
  const x=side*(.34-reach)+(aimX-.5)*.21+.048*swing;
  // Acompañar el núcleo con las dos palmas, también en vertical.
  const align=Math.max(focus,thrust);
  const cup=(.258+.034*gathering-.07*thrust)*size/h;
  const preview=useCam&&!$('cam').hidden;
  const base=h>w?Math.min(.41,.5-84/h):preview?.405:.456;
  const y=base-(.57-aimY)*.12-reach+(main?-.012:.014)+.006*Math.sin(time*2+side)-lift*.051;
  const yaw=-side*(main?.29:.49);
  group.position.x+=(THREE.MathUtils.lerp(x*w/h,side*cup,align)-group.position.x)*blend;
  const wrist=.205+(.133+.04*gathering-.136*thrust)*size/h;
  group.position.y+=(THREE.MathUtils.lerp(-y,-wrist,align)-group.position.y)*blend;
  group.rotation.x+=((down?-.12:-.29)+lift*.24-.26*recoil-group.rotation.x)*blend;
  group.rotation.y+=(yaw+side*(.97*focus-.47*thrust)-swing*.29-group.rotation.y)*blend;
  const idleRoll=side*(main?.43:.56)+(.5-aimX)*.34+roll*.43-.27*swing;
  group.rotation.z+=(THREE.MathUtils.lerp(idleRoll,side*(1.04-.52*thrust),align)-group.rotation.z)*blend;
  group.scale.set(side*scale,scale,scale);
  const color=pointing?0xb29aff:ELEMENTOS.raised?0xff6c24:main&&!PULSO.bridge?0xffc071:0x79deff;
  lamp.color.setHex(color);
  lamp.intensity+=((pointing?3.5:open?1.9:.1)+ELEMENTOS.raised*3+align*3.2-lamp.intensity)*blend;
  glow.emissive.setHex(color);
  glow.emissiveIntensity=pointing?2.6:open?1.8:.32+align*2+ELEMENTOS.raised*2;
  for(let f=0;f<5;f++){
   const idle=down?1:stopOn&&!main?0:(.04+f*.019)*(1-recoil);
   for(let k=0;k<3;k++){
    const bone=joints[f][k];
    const bend=pointing?(f===1?0:.93):lm?curl(lm,f,k,aspect,down?1:0):idle;
    const curlAmount=Math.max(bend,focus*(k===0?.2:.31));
    const angle=f===0?-.42*curlAmount:.36*(k===0?1:.25)-curlAmount*[1.29,1.43,.98][k];
    bone.rotation.x+=(angle-bone.rotation.x)*blend;
    if(k===0){
     const spread=f===0?-.76*bend:(2.5-f)*(.05-.1*bend);
     bone.rotation.z+=(spread-bone.rotation.z)*blend;
    }
   }
  }
 }

 function draw(dt){
  if(!enabled.checked||state!=='play'||!hands.length)return;
  view.environment=S.environment;
  const w=innerWidth,h=innerHeight;
  lens.left=-w/(2*h);lens.right=-lens.left;
  lens.top=.5;lens.bottom=-.5;lens.updateProjectionMatrix();
  const lead=useCam?(CAL.handSide||1):1;
  for(const hand of hands)pose(hand,hand.side===lead,dt,w,h);
  if(!hands.some(hand=>hand.group.visible))return;
  const clear=R.autoClear;
  try{
   R.autoClear=false;
   R.clearDepth();
   R.render(view,lens);
  }finally{R.autoClear=clear}
 }

 // Llevar la última falange de la cámara ortográfica a píxeles de pantalla.
 const finger=new V(),pixel=new T.Vector2();
 function fingertip(){
  const lead=useCam?(CAL.handSide||1):1;
  const hand=hands.find(h=>h.side===lead);
  if(!enabled.checked||!hand?.group.visible)return null;
  hand.joints[1][2].getWorldPosition(finger);
  return pixel.set(innerWidth*.5+finger.x*innerHeight,(.5-finger.y)*innerHeight);
 }
 return {ready,draw,fingertip,palm:(actor,side,t)=>animate?animate(actor,side,t):(side===1?actor.aR:actor.aL).userData.palm};
})();
