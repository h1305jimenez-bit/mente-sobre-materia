// Planta del barrio en metros. Cada volumen visible tiene el mismo contorno
// para el jugador, los cuerpos de Rapier y la prueba de línea de visión.
const MANZANAS=(()=>{
 const T=THREE,blocks=[],streets=[-40,0,40];
 for(const x of [-20,20])for(const z of [-60,-20])blocks.push({x,z});
 let city;
 function inside(x,z,pad=0){
  return blocks.some(b=>Math.abs(x-b.x)<12+pad&&Math.abs(z-b.z)<12+pad);
 }
 function clearLine(a,b){
  // Intersección de un segmento con las dos franjas de cada edificio.
  for(const c of blocks){
   let enter=0,exit=1;
   for(const axis of ['x','z']){
    const delta=b[axis]-a[axis],mid=c[axis]-a[axis];
    if(Math.abs(delta)<1e-6){
     if(Math.abs(mid)>12){exit=-1;break}
    }else{
     const half=12/Math.abs(delta);
     enter=Math.max(enter,mid/delta-half);
     exit=Math.min(exit,mid/delta+half);
    }
   }
   if(enter<=exit)return false;
  }
  return true;
 }
 function boundaries(add){
  add(0,-.13,-40,52,.13,52,.88);
  for(const {x,z} of blocks){
   add(x,22,z,12,22,12);
   add(x,.02,z,14,.12,14);
  }
  for(const side of [-1,1]){
   add(side*50.5,22,-40,.5,22,51);
   add(0,22,-40+side*50.5,51,22,.5);
  }
  add(0,42.5,-40,52,.4,52);
 }
 function build(road){
  if(city){city.visible=true;return}
  city=new T.Group();city.name='Los Arcos · Ciudad';S.add(city);
  const ground=new T.PlaneGeometry(104,104).rotateX(-Math.PI/2);
  const tex=ground.attributes.uv;
  for(let i=0;i<tex.count;i++)tex.setXY(i,tex.getX(i)*6.5,tex.getY(i)*104/154);
  const floor=new T.Mesh(ground,road);
  floor.position.z=-40;floor.receiveShadow=true;city.add(floor);
  const stoneMap=new T.TextureLoader().load('./assets/acera.webp');
  stoneMap.wrapS=stoneMap.wrapT=T.RepeatWrapping;
  stoneMap.repeat.set(7,7);stoneMap.encoding=T.sRGBEncoding;
  stoneMap.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());
  const walks=new T.InstancedMesh(new T.PlaneGeometry(28,28).rotateX(-Math.PI/2),
   new T.MeshStandardMaterial({map:stoneMap,color:col('#94a5b5'),roughness:.42,metalness:.14}),blocks.length);
  const pools=new T.InstancedMesh(new T.PlaneGeometry(5.8,5.8).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial({map:glowTex,color:col('#ffbc72'),opacity:.46,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false}),blocks.length*4);
  walks.receiveShadow=true;
  let litCorner=0;
  blocks.forEach(({x,z},i)=>walks.setMatrixAt(i,new T.Matrix4().makeTranslation(x,.143,z)));
  city.add(walks,pools);
  const faces=[],uv=[],slice=[],indices=[],solid=[],lit=[];
  const cube=(x,y,z,w,h,d,color,glow=false)=>(glow?lit:solid).push([x,y,z,w,h,d,color]);
  const stone=['#827970','#928777','#755c50','#465467'];
  let seed=0;
  // Los escaparates y las ventanas se agrupan en una sola malla.
  function wall(x,z,nx,nz,count){
   const nxAbs=Math.abs(nx);
   for(let i=0;i<count;i++){
    const along=(i-(count-1)/2)*12;
    const cx=x+nz*along,cz=z-nx*along;
    const tile=(++seed*5+Math.floor(seed/3))%3;
    const floors=2+(seed*7+Math.floor(seed/2))%4;
    let y=.14;
    for(let f=0;f<=floors;f++){
     const h=f?7.08:11,offset=faces.length/3;
     for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      faces.push(cx+nz*(u-.5)*12,y+v*h,cz-nx*(u-.5)*12);
      uv.push(u,f&&!v?.356:v);
      slice.push(tile,seed+f*3);
     }
     indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
     y+=h;
     cube(cx,y,cz,nxAbs?.36:12,.18,nxAbs?12:.36,'#4d5155');
    }
    cube(cx-nx*2.06,y/2,cz-nz*2.06,nxAbs?4:12,y,nxAbs?12:4,stone[tile]);
    cube(cx+nx*.62,3.63,cz+nz*.62,nxAbs?1.3:11.7,.18,nxAbs?11.7:1.3,stone[3]);
    cube(cx+nx*1.18,3.52,cz+nz*1.18,nxAbs?.08:10.8,.06,nxAbs?10.8:.08,seed%3?'#ffce90':'#80e6f5',true);
    for(const d of [-5.91,-2,2,5.91])cube(cx+d*nz,1.8,cz-d*nx,.23,3.6,.23,'#675e58');
   }
  }
  for(const {x,z} of blocks){
   cube(x,.055,z,28,.17,28,'#868889');
   for(const s of [-1,1]){
    wall(x+s*12,z,s,0,2);
    wall(x,z+s*12,0,s,2);
    for(const k of [-1,1]){
     const px=x+s*13.52,pz=z+k*13.52;
     cube(px,2.43,pz,.13,4.7,.13,'#283139');
     cube(px+s*.55,4.79,pz,1.22,.12,.34,'#252c35');
     cube(px+s*.68,4.7,pz,.87,.06,.28,'#fff4ca',true);
     const lamp=glowSprite('#ffdfac',2,.68);
     lamp.position.set(px+s*.68,4.67,pz);city.add(lamp);
     pools.setMatrixAt(litCorner++,new T.Matrix4().makeTranslation(px+s*.68,.15,pz));
    }
   }
  }
  for(const s of [-1,1]){
   wall(50*s,-40,-s,0,9);
   wall(0,-40+50*s,0,-s,9);
  }
  for(const lane of streets)for(const mid of [-20,20]){
   for(let j=-2;j<=2;j++)for(const off of [-.13,.13]){
    cube(lane+off,.011,mid+j*4,.1,.012,2.1,'#efb04d');
    cube(mid+40+j*4,.011,lane-40+off,2.1,.012,.1,'#efb04d');
   }
   for(const side of [-1,1])for(let j=-5;j<=5;j++){
    const d=mid+side*12.8;
    cube(lane+j,.011,d,.46,.012,2.4,'#d8d9d2');
    cube(d+40,.011,lane-40+j,2.4,.012,.46,'#d8d9d2');
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(faces,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('slice',new T.Float32BufferAttribute(slice,2));
  geo.setIndex(indices);
  const atlas=new T.TextureLoader().load('./assets/fachadas.webp');
  atlas.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());
  city.add(new T.Mesh(geo,materialFachadas(atlas)));
  for(const rows of [solid,lit]){
   const material=rows===lit?new T.MeshBasicMaterial():new T.MeshStandardMaterial({roughness:.68});
   const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,rows.length);
   mesh.frustumCulled=false;mesh.receiveShadow=rows===solid;
   rows.forEach(([x,y,z,w,h,d,c],i)=>{
    mesh.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
    mesh.setColorAt(i,col(c));
   });
   city.add(mesh);
  }
  for(const [x,z,turn,name,tint] of [[8,-15,-1,'CINE','#ffbd88'],[-8,-20,1,'METRO','#75d6ff'],
   [12,-32,0,'PLAZA','#96f1cb'],[-13,-48,2,'HOTEL','#ffbd88'],[25,-72,2,'TALLER','#ffd383'],
   [-32,-23,-1,'OESTE','#a4ddff'],[32,-64,1,'ESTE','#a4ddff']]){
   const tex=ctex(512,128,(g,w,h)=>{
    g.fillStyle='#101c25';g.fillRect(0,0,w,h);
    g.strokeStyle=tint;g.lineWidth=5;g.strokeRect(6,6,w-12,h-12);
    g.fillStyle=g.shadowColor=tint;g.shadowBlur=12;
    g.font='bold 72px system-ui';g.textAlign='center';g.fillText(name,w/2,90);
   });
   tex.encoding=T.sRGBEncoding;
   const sign=new T.Mesh(new T.PlaneGeometry(6,1.5),new T.MeshBasicMaterial({map:tex,toneMapped:false}));
   sign.rotation.y=turn*Math.PI/2;
   sign.position.set(x+.27*Math.sin(sign.rotation.y),5,z+.27*Math.cos(sign.rotation.y));city.add(sign);
  }
 }
 return {blocks,build,boundaries,inside,clearLine,hide(){if(city)city.visible=false}};
})();
