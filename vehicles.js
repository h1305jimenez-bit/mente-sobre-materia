/* Vehículos realistas para Poderes mentales (Three.js r128).
   Reemplaza CIN.models.carGroup / patrolGroup / busGroup con carrocerías curvas
   (perfil extruido con bisel), arcos de rueda, cabina de vidrio, llantas con rin y sombra de contacto.
   Contrato: el grupo está centrado en su caja (coche 1.9 x 1.4 x 4.2, frente hacia +Z, piso en y=-0.70);
   la patrulla conserva g.userData.lb = [spriteRojo, spriteAzul]. */
(function(){
window.upgradeVehicles = function(CIN, deps){
 const {THREE, col, mat, box, glowSprite, ctex} = deps;
 const G = {};      // geometrías compartidas
 const M = {};      // materiales compartidos
 const GROUND = -0.70;

 function extrudeX(shape, width, bevel){
  const geo = new THREE.ExtrudeGeometry(shape, {depth: width - 2*bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel*0.7, bevelSegments: 4, curveSegments: 14, steps: 1});
  geo.translate(0, 0, -(width - 2*bevel)/2);
  geo.rotateY(-Math.PI/2);          // X del perfil -> Z del mundo (frente)
  geo.computeVertexNormals();
  return geo;
 }
 const P = pts => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for(let i=1;i<pts.length;i++) s.lineTo(pts[i][0], pts[i][1]); return s; };

 // ---------- perfil del sedán (z, y)
 function sedanBodyShape(L, wz, wr){
  const h = L/2, s = new THREE.Shape(), yb = -0.50;
  s.moveTo(-h+0.04, yb);
  s.lineTo(-h-0.02, -0.12);
  s.quadraticCurveTo(-h-0.01, 0.10, -h+0.16, 0.15);
  s.lineTo(-h+0.80, 0.21);                        // tapa del maletero
  s.lineTo(0.95, 0.22);                           // cintura
  s.quadraticCurveTo(1.55, 0.16, h-0.12, 0.05);   // cofre
  s.quadraticCurveTo(h+0.02, 0.0, h+0.02, -0.16); // nariz
  s.lineTo(h-0.02, yb);
  for(const zc of [wz, -wz]){
   s.lineTo(zc + wr*Math.cos(0.30), yb);
   s.absarc(zc, -0.37, wr, -0.30, Math.PI+0.30, false);
  }
  s.lineTo(-h+0.04, yb);
  return s;
 }
 function sedanCabinShape(){
  return P([[-1.30,0.19],[-0.98,0.60],[-0.80,0.655],[0.10,0.665],[0.28,0.63],[0.98,0.21]]);
 }
 function roofShape(){
  return P([[-0.86,0.615],[0.16,0.625],[0.20,0.675],[-0.84,0.668]]);
 }

 function shadowTex(){
  if(M.shadowTex) return M.shadowTex;
  M.shadowTex = ctex(128, 128, (g, w, h) => {
   const gr = g.createRadialGradient(w/2, h/2, 4, w/2, h/2, w/2);
   gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
   g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  return M.shadowTex;
 }
 function contactShadow(w, d){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({map: shadowTex(), transparent: true, depthWrite: false}));
  m.name = 'contactShadow';
  m.rotation.x = -Math.PI/2; m.position.y = GROUND + 0.012; m.renderOrder = -1;
  return m;
 }

 function mats(){
  if(M.ok) return M;
  M.ok = 1;
  M.glass = mat('#0b1119', {roughness: 0.05, metalness: 0.3, envMapIntensity: 1.8});
  M.trim = mat('#121317', {roughness: 0.6, metalness: 0.1});
  M.plastic = mat('#1c1d21', {roughness: 0.75, metalness: 0.05});
  M.chrome = mat('#c9d0d8', {roughness: 0.14, metalness: 0.9, envMapIntensity: 1.4});
  M.tire = mat('#16171a', {roughness: 0.88, metalness: 0});
  M.rim = mat('#aeb5bf', {roughness: 0.25, metalness: 0.8, envMapIntensity: 1.3});
  M.rimDark = mat('#2a2d33', {roughness: 0.4, metalness: 0.6});
  M.head = new THREE.MeshBasicMaterial({color: col('#fff4dc')});
  M.tail = new THREE.MeshBasicMaterial({color: col('#c2160f')});
  const plate=ctex(256,64,(ctx,w,h)=>{
   ctx.fillStyle='#e2e0d1';ctx.fillRect(0,0,w,h);
   ctx.fillStyle='#315675';ctx.fillRect(0,0,22,h);
   ctx.fillStyle='#20262c';ctx.font='bold 48px monospace';
   ctx.fillText('AV  204',34,50);
   ctx.strokeStyle='#2d3337';ctx.lineWidth=6;ctx.strokeRect(0,0,w,h);
  });
  M.plate = new THREE.MeshStandardMaterial({map:plate,roughness:.46});
  M.seam = mat('#0a0a0c', {roughness: 0.9});
  M.under = mat('#0d0e10', {roughness: 0.95});
  return M;
 }
 const paintCache = {};
 function paint(c){
  if(paintCache[c])return paintCache[c];
  const finish=mat(c,{roughness:.22,metalness:.45,envMapIntensity:1.25});
  // El canal verde deja marcas finas en el barniz. El vehículo clásico
  // también se construye con este archivo y puede omitir el mapa.
  if(deps.desgaste){
   finish.roughnessMap=deps.desgaste;
   finish.roughness=.4;
  }
  return paintCache[c]=finish;
 }

 // Las cuatro ruedas son rígidas respecto al chasis. Reutilizar una malla
 // por material y modelo también en las pasadas de sombras y reflejos.
 function wheels(r, w, track, y, front, rear){
  const key = [r,w,track,y,front,rear].join('_');
  if(G[key]) return G[key].clone();
  const axle = (radius, width)=>new THREE.CylinderGeometry(radius,radius,width,28).rotateZ(Math.PI/2);
  const tire = axle(r,w);
  const side = new THREE.TorusGeometry(r*.86,r*.14,8,28).rotateY(Math.PI/2);
  const rim = axle(r*.64,w*.06);
  const hub = axle(r*.16,w*.13);
  const spoke = new THREE.BoxGeometry(w*.055,r*.95,r*.13);
  const batches = new Map();
  function addPart(geo, material, x, z, angle=0){
   if(!batches.has(material)) batches.set(material,{positions:[],normals:[],indices:[]});
   const {positions,normals,indices}=batches.get(material);
   const part=geo.clone().rotateX(angle).translate(x,y,z);
   const offset=positions.length/3;
   positions.push(...part.attributes.position.array);
   normals.push(...part.attributes.normal.array);
   for(const i of part.index.array) indices.push(offset+i);
  }
  for(const s of [-1,1]) for(const z of [front,rear]){
   const x=s*track, face=x+s*w*.52;
   addPart(tire,M.tire,x,z);
   for(const edge of [-1,1]) addPart(side,M.tire,x+edge*w*.42,z);
   // La cara del rin tiene que quedar por fuera de la tapa del neumático.
   addPart(rim,M.rimDark,face,z);
   addPart(hub,M.rim,face+s*w*.045,z);
   for(let i=0;i<5;i++) addPart(spoke,M.rim,face+s*w*.05,z,i*Math.PI/5);
  }
  const group = G[key] = new THREE.Group();
  for(const [material,{positions,normals,indices}] of batches){
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
   geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
   geometry.setIndex(indices);
   group.add(new THREE.Mesh(geometry,material));
  }
  return group.clone();
 }

 // Vidrio laminado. Las líneas permanecen adheridas al plano inclinado.
 function crackedGlass(){
  if(!M.crack){
   const map=ctex(768,384,ctx=>{
    ctx.strokeStyle='#cae6f5';ctx.lineJoin='round';
    for(const [x,y,r] of [[476,180,1],[142,319,.48]]){
     const rays=18;
     for(let i=0;i<rays;i++){
      const a=i*Math.PI*2/rays+Math.random()*.19;
      ctx.lineWidth=r*(.8+Math.random()*1.7);
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=1;j<14;j++){
       const d=r*Math.pow(j,1.66)*5;
       const px=x+d*Math.cos(a)+r*(Math.random()-.5)*12;
       const py=y+d*Math.sin(a)+r*(Math.random()-.5)*12;
       ctx.lineTo(px,py);
       if(Math.random()<.38){
        ctx.lineTo(px-d*.32*Math.sin(a),py+d*.32*Math.cos(a));
        ctx.moveTo(px,py);
       }
      }
      ctx.stroke();
     }
    }
   });
   M.crack=new THREE.MeshBasicMaterial({map,transparent:true,opacity:.83,depthWrite:false});
   G.crack=new THREE.PlaneGeometry(1.49,.79);
  }
  const mesh=new THREE.Mesh(G.crack,M.crack);
  mesh.position.set(0,.462,.65);
  mesh.rotation.x=-Math.atan2(.70,.42);
  mesh.name='Parabrisas agrietado';
  mesh.visible=false;
  return mesh;
 }

 function sedan(color, opts){
  opts = opts || {};
  mats();
  const W = 1.9, L = 4.2, wz = 1.34, wr = 0.44;
  if(!G.body){
   G.body = extrudeX(sedanBodyShape(L, wz, wr), W, 0.09);
   G.cabin = extrudeX(sedanCabinShape(), W*0.84, 0.05);
   G.roof = extrudeX(roofShape(), W*0.84 + 0.02, 0.03);
   G.pillar = new THREE.BoxGeometry(0.05, 0.47, 0.09);
  }
  const g = new THREE.Group(), pm = paint(color);
  const body = new THREE.Mesh(G.body, pm); body.castShadow = body.receiveShadow = true; g.add(body);
  const cab = new THREE.Mesh(G.cabin, M.glass); cab.castShadow = true; g.add(cab);
  g.add(crackedGlass());
  const roof = new THREE.Mesh(G.roof, pm); roof.castShadow = true; g.add(roof);
  // pilares B pintados y molduras de ventana
  for(const s of [-1, 1]){
   const b = new THREE.Mesh(G.pillar, M.trim); b.position.set(s*W*0.425, 0.42, -0.30); g.add(b);
   g.add(box(0.012, 0.025, 2.2, M.trim, s*W*0.425, 0.22, -0.15));
   // líneas de puertas y manijas
   for(const z of [0.95, -0.30, -1.30]) g.add(box(0.006, 0.52, 0.012, M.seam, s*(W/2+0.005), -0.08, z));
   for(const z of [0.55, -0.75]) g.add(box(0.03, 0.035, 0.16, M.chrome, s*(W/2+0.012), 0.08, z));
   // espejos
   const mir = box(0.16, 0.1, 0.07, pm, s*(W/2+0.06), 0.27, 0.82); g.add(mir);
   g.add(box(0.005, 0.07, 0.11, M.glass, s*(W/2+0.142), 0.27, 0.82));
   // faldón inferior
   g.add(box(0.04, 0.09, 2.0, M.plastic, s*(W/2-0.02), -0.47, 0));
  }
  // defensas, parrilla, luces
  g.add(box(W*0.97, 0.16, 0.12, opts.bumper || M.plastic, 0, -0.36, L/2+0.03));
  g.add(box(W*0.97, 0.16, 0.12, opts.bumper || M.plastic, 0, -0.36, -L/2-0.04));
  // El bisel de la carrocería sobresale del perfil nominal.
  const nose = L/2 + 0.091;
  g.add(box(0.79, 0.19, 0.044, M.trim, 0, -0.136, nose));
  for(let i=0;i<3;i++) g.add(box(0.75, 0.011, 0.018, M.chrome, 0, -0.2+i*0.062, nose+0.023));
  g.add(box(0.47, 0.105, 0.02, M.plate, 0, -0.33, nose+0.013), box(0.47, 0.105, 0.02, M.plate, 0, -0.18, -nose));
  for(const s of [-1, 1]){
   const housing = box(0.43, 0.145, 0.08, M.rimDark, s*0.635, -0.095, nose-0.018);
   housing.rotation.y = s*0.09;
   const hl = box(0.37, 0.071, 0.025, M.head, 0, 0.012, 0.043);
   const glare = glowSprite('#ffe9c4', 1.32, 0.65);
   glare.position.z=0.06;
   hl.add(glare);
   housing.add(hl);
   g.add(housing);
   const tl = box(0.4, 0.09, 0.06, M.tail, s*0.6, 0.02, -nose+0.032);
   const red = glowSprite('#ff3623', 0.78, 0.48);
   red.position.z=-0.07;
   tl.add(red);
   g.add(tl);
  }
  // piso y llantas
  g.add(box(W*0.9, 0.08, L*0.9, M.under, 0, -0.5, 0));
  g.add(wheels(0.335, 0.23, W/2-0.16, GROUND+0.335, wz, -wz));
  g.add(contactShadow(W*1.25, L*1.12));
  return g;
 }

 const PAINT = ['#9ea3aa','#1a1c21','#5e1416','#1c2f52','#d8d6cf','#26392d','#6b6f75','#3d2b24','#7d6a4c'];
 function carGroup(o){
  const taxi = o && o.taxi;
  const g = sedan(taxi ? '#d9a514' : PAINT[Math.floor(Math.random()*PAINT.length)]);
  if(taxi){
   const sign = box(0.5, 0.14, 0.22, new THREE.MeshBasicMaterial({color: col('#fff0b0')}), 0, 0.75, -0.35);
   sign.add(glowSprite('#ffd870', 0.7, 0.35)); g.add(sign, box(0.52, 0.04, 0.24, M.trim, 0, 0.68, -0.35));
   for(const s of [-1, 1]) g.add(box(0.006, 0.1, 1.6, M.trim, s*(0.95+0.004), -0.02, -0.2));
  }
  g.rotation.y = 0;
  return g;
 }

 let doorTex = null;
 function policeDoorTex(){
  if(doorTex) return doorTex;
  doorTex = ctex(512, 128, (g, w, h) => {
   g.fillStyle = '#f2f3f5'; g.fillRect(0, 0, w, h);
   g.fillStyle = '#16243f'; g.fillRect(0, h*0.62, w, h*0.14);
   g.fillStyle = '#16243f'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
   g.fillText('POLICÍA', w/2, h*0.34);
   g.font = 'bold 22px Arial, sans-serif'; g.fillStyle = '#ffffff'; g.fillText('UNIDAD 07  ·  911', w/2, h*0.69);
  });
  doorTex.encoding = THREE.sRGBEncoding;
  return doorTex;
 }
 function patrolGroup(){
  mats();
  const g = sedan('#eef0f2', {bumper: M.trim});
  const blk = paint('#121418');
  // cofre y cajuela negros (livery bicolor)
  g.add(box(1.72, 0.012, 1.05, blk, 0, 0.17, 1.55));
  // paneles de puertas con rótulo
  const dm = new THREE.MeshStandardMaterial({map: policeDoorTex(), roughness: 0.3, metalness: 0.2});
  for(const s of [-1, 1]){
   const p = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.42), dm);
   p.position.set(s*(0.95+0.012), -0.12, -0.15); p.rotation.y = s*Math.PI/2; g.add(p);
  }
  // defensa de empuje
  g.add(box(1.1, 0.06, 0.07, M.trim, 0, -0.12, 2.27), box(1.1, 0.06, 0.07, M.trim, 0, -0.32, 2.27));
  for(const x of [-0.45, 0.45]) g.add(box(0.07, 0.36, 0.1, M.trim, x, -0.24, 2.22));
  // torreta
  g.add(box(1.2, 0.06, 0.3, M.trim, 0, 0.71, -0.35));
  const r = box(0.5, 0.1, 0.24, new THREE.MeshBasicMaterial({color: col('#ff1e2c')}), -0.31, 0.78, -0.35);
  const b = box(0.5, 0.1, 0.24, new THREE.MeshBasicMaterial({color: col('#2456ff')}), 0.31, 0.78, -0.35);
  const rs = glowSprite('#ff2030', 3.6, 1), bs = glowSprite('#3068ff', 3.6, 1);
  r.add(rs); b.add(bs); g.add(r, b, box(0.12, 0.1, 0.25, M.chrome, 0, 0.78, -0.35));
  // antena
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4), M.trim); ant.position.set(0.3, 0.95, -1.0); g.add(ant);
  g.userData.lb = [rs, bs];
  return g;
 }

 function busGroup(){
  mats();
  const W = 2.5, H = 2.9, L = 10, y0 = -H/2 + 0.32;
  const c = ['#b8322b', '#2a5596', '#c98e20'][Math.floor(Math.random()*3)];
  const pm = paint(c), white = paint('#e6e7ea');
  if(!G.bus){
   const s = new THREE.Shape(), h = L/2, top = H/2 - 0.05;
   s.moveTo(-h, y0);
   s.lineTo(-h, top - 0.25); s.quadraticCurveTo(-h, top, -h + 0.3, top);
   s.lineTo(h - 0.45, top); s.quadraticCurveTo(h - 0.02, top, h, top - 0.4);
   s.lineTo(h + 0.05, y0 + 0.2); s.quadraticCurveTo(h + 0.05, y0, h - 0.15, y0);
   for(const zc of [h - 1.9, -h + 2.1]){ s.lineTo(zc + 0.6, y0); s.absarc(zc, y0 + 0.08, 0.6, -0.13, Math.PI + 0.13, false); }
   s.lineTo(-h, y0);
   G.bus = extrudeX(s, W, 0.08);
   G.busWin = new THREE.BoxGeometry(0.02, 0.95, 1.35);
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(G.bus, white); body.castShadow = body.receiveShadow = true; g.add(body);
  // franja de color inferior y techo
  for(const s of [-1, 1]){
   g.add(box(0.012, 0.55, L*0.97, pm, s*(W/2+0.003), y0 + 0.75, 0));
   for(let i=0;i<6;i++){
    const wv = new THREE.Mesh(G.busWin, M.glass); wv.position.set(s*(W/2+0.006), 0.52, -3.9 + i*1.5); g.add(wv);
   }
   g.add(box(0.014, 0.04, L*0.9, M.trim, s*(W/2+0.008), 1.02, -0.3));
  }
  // parabrisas, letrero de ruta y luces
  g.add(box(W*0.9, 1.3, 0.04, M.glass, 0, 0.35, L/2+0.04));
  const sign = box(W*0.7, 0.22, 0.03, new THREE.MeshBasicMaterial({color: col('#ffb43c')}), 0, 1.18, L/2+0.02);
  sign.add(glowSprite('#ffb43c', 1.4, 0.3)); g.add(sign);
  g.add(box(W*0.95, 0.24, 0.12, M.plastic, 0, y0 + 0.1, L/2+0.08), box(W*0.95, 0.24, 0.12, M.plastic, 0, y0 + 0.1, -L/2-0.06));
  for(const s of [-1, 1]){
   const hl = box(0.3, 0.14, 0.04, M.head, s*0.95, y0 + 0.45, L/2+0.06); hl.add(glowSprite('#ffe9b8', 0.9, 0.4)); g.add(hl);
   const tl = box(0.22, 0.3, 0.04, M.tail, s*1.05, y0 + 0.6, -L/2-0.04); tl.add(glowSprite('#ff2a1c', 0.6, 0.35)); g.add(tl);
  }
  g.add(box(W*0.6, 0.18, L*0.6, M.trim, 0, H/2 + 0.02, -0.5)); // equipo de A/C
  g.add(wheels(0.5, 0.3, W/2-0.2, -H/2+0.5, L/2-1.9, -L/2+2.1));
  const sh = contactShadow(W*1.3, L*1.05); sh.position.y = -H/2 + 0.012; g.add(sh);
  return g;
 }

 CIN.models.carGroup = carGroup;
 CIN.models.patrolGroup = patrolGroup;
 CIN.models.busGroup = busGroup;
};
})();
