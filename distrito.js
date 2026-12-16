// Detalle urbano de La avenida. Un lote por material para toda la manzana.
// La planta baja coincide con las paredes de Rapier a 13 m del eje.
function crearDistrito(){
 const T=THREE,block=new T.Group();
 block.name='Distrito de los Arcos';
 streetG.add(block);
 const structure=[],trim=[],lights=[],halos=[],pools=[],signals=[],furniture=[];
 const stone=['#827970','#928777','#755c50'];
 const positions=[],uv=[],indices=[],slices=[];
 const cube=(batch,x,y,z,w,h,d,color)=>batch.push([x,y,z,w,h,d,color]);
 function batch(rows,geometry,material,name){
  const mesh=new T.InstancedMesh(geometry,material,rows.length);
  const matrix=new T.Matrix4();
  for(const [i,[x,y,z,w,h,d,color]] of rows.entries()){
   mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
   mesh.setColorAt(i,col(color));
  }
  mesh.frustumCulled=false;
  mesh.name=name;
  block.add(mesh);
  return mesh;
 }
 const load=file=>new T.TextureLoader().load('./assets/'+file+'.webp');
 const photo=load('fachadas');
 photo.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());
 // Mismo atlas que el fondo de la calle, sin estirar la planta baja hasta
 // las azoteas. Cada franja adicional corresponde a dos pisos habitables.
 function floors(side,z,base,first,tile,seed){
  const start=positions.length/3;
  const bottom=first?0:.356,top=1;
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
   positions.push(13.03*side,base+v*(first?11:7.08),z+side*(u-.5)*12);
   uv.push(u,bottom+v*(top-bottom));
   slices.push(tile,seed);
  }
  indices.push(start,start+1,start+2,start,start+2,start+3);
 }
 for(const s of [-1,1]){
  for(let i=0;i<9;i++){
   const z=-4-i*12,tile=(i+(s<0?1:0))%3,n=1+((i*7+s*2+12)%4);
   const gap=s>0&&i===2;
   const h=11.15+n*7.08;
   floors(s,z,.15,true,tile,11*i+s);
   for(let j=0;j<n;j++)floors(s,z,11.15+7.08*j,false,tile,11*i+s+j+1);
   cube(structure,15.4*s,h*.5,z,4.7,h,11.98,stone[tile]);
   cube(structure,13*s,h,z,.65,.24,11.98,'#42454a');
   cube(structure,15.2*s,h+1.12,z-1.3,3.5,2.2,4,'#3b414b');
   // Jambas, cornisas y dinteles dan espesor al contorno en perspectiva.
   const lower=gap?19.2:0;
   cube(structure,12.96*s,(h+lower)*.5,z+5.93,.36,h-lower,.2,stone[tile]);
   for(let j=0;j<=n;j++){
    const y=11.15+7.08*j;
    if(y>lower)cube(structure,s*12.9,y,z,.48,.18,12,stone[tile]);
   }
   if(gap)continue;
   const canopy=['#424846','#1e3037','#522d26'][(i+(s+1)/2)%3];
   cube(structure,12.46*s,3.82,z,1.24,.16,11.64,canopy);
   cube(structure,11.87*s,3.73,z,.12,.18,11.64,canopy);
   for(const offset of [-3.98,0,3.98]){
    cube(lights,11.99*s,3.63,z+offset,.075,.031,3.36,'#ffce90');
    cube(pools,10.9*s,.168,z+offset,4.6,1,6.2,'#ff9952');
    for(let j=0;j<2;j++){
     const y=4.18+3.25*j;
     cube(trim,s*12.83,y,z+offset,.42,.11,2.59,stone[tile]);
     if(tile===1||j===0){
      cube(trim,s*12.55,y+.78,z+offset,.056,.054,2.61,'#25252c');
      for(let k=-3;k<=3;k++)cube(trim,s*12.55,y+.4,z+offset+.414*k,.03,.76,.026,'#25252c');
     }
    }
   }
   for(const dz of [-5.9,-1.8,1.8,5.9]){
    cube(structure,12.9*s,1.97,z+dz,.33,3.52,.19,stone[tile]);
    cube(structure,12.86*s,.35,z+dz,.45,.41,.3,'#56504d');
   }
   // Bolardos torneados y bandas reflectantes al borde de la acera.
   for(let j=0;j<3;j++){
    const d=z+(j-1)*4;
    if(d>-4||d< -57)continue;
    cube(furniture,8.37*s,.608,d,.072,.86,.072,'#343c43');
    cube(furniture,8.37*s,1.029,d,.081,.082,.081,'#bcc3bf');
    cube(furniture,8.37*s,.243,d,.107,.15,.107,'#313940');
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('slice',new T.Float32BufferAttribute(slices,2));
 geo.setIndex(indices);
 const facade=materialFachadas(photo);
 block.add(new T.Mesh(geo,facade));
 const board=(s,z,text,color)=>{
  const x=11.84*s;
  const tex=ctex(128,512,(g,w,h)=>{
   g.fillStyle='#101923';g.fillRect(0,0,w,h);
   g.strokeStyle=color;g.lineWidth=3;g.strokeRect(7,7,w-14,h-14);
   g.font='bold 76px sans-serif';g.textAlign='center';g.textBaseline='middle';
   g.shadowBlur=18;g.fillStyle=g.shadowColor=color;
   for(let i=0;i<text.length;i++)g.fillText(text[i],64,21+(i+.5)*470/text.length);
  });
  tex.encoding=T.sRGBEncoding;
  cube(structure,x,6.89,z,1.18,4.78,.34,'#1a2127');
  for(const h of [5,8.7])cube(structure,s*12.36,h,z,1.6,.12,.11,'#242b33');
  const sign=new T.Mesh(new T.PlaneGeometry(1.16,4.74),new T.MeshBasicMaterial({map:tex,toneMapped:false}));
  sign.position.set(x,6.89,z+.18);
  block.add(sign);
  cube(halos,x,6.89,z+.23,2.9,7,1,color);
 };
 board(-1,-16.8,'CINE','#ff6945');
 board(1,-19.8,'HOTEL','#73dcff');
 board(-1,-51,'CAFÉ','#ffe0ac');
 // Dos cruces. Los semáforos cuelgan de un cable tensado y proyectan
 // su propio reflejo en la calzada mojada.
 for(const z of [-31,-69]){
  const points=[];
  for(let i=-18;i<=18;i++)points.push(new V(i*.5,6.51+1.1*(i/18)**2,z));
  block.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),36,.024,4),mat('#212833')));
  for(const s of [-1,1]){
   cube(furniture,9*s,3.84,z,.098,7.68,.098,'#323c43');
   const x=4.3*s;
   cube(structure,x,6.15,z,.52,1.33,.38,'#171e26');
   for(let j=-1;j<=1;j++){
    const on=j===(z===-31?1:-1),y=6.15+j*.39;
    const color=z===-31?'#ff4330':'#37ffc5';
    cube(signals,x,y,z+.21,.135,.135,.058,on?color:'#141c1c');
    cube(structure,x,y+.165,z+.27,.33,.038,.21,'#19222a');
    if(on)cube(halos,x,y,z+.31,1.75,1.75,1,color);
   }
  }
 }
 const boxGeo=new T.BoxGeometry(),metal=new T.MeshStandardMaterial({roughness:.56,metalness:.25});
 batch(structure,boxGeo,metal,'Marquesinas');
 const rails=batch(trim,boxGeo,metal,'Balcones');
 batch(furniture,new T.CylinderGeometry(1,1,1,8),metal,'Bolardos');
 const lit=new T.MeshBasicMaterial({toneMapped:false});
 batch(lights,boxGeo,lit,'Luz de los locales');
 batch(signals,new T.SphereGeometry(1,8,6),lit,'Semáforos');
 const glow=opacity=>new T.MeshBasicMaterial({map:glowTex,transparent:true,blending:T.AdditiveBlending,opacity,depthWrite:false,toneMapped:false});
 batch(halos,new T.PlaneGeometry(),glow(.32),'Resplandor de los rótulos');
 batch(pools,new T.PlaneGeometry().rotateX(-Math.PI/2),glow(.38),'Luz en las aceras');
 const pavement=load('acera');
 pavement.wrapS=pavement.wrapT=T.RepeatWrapping;
 pavement.encoding=T.sRGBEncoding;pavement.repeat.set(1,37.56);
 pavement.anisotropy=photo.anisotropy;
 const sidewalk=new T.PlaneGeometry(4,154).rotateX(-Math.PI/2);
 batch([-1,1].map(s=>[s*10.1,.164,-50,1,1,1,'#7f90a6']),sidewalk,
  new T.MeshStandardMaterial({map:pavement,roughness:.39,metalness:.12}),'Acera mojada');

 return function adjust(){
  facade.uniforms.night.value=PULSO.selected==='tormenta'?1:0;
  rails.visible=!$('liteChk').checked;
 };
}

