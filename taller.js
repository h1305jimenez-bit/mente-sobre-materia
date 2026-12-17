// Utilería de la obra. Los modelos se crean una vez y las copias comparten
// geometrías y materiales. Cada objeto conserva su propio cuerpo de Rapier.
const TALLER=(()=>{
 const T=THREE,templates=new Map();
 const steel=mat('#516472',{roughness:.39,metalness:.62}),ink=mat('#1d2935',{roughness:.52});
 const yellow=mat('#f8a226',{metalness:.23,roughness:.43}),orange=mat('#ef5a21');
 const red=mat('#bc3526',{metalness:.28}),teal=mat('#247f87',{metalness:.31});
 const stripe=mat('#f5edd5'),tire=mat('#202125'),copper=mat('#b96432',{metalness:.49});
 const light=mat('#fff3c9',{emissive:col('#ffde8a'),emissiveIntensity:2.2});
 const blue=mat('#87ffec',{emissive:col('#38ffe1'),emissiveIntensity:1.45});
 let concrete;
 // Unificar las primitivas rígidas de un mismo material. No se combinan
 // ejes de las ruedas, luces animadas ni cuerpos físicos independientes.
 function pack(group){
  const result=new T.Group(),batches=new Map(),v=new V(),normal=new T.Matrix3();
  group.updateMatrixWorld();
  group.traverse(m=>{
   if(!m.isMesh)return;
   const g=m.geometry,a=g.attributes,idx=g.index;
   if(!batches.has(m.material))batches.set(m.material,{p:[],n:[],u:[],i:[]});
   const b=batches.get(m.material),base=b.p.length/3;
   normal.getNormalMatrix(m.matrixWorld);
   for(let j=0;j<a.position.count;j++){
    v.fromBufferAttribute(a.position,j).applyMatrix4(m.matrixWorld);b.p.push(v.x,v.y,v.z);
    v.fromBufferAttribute(a.normal,j).applyNormalMatrix(normal);b.n.push(v.x,v.y,v.z);
    b.u.push(a.uv.getX(j),a.uv.getY(j));
   }
   for(let j=0;j<(idx?idx.count:a.position.count);j++)b.i.push(base+(idx?idx.getX(j):j));
   g.dispose();
  });
  for(const [material,b] of batches){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
   geo.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));
   geo.setAttribute('uv',new T.Float32BufferAttribute(b.u,2));
   geo.setIndex(b.i);
   const m=new T.Mesh(geo,material);
   m.castShadow=m.receiveShadow=true;
   result.add(m);
  }
  return result;
 }
 function part(kind){
  if(!templates.has(kind))templates.set(kind,build(kind));
  return templates.get(kind).clone();
 }
 function build(kind){
  const g=new T.Group();
  const block=(...args)=>{const m=box(...args);g.add(m);return m};
  function drum(r,h,color,x,y,z){
   const m=cyl(r,r,h,color,x,y,z);m.rotation.x=Math.PI/2;g.add(m);return m;
  }
  const sides=[-1,1];
  if(!concrete)concrete=KMAT.bloque();
  switch(kind){
   case 'pilar':
    block(.88,2.31,1.46,concrete);
    for(const sign of sides){
     block(1.16,.22,1.8,teal,0,sign*1.07);
     block(1.09,.065,1.74,steel,0,sign*.93);
     block(.075,1.83,1.52,steel,sign*.418);
     for(const y of [-.7,.7])drum(.045,.04,ink,sign*.305,y,.737);
     for(const y of [-.33,.03,.39])
      block(.39,.094,.025,teal,sign*.152,y,.74).rotation.z=-sign*.62;
    }
    block(.64,.036,.024,blue,0,1.06,.91);
    break;
   case 'tramo':
    block(3.36,.14,1.96,ink,0,.19);
    block(3.29,.34,1.81,steel,0,-.058);
    for(const z of sides){
     for(const y of [-.213,.1])block(3.36,.092,.13,yellow,0,y,z*.924);
     for(let i=0;i<8;i++)
      block(.504,.069,.065,yellow,-1.47+.42*i,-.05,z*.94).rotation.z=i%2?-.63:.63;
     block(3.32,.012,.046,stripe,0,.262,z*.802);
     for(const x of [-1.53,0,1.53])block(.115,.055,.025,light,x,.102,z*.995);
    }
    for(const x of [-1.16,0,1.16])block(.59,.015,.075,yellow,x,.26);
    break;
   case 'estribo':
    block(2.9,2.79,1.96,concrete);
    block(2.9,.09,2,ink,0,1.395);
    for(const x of [-1.22,1.22])block(.23,2.72,.16,steel,x,-.035,.982);
    block(2.9,.238,.02,yellow,0,1.04,.986);
    for(let i=-5;i<=5;i++)block(.14,.25,.025,ink,i*.26,1.04,1.004).rotation.z=-.46;
    block(2.86,.014,.06,stripe,0,1.44,.79);
    block(.48,.09,.06,blue,0,.29,1);
    break;
   case 'maletin':
    block(.89,.44,.5,red);
    block(.92,.054,.52,ink,0,.08);
    block(.38,.053,.07,ink,0,.31);
    for(const s of sides){
     block(.068,.125,.07,steel,s*.16,.272);
     block(.105,.134,.04,stripe,s*.27,.06,.255);
     block(.06,.3,.52,ink,s*.411,-.067);
    }
    break;
   case 'carrete':
    drum(.36,.64,copper,0,0,0);
    for(let i=-4;i<=4;i++)drum(.368,.017,ink,0,0,i*.067);
    for(const s of sides){
     drum(.47,.067,yellow,0,0,s*.339);
     drum(.19,.085,steel,0,0,s*.356);
     drum(.09,.096,ink,0,0,s*.37);
     for(let i=0;i<8;i++)drum(.027,.048,steel,.33*Math.cos(.785*i),.33*Math.sin(.785*i),s*.36);
    }
    break;
   case 'valla':
    block(1.78,.21,.51,concrete,0,-.3);
    block(1.78,.6,.26,orange,0,.1);
    block(1.8,.089,.31,steel,0,.37);
    for(const s of sides){
     block(.22,.12,.45,ink,s*.63,-.36);
     for(let i=-2;i<=2;i++)block(.16,.5,.01,stripe,i*.34,.067,s*.134).rotation.z=-.39;
    }
    break;
   case 'foco':
    block(.71,.095,.52,ink,0,-.405);
    block(.65,.51,.29,yellow,0,.119);
    block(.57,.438,.035,ink,0,.119,.154);
    for(let i=0;i<3;i++)block(.48,.079,.04,light,0,.006+i*.119,.18);
    for(const s of sides)block(.045,.89,.046,steel,s*.36,0,.22);
    block(.76,.064,.06,yellow,0,.429,.22);
    break;
   case 'camion':
    block(2.08,.23,.92,ink,0,.37);
    block(.78,.58,.93,yellow,.62,.653);
    block(.656,.47,.86,mat('#183849',{metalness:.46,roughness:.19}),.556,1.13);
    block(.742,.08,.928,yellow,.556,1.39);
    block(.09,.444,.89,yellow,.31,1.13);
    block(.049,.442,.893,yellow,.847,1.13);
    block(.113,.181,.945,ink,.66,1.17);
    block(.21,.08,1.007,steel,.246,.403);
    block(.054,.17,.59,ink,1.021,.708);
    for(const y of [.65,.705,.76])block(.058,.017,.54,steel,1.023,y);
    block(1.27,.39,.96,orange,-.43,.73);
    for(let i=0;i<5;i++)block(.05,.385,1,yellow,-.915+i*.245,.73);
    block(1.28,.05,1.025,steel,-.43,.928);
    for(const x of [-.86,-.53,-.2]){
     drum(.163,.78,concrete,x,1.008,0);
     drum(.094,.788,ink,x,1.008,0);
    }
    block(.38,.083,.54,steel,.56,1.45);
    block(.175,.127,.34,light,.56,1.53);
    for(const s of sides){
     block(.068,.144,.239,light,1.015,.689,s*.291);
     block(.067,.124,.126,red,-1.055,.62,s*.39);
     block(.12,.064,.06,ink,.47,.824,s*.459);
     block(.25,.042,.024,stripe,.819,.845,s*.47);
     for(const x of [-.77,-.528,-.277,-.039])block(.146,.046,.015,stripe,x,.67,s*.488);
    }
    break;
   case 'rueda':
    drum(.291,.21,tire,0,0,0);drum(.169,.24,steel,0,0,0);
    drum(.082,.25,yellow,0,0,0);
    for(let i=0;i<6;i++)drum(.019,.253,ink,.122*Math.cos(i*Math.PI/3),.122*Math.sin(i*Math.PI/3),0);
    break;
  }
  return pack(g);
 }
 Object.assign(KINDS,{
  pilar:['un pilar',[1.16,2.36,1.8],'#247f87',47],
  tramo:['un tramo',[3.36,.52,1.96],'#f8a226',34],
  maletin:['una caja de herramientas',[.92,.54,.52],'#bc3526',9],
  carrete:['un carrete de cobre',[.94,.94,.82],'#af612b',31],
  valla:['una barrera de obra',[1.8,.84,.51],'#ef5a21',38],
  foco:['un reflector',[.77,.92,.52],'#efb122',7]
 });
 for(const kind of ['pilar','tramo','maletin','carrete','valla','foco'])BUILD[kind]=()=>part(kind);

 function populate(spawn,city){
  const spots=city?[
   ['maletin',3.55,-6.23],['carrete',-3.27,-6.63],['foco',4.85,-7.25],['pelota',-1.86,-2.23],
   ['valla',-4.5,-15.3],['extintor',-3.55,-13.9],['carrete',-6.22,-15.2],['foco',-5.6,-13.7],
   ['valla',5,-30],['maletin',4,-28.9],['carrete',6.28,-30],['extintor',4.9,-28.85],
   ['carrete',-14,-36],['pelota',-15,-36],['valla',-17,-36],['maletin',-17,-37],['foco',-18.65,-36],
   ['maletin',34,-55],['valla',35,-56],['foco',36,-55],['pelota',35,-57],['extintor',34,-56]
  ]:[
   ['maletin',1.21,-3.9],['carrete',-2.26,-4.49],['pelota',-.22,-3.65],
   ['foco',3.78,-6.5],['valla',-3.28,-13.76],['extintor',1.92,-7.2],['carrete',-5.61,-7],
   ['foco',-6.24,-21.4],['maletin',5.17,-15.4],['valla',4.13,-19.3],['extintor',4.45,-18.56]
  ];
  for(const [kind,x,z] of spots){
   const body={sleeping:true,inertia:true,ccd:true};
   if(kind==='pelota')body.colliders=[{kind:'ball',r:.22,friction:.67,restitution:.94}];
   if(kind==='carrete')body.colliders=[{kind:'cylinder',r:.47,half:.405,rotation:{x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2}}];
   const o=spawn(kind,x,kind==='pelota'?.22:undefined,z,{asleep:true},body);
   o.util=true;
   if(kind==='pelota')o.hx=o.hh=o.hz=o.r=.22;
  }
 }
 return {part,populate};
})();
