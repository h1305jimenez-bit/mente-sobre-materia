/* Original energy constructs carried by the animated right hand. */
window.createFocusGear = function ({THREE, wrist, onHit, onEquip}) {
  const socket = new THREE.Group();
  socket.position.set(0, 0.086, 0.025);
  wrist.hand.add(socket);
  const metal = new THREE.MeshStandardMaterial({color:0x344448, metalness:0.74, roughness:0.34});
  const amber = new THREE.MeshStandardMaterial({color:0xffdb9b, emissive:0xec9832, emissiveIntensity:0.9, metalness:0.2, roughness:0.3});
  const blue = new THREE.MeshBasicMaterial({color:0x90efeb});
  const wrapMap=new THREE.TextureLoader().load('./assets/tejido.webp');
  wrapMap.encoding=THREE.sRGBEncoding;wrapMap.wrapS=wrapMap.wrapT=THREE.RepeatWrapping;wrapMap.repeat.set(2,3);
  const gripLeather=new THREE.MeshStandardMaterial({map:wrapMap,color:0x3d3129,roughness:.78,bumpMap:wrapMap,bumpScale:.0005});
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.014,.018,.13,16),gripLeather);
  const blade = new THREE.Group();
  blade.add(handle);
  for(const y of [-.066,-.049,.046,.062]){
    const ferrule=new THREE.Mesh(new THREE.CylinderGeometry(.018,.019,.008,18),metal);
    ferrule.position.y=y;blade.add(ferrule);
  }
  const profile = new THREE.Shape();
  profile.moveTo(-.014,.065); profile.lineTo(.023,.065); profile.lineTo(.044,.29);
  profile.quadraticCurveTo(.05,.42,.014,.53); profile.lineTo(-.011,.37); profile.closePath();
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(profile,{depth:.009,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.003,bevelThickness:.003}),amber);
  const steel=new THREE.MeshStandardMaterial({color:0xacb7b7,metalness:.88,roughness:.23,envMapIntensity:.92});
  const bevel=edge.clone();bevel.material=steel;bevel.scale.set(.75,.97,1.2);bevel.position.set(-.0005,.003,.001);
  blade.add(edge,bevel);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(.082,.018,.034),metal);
  guard.position.y=.064;blade.add(guard);
  const disc = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.095,.012,8,48),metal);
  const light = new THREE.Mesh(new THREE.TorusGeometry(.078,.005,8,48),blue);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.026,.023,.019,20),steel);
  hub.rotation.x=Math.PI/2;
  const innerRim=new THREE.Mesh(new THREE.TorusGeometry(.057,.006,8,48),steel);
  disc.add(rim,light,hub,innerRim);
  for(let i=0;i<3;i++){
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.012,.078,.012),metal);
    const a=i*Math.PI*2/3;
    spoke.position.set(.043*Math.sin(a),.043*Math.cos(a),0);spoke.rotation.z=-a;disc.add(spoke);
  }
  socket.add(blade,disc);
  let kind='none', gripped=false, valid=false, cooldown=0, pulse=0;
  let cursor={x:.5,y:.5,roll:0}, anchor={x:.5,y:.5};
  function cancelGrip(){gripped=false;valid=false;}
  function equip(next){
    cancelGrip();kind=next;pulse=0;cooldown=0;
    blade.visible=next==='blade';disc.visible=next==='disc';socket.visible=next!=='none';
    onEquip(next);
  }
  function attack(point=cursor){
    if(kind==='none'||cooldown>0)return;
    onHit(kind,{x:point.x,y:point.y},gripped&&kind==='blade'?{...anchor}:null);
    cooldown=kind==='blade'?.35:.55;pulse=1;
    anchor.x=cursor.x;anchor.y=cursor.y;
  }
  function setGrip(next){
    if(kind==='none'||next===gripped)return;
    if(next){anchor.x=cursor.x;anchor.y=cursor.y;gripped=true;}
    else {if(kind==='disc')attack();gripped=false;}
  }
  function tick(dt,point,playing){
    if(!playing||kind==='none'){cancelGrip();return;}
    cooldown=Math.max(0,cooldown-dt);pulse=Math.max(0,pulse-dt*3.8);
    cursor.x=point?point.x:.5;cursor.y=point?point.y:.5;cursor.roll=point?.roll||0;
    if(!point){cancelGrip();}
    else if(!valid){anchor.x=cursor.x;anchor.y=cursor.y;valid=true;}
    const dx=cursor.x-anchor.x,dy=cursor.y-anchor.y;
    if(gripped&&kind==='blade'&&Math.hypot(dx,dy)>.14)attack();
    const swing=Math.sin(pulse*Math.PI);
    wrist.root.position.set(.12+(cursor.x-.5)*.45,-.18-(cursor.y-.5)*.35,-.49);
    wrist.hand.rotation.set(-.55,-.15,.30-cursor.roll*.7+(kind==='blade'?swing*.5:0));
    wrist.fingers.forEach(finger=>finger.segs.forEach((joint,i)=>{joint.rotation.x=-(i===0?.8:1.1);}));
    socket.rotation.z=.22;
    disc.rotation.set(.85,0,cursor.roll+swing*3.5);
    disc.position.z=-swing*1.4;
    amber.emissiveIntensity=.85+swing*1.4;
  }
  equip('none');
  return {equip,setGrip,tick,cancelGrip,attack};
};