// Los dos trazados comparten el atlas, la luz de los escaparates y la niebla.
function materialFachadas(photo){
 const T=THREE;
 return new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{photo:{value:photo},night:{value:0},pulse:ENERGIA.uniforms.pulse,frontWave:ENERGIA.uniforms.frontWave},
  vertexShader:`
   attribute vec2 slice;
   varying vec2 coord,block;
   varying vec3 world;
   varying float depth;
   void main(){
    coord=uv;block=slice;
    world=(modelMatrix*vec4(position,1.)).xyz;
    vec4 view=modelViewMatrix*vec4(position,1.);
    depth=-view.z;
    gl_Position=projectionMatrix*view;
   }`,
  fragmentShader:`
   uniform sampler2D photo;
   uniform float night;
   uniform vec4 pulse,frontWave;
   varying vec3 world;
   varying vec2 coord,block;
   varying float depth;
   void main(){
    vec2 uv=vec2((block.x+.004+coord.x*.992)/3.,coord.y);
    vec3 c=texture2D(photo,uv).rgb;
    float bay=floor(coord.x*3.);
    float row=step(.35,coord.y)+step(.645,coord.y);
    // La interpolación de la semilla varía unas ulp en triángulos oblicuos.
    float lit=fract(sin(floor(block.y+.5)*36.4+bay*4.7+row*8.31)*194.37);
    vec2 p=vec2(fract(coord.x*3.)-.5,coord.y-(row<.5?.171:row<1.5?.498:.787));
    float windowMask=1.-smoothstep(.91,1.,max(abs(p.x)*3.18,abs(p.y)*9.55));
    float storefront=(1.-smoothstep(.26,.322,coord.y))*smoothstep(.045,.10,coord.y);
    float illumination=max(storefront,step(.61,lit)*windowMask);
    vec3 base=c*mix(vec3(.48,.57,.67),vec3(.23,.33,.48),night);
    vec3 warm=vec3(1.,.68,.35)*(.31+.82*lit);
    base+=illumination*(warm*(c.r+.1));
    vec3 delta=pulse.xyz-world;
    vec3 tint=frontWave.w>=0.?vec3(1.,.47,.14):vec3(.11,.63,1.);
    base+=tint*(.17+c)*pulse.w*2.6/(2.+.19*dot(delta,delta));
    vec3 haze=mix(vec3(.52,.61,.68),vec3(.20,.31,.45),night);
    gl_FragColor=vec4(mix(base,haze,.88*smoothstep(11.,113.,depth)),1.);
   }`
 });
}
