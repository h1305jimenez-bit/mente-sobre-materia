/* Shared Cinematic Realism 3D Engine for Poderes Mentales (Three.js r128)
 * Supplies:
 * - Graceful PBR .webp asset loading (asphalt_04, terrazzo_tiles, oak_veneer_01, 3-building fachadas.webp)
 * - Procedural PMREM HDR-like environment maps (outdoor golden-hour dusk + interior neoclassical bank)
 * - Upgraded sky dome, per-mode lighting moods, dynamic practical lights & volumetric light shafts
 * - Upgraded Rooftop, Bank (Banco Aurora), Streets & Destructible Towers
 * - Sculpted cinematic Rivals, Police/Robbers, Vehicles, Weapons & Props
 * - Unified Lite Mode scaling that preserves visual cohesion
 */
(function(){
'use strict';

const ASSET_PATHS = {
 asphaltColor: './assets/asphalt_04-color.webp',
 asphaltNormal: './assets/asphalt_04-normal.webp',
 terrazzoColor: './assets/terrazzo_tiles-color.webp',
 oakColor: './assets/oak_veneer_01-color.webp',
 fachadas: './assets/fachadas.webp',
 avenida: './assets/avenida.webp'
};

function createCinematic(ctx){
 const {
  THREE, R, S, cam, col, mat, box, cyl, sph, ctex, speck, stains, shade,
  tmat, woodDraw, metalDraw, concDraw, glowTex, glowSprite, fans, blinkers,
  sun, fill, hemi, amb, dust
 } = ctx;

 const maxAniso = Math.min(8, R.capabilities.getMaxAnisotropy ? R.capabilities.getMaxAnisotropy() : 4);
 let currentAniso = maxAniso;
 let isLite = false;
 let currentArena = 'rooftop';
 let skyMesh = null;

 // Dynamic practical lights & volumetric meshes toggled/scaled by mood and lite mode
 const practicalLights = [];
 const volumetricMeshes = [];
 const streetCones = [];
 const bankBeams = [];
 const allManagedTex = [];

 // Dynamic gameplay-reactive lights
 const rivalLight = new THREE.PointLight(col('#ff8844'), 0, 14, 1.8);
 rivalLight.position.set(0, 2, -15);
 S.add(rivalLight);

 const sirenLight = new THREE.PointLight(col('#3366ff'), 0, 24, 1.8);
 sirenLight.position.set(0, 2.5, -20);
 S.add(sirenLight);

 // ================= PMREM Environment Maps (Outdoor Dusk + Bank Interior)
 const portrait=createPortraitHeads(THREE);
 let cast=0;
 // Use a filtered photograph. Until it decodes the practical lights alone light the room.
 new THREE.TextureLoader().load('./assets/cielo-avenida.webp', panorama=>{
   panorama.encoding=THREE.sRGBEncoding;
   const generator=new THREE.PMREMGenerator(R);
   const filtered=generator.fromEquirectangular(panorama);
   S.environment=filtered.texture;generator.dispose();panorama.dispose();
 });

 // ================= Upgraded Photorealistic Sky Dome
 function installSkyDome(){
  const skyGeo = new THREE.SphereGeometry(320, 40, 22);
  const skyMat = new THREE.ShaderMaterial({
   side: THREE.BackSide,
   depthWrite: false,
   fog: false,
   uniforms: {
    uTime: { value: 0 },
    uTop: { value: new THREE.Color(0.06, 0.08, 0.22) },
    uMid: { value: new THREE.Color(0.84, 0.37, 0.28) },
    uLow: { value: new THREE.Color(1.0, 0.68, 0.40) },
    uHaze: { value: new THREE.Color(0.30, 0.22, 0.34) },
    uSunDir: { value: new THREE.Vector3(-0.18, 0.095, -0.979).normalize() }
   },
   vertexShader:
    'varying vec3 vDir;void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:
    'varying vec3 vDir;uniform float uTime;uniform vec3 uTop,uMid,uLow,uHaze,uSunDir;'+
    'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}'+
    'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}'+
    'float fb(vec2 p){float v=0.,a=.5;mat2 m=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){v+=a*ns(p);p=m*p*2.04;a*=.5;}return v;}'+
    'void main(){'+
    ' vec3 d=normalize(vDir);float h=d.y;'+
    ' vec3 c=h>.05?mix(uMid,uTop,pow(clamp((h-.05)*1.9,0.,1.),.68)):mix(uLow,uMid,clamp(h/.05,0.,1.));'+
    ' if(h<0.) c=mix(uLow*.75,uHaze*.45,clamp(-h*4.5,0.,1.));'+
    ' float sd=max(dot(d,uSunDir),0.);'+
    ' float sunDisc=smoothstep(.9991,.9997,sd);'+
    ' vec3 sunGlow=vec3(1.,.74,.44)*(pow(sd,220.)*2.6+pow(sd,22.)*.42+pow(sd,4.5)*.14);'+
    ' c+=sunGlow+vec3(1.4,1.18,.88)*sunDisc*2.2;'+
    ' if(h>.01){'+
    '  vec2 uv=d.xz/(h+.14)*1.35+vec2(uTime*.0035,uTime*.0015);'+
    '  float n1=fb(uv*vec2(.55,1.5)+vec2(2.1,1.4));'+
    '  float n2=fb(uv*vec2(1.1,2.4)-vec2(uTime*.002,3.7));'+
    '  float cl=smoothstep(.46,.82,n1*.68+n2*.32);'+
    '  vec3 cloudDark=mix(vec3(.20,.16,.28),vec3(.11,.10,.20),clamp(h*2.2,0.,1.));'+
    '  vec3 cloudLit=vec3(1.,.64,.42)+vec3(.55,.32,.14)*pow(sd,5.);'+
    '  vec3 cc=mix(cloudDark,cloudLit,clamp((1.-n1)*.75+pow(sd,3.)*.65,0.,1.));'+
    '  c=mix(c,cc,cl*smoothstep(.01,.14,h)*.86);'+
    ' }'+
    ' float horizHaze=exp(-abs(h)*11.);'+
    ' c=mix(c,mix(uHaze,uLow,.45+pow(sd,3.)*.45),horizHaze*.52);'+
    ' if(h>.28){vec2 st=floor(d.xz/(h+.05)*190.);float star=step(.9965,hs(st))*smoothstep(.28,.65,h);c+=vec3(.78,.86,1.)*star*.55;}'+
    ' gl_FragColor=vec4(c,1.);}'
  });
  skyMesh = new THREE.Mesh(skyGeo, skyMat);
  S.add(skyMesh);
  return skyMesh;
 }

 // ================= PBR Asset Manager (.webp textures with graceful fallback)
 const texLoader = new THREE.TextureLoader();
 const imgLoader = new THREE.ImageLoader();
 imgLoader.setCrossOrigin('anonymous');

 const assets = {
  asphaltColor: null,
  asphaltNormal: null,
  terrazzoColor: null,
  oakColor: null,
  oakImage: null,
  fachadas: null, // array of 3 { map, emissiveMap, roughnessMap, bumpMap }
  wetRoughMap: null
 };

 const registries = {
  asphalt: [],
  asphaltNormalOnly: [],
  terrazzo: [],
  oak: [],
  oakCrate: [],
  buildings: []
 };

 function tuneTex(t, isColor, repX, repY, clamp){
  if(!t) return t;
  t.encoding = isColor ? THREE.sRGBEncoding : THREE.LinearEncoding;
  t.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if(repX !== undefined && repY !== undefined) t.repeat.set(repX, repY);
  t.anisotropy = currentAniso;
  t.needsUpdate = true;
  allManagedTex.push(t);
  return t;
 }

 // Procedural damp/wetness roughness map for realistic urban road specular variation
 function getWetRoughnessMap(){
  if(assets.wetRoughMap) return assets.wetRoughMap;
  const t = ctex(512, 512, (g, w, h)=>{
   g.fillStyle = '#c8c8c8'; // dry matte asphalt ~0.78 roughness
   g.fillRect(0, 0, w, h);
   // Subtle wheel tracks slightly smoother
   g.fillStyle = 'rgba(130,130,130,.35)';
   g.fillRect(w*.14, 0, w*.18, h);
   g.fillRect(w*.68, 0, w*.18, h);
   // Damp specular patches catching sunset & streetlights
   for(let i=0;i<16;i++){
    const x = Math.random()*w, y = Math.random()*h;
    const rx = 28 + Math.random()*78, ry = 40 + Math.random()*110;
    const gr = g.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    gr.addColorStop(0, 'rgba(34,34,34,.85)');
    gr.addColorStop(0.55, 'rgba(72,72,72,.5)');
    gr.addColorStop(1, 'rgba(200,200,200,0)');
    g.save();
    g.translate(x, y);
    g.scale(1, ry/rx);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, rx, 0, Math.PI*2);
    g.fill();
    g.restore();
   }
   speck(g, w, h, 3000, ['#a0a0a0','#dcdcdc','#8a8a8a'], 1.5);
  });
  tuneTex(t, false, 2, 14, false);
  assets.wetRoughMap = t;
  return t;
 }

 // Build composited crate texture from real oak_veneer_01-color.webp image
 function buildOakCrateTex(img, tintHex){
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, 512, 512);
  if(tintHex){
   g.globalCompositeOperation = 'multiply';
   g.fillStyle = tintHex;
   g.fillRect(0, 0, 512, 512);
   g.globalCompositeOperation = 'source-over';
  }
  const w = 512, h = 512, ph = h/5;
  for(let k=0;k<5;k++){
   const y = k*ph;
   g.fillStyle = 'rgba(18,10,4,.58)';
   g.fillRect(0, y, w, 3);
   g.fillStyle = 'rgba(255,235,205,.12)';
   g.fillRect(0, y+3, w, 2);
  }
  // Outer crate framing & diagonal brace using offset oak slices
  const fw = w*0.1;
  g.save();
  g.globalAlpha = 0.92;
  g.drawImage(img, 0, 0, 512, 512, 0, 0, w, fw);
  g.drawImage(img, 0, 0, 512, 512, 0, h-fw, w, fw);
  g.drawImage(img, 0, 0, 512, 512, 0, 0, fw, h);
  g.drawImage(img, 0, 0, 512, 512, w-fw, 0, fw, h);
  g.restore();
  g.fillStyle = 'rgba(22,12,4,.24)';
  for(const r of [[0,0,w,fw],[0,h-fw,w,fw],[0,0,fw,h],[w-fw,0,fw,h]]) g.fillRect(...r);
  g.strokeStyle = 'rgba(15,8,2,.72)';
  g.lineWidth = 4;
  g.strokeRect(fw, fw, w-2*fw, h-2*fw);
  g.strokeRect(2, 2, w-4, h-4);
  // Diagonal brace
  g.save();
  g.translate(w/2, h/2);
  g.rotate(Math.atan2(h, w));
  g.fillStyle = 'rgba(40,22,10,.34)';
  g.fillRect(-w*0.58, -fw*0.48, w*1.16, fw*0.96);
  g.strokeStyle = 'rgba(16,8,3,.65)';
  g.lineWidth = 3;
  g.strokeRect(-w*0.58, -fw*0.48, w*1.16, fw*0.96);
  g.restore();
  // Corner iron bolts
  g.fillStyle = '#26282c';
  for(const [x,y] of [[.05,.05],[.95,.05],[.05,.95],[.95,.95],[.5,.05],[.5,.95],[.05,.5],[.95,.5]]){
   g.beginPath(); g.arc(x*w, y*h, 5, 0, Math.PI*2); g.fill();
   g.fillStyle = 'rgba(255,255,255,.35)';
   g.beginPath(); g.arc(x*w-1.5, y*h-1.5, 1.6, 0, Math.PI*2); g.fill();
   g.fillStyle = '#26282c';
  }
  stains(g, w, h, 4, 'rgba(20,14,8,.22)', 75);
  const map = new THREE.CanvasTexture(c);
  tuneTex(map, true, 1, 1, false);
  const bump = new THREE.CanvasTexture(c);
  tuneTex(bump, false, 1, 1, false);
  return { map, bump };
 }

 // Slice ./assets/fachadas.webp (3 different full buildings side by side) into 3 PBR building packs
 function sliceFachadas(img){
  const W = img.naturalWidth || img.width;
  const H = img.naturalHeight || img.height;
  if(!W || !H) return null;
  const sw = W / 3;
  const pad = Math.round(sw * 0.012);
  const packs = [];
  const cw = 512, ch = 1024;

  for(let k=0;k<3;k++){
   const c = document.createElement('canvas');
   c.width = cw; c.height = ch;
   const g = c.getContext('2d');
   g.drawImage(img, k*sw + pad, 0, sw - pad*2, H, 0, 0, cw, ch);

   // Subtle twilight architectural depth grading at base/top
   const grad = g.createLinearGradient(0, 0, 0, ch);
   grad.addColorStop(0, 'rgba(18,16,28,.12)');
   grad.addColorStop(0.78, 'rgba(0,0,0,0)');
   grad.addColorStop(1, 'rgba(12,10,16,.28)');
   g.fillStyle = grad;
   g.fillRect(0, 0, cw, ch);

   // Derive emissive window map & glass/masonry roughness map
   const ec = document.createElement('canvas');
   ec.width = 256; ec.height = 512;
   const eg = ec.getContext('2d');
   eg.fillStyle = '#000';
   eg.fillRect(0, 0, 256, 512);

   const rc = document.createElement('canvas');
   rc.width = 256; rc.height = 512;
   const rg = rc.getContext('2d');
   rg.fillStyle = '#d4d4d4'; // default matte stone/brick
   rg.fillRect(0, 0, 256, 512);

   let analyzed = false;
   try {
    const sc = document.createElement('canvas');
    sc.width = 256; sc.height = 512;
    const sg = sc.getContext('2d');
    sg.drawImage(c, 0, 0, 256, 512);
    const src = sg.getImageData(0, 0, 256, 512).data;
    const emiData = eg.createImageData(256, 512);
    const roughData = rg.createImageData(256, 512);

    // Deterministic room grid mask so ~36% of window cells glow warmly at sunset/dusk
    const cols = 8 + k*2, rows = 20 + k*2;
    const cellLit = [];
    for(let ry=0;ry<rows;ry++){
     for(let rx=0;rx<cols;rx++){
      const hsh = Math.sin((rx+1)*127.1 + (ry+1)*311.7 + k*71.3)*43758.5453;
      const frac = hsh - Math.floor(hsh);
      const isGround = ry >= rows - 2;
      cellLit.push(isGround ? (frac < 0.72 ? 2 : 0) : (frac < 0.34 ? (frac < 0.08 ? 3 : 1) : 0));
     }
    }

    for(let y=0;y<512;y++){
     const ry = Math.min(rows-1, (y / 512 * rows) | 0);
     const topFade = y < 18 ? 0 : 1;
     for(let x=0;x<256;x++){
      const idx = (y*256 + x)*4;
      const r = src[idx], gr = src[idx+1], b = src[idx+2];
      const lum = (r*0.299 + gr*0.587 + b*0.114);
      const maxC = Math.max(r, gr, b), minC = Math.min(r, gr, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Dark glazed window pane OR bright warm interior glass detection
      const isDarkGlass = lum < 84 && (b >= r * 0.85 || sat < 0.32) && topFade;
      const isAlreadyLit = lum > 175 && r > b * 1.08 && y > 24 && y < 495;
      const rx = Math.min(cols-1, (x / 256 * cols) | 0);
      const litMode = cellLit[ry*cols + rx];

      // Roughness: glass panes are reflective (low roughness ~50..75), masonry matte (~215)
      const rv = (isDarkGlass || isAlreadyLit) ? 58 : Math.min(238, Math.max(155, 195 + ((lum - 128)*0.25)|0));
      roughData.data[idx] = roughData.data[idx+1] = roughData.data[idx+2] = rv;
      roughData.data[idx+3] = 255;

      // Emissive glow on lit windows
      let er = 0, egr = 0, eb = 0;
      if(isAlreadyLit){
       er = Math.min(255, r * 0.95);
       egr = Math.min(255, gr * 0.82);
       eb = Math.min(255, b * 0.55);
      } else if(isDarkGlass && litMode > 0){
       const kSoft = Math.max(0.25, 1 - lum / 95);
       if(litMode === 1){ er = 245*kSoft; egr = 182*kSoft; eb = 104*kSoft; }      // warm tungsten
       else if(litMode === 2){ er = 255*kSoft; egr = 205*kSoft; eb = 135*kSoft; } // warm storefront
       else { er = 148*kSoft; egr = 205*kSoft; eb = 250*kSoft; }                  // cool screen/office
      }
      emiData.data[idx] = er | 0;
      emiData.data[idx+1] = egr | 0;
      emiData.data[idx+2] = eb | 0;
      emiData.data[idx+3] = 255;
     }
    }
    eg.putImageData(emiData, 0, 0);
    rg.putImageData(roughData, 0, 0);
    analyzed = true;
   } catch(e) {
    // Fallback if canvas tainted (e.g., file:// protocol): gentle warm window grid overlay
    for(let y=24;y<486;y+=22){
     for(let x=14;x<242;x+=24){
      const hsh = Math.sin(x*13.1 + y*37.7 + k*19.3)*43758.5;
      if(hsh - Math.floor(hsh) < 0.35){
       eg.fillStyle = (y > 430) ? 'rgba(255,205,135,.75)' : 'rgba(255,190,112,.62)';
       eg.fillRect(x, y, 13, 12);
      }
     }
    }
   }

   const map = new THREE.CanvasTexture(c);
   tuneTex(map, true, 1, 1, false);
   const emissiveMap = new THREE.CanvasTexture(ec);
   tuneTex(emissiveMap, true, 1, 1, false);
   const roughnessMap = new THREE.CanvasTexture(rc);
   tuneTex(roughnessMap, false, 1, 1, false);
   const bumpMap = new THREE.CanvasTexture(c);
   tuneTex(bumpMap, false, 1, 1, false);

   packs.push({ map, emissiveMap, roughnessMap, bumpMap, analyzed });
  }
  return packs;
 }

 function applyBuildingPackToEntry(entry){
  if(!assets.fachadas) return;
  const pack = assets.fachadas[entry.slice % 3];
  const m = entry.mat;
  const mp = pack.map.clone();
  const em = pack.emissiveMap.clone();
  const rm = pack.roughnessMap.clone();
  const bm = pack.bumpMap.clone();

  if(entry.isTowerFloor){
   const n = entry.totalFloors || 6;
   const idx = entry.floorIndex || 0;
   [mp, em, rm, bm].forEach((t, i)=>{
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1, 1 / n);
    t.offset.set(0, idx / n);
    t.encoding = i < 2 ? THREE.sRGBEncoding : THREE.LinearEncoding;
    t.anisotropy = currentAniso;
    t.needsUpdate = true;
   });
  } else {
   const rx = entry.repX || 1;
   const ry = entry.repY || 1;
   [mp, em, rm, bm].forEach((t, i)=>{
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = ry > 1.05 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.repeat.set(rx, ry);
    t.encoding = i < 2 ? THREE.sRGBEncoding : THREE.LinearEncoding;
    t.anisotropy = currentAniso;
    t.needsUpdate = true;
    allManagedTex.push(t);
   });
  }
  m.map = mp;
  m.emissiveMap = em;
  m.emissive = col('#ffffff');
  m.emissiveIntensity = entry.emissiveIntensity !== undefined ? entry.emissiveIntensity : 0.72;
  m.roughnessMap = rm;
  m.roughness = 0.86;
  m.bumpMap = bm;
  m.bumpScale = 0.035;
  m.envMapIntensity = 0.9;
  m.needsUpdate = true;
 }

 function registerBuildingMat(m, slice, opts){
  const entry = Object.assign({ mat: m, slice: Math.abs(slice|0) % 3 }, opts || {});
  if(assets.fachadas){
   applyBuildingPackToEntry(entry);
  } else {
   registries.buildings.push(entry);
  }
  return m;
 }

 function applySurfaceUpgrade(entry){
  const m = entry.mat;
  const rx = entry.rep ? entry.rep[0] : 1;
  const ry = entry.rep ? entry.rep[1] : 1;
  if(entry.kind === 'asphalt'){
   if(assets.asphaltColor){
    const t = assets.asphaltColor.clone();
    tuneTex(t, true, rx, ry, false);
    m.map = t;
    m.color = col(entry.tint || '#d8d8de');
   }
   if(assets.asphaltNormal){
    const n = assets.asphaltNormal.clone();
    tuneTex(n, false, rx, ry, false);
    m.normalMap = n;
    m.normalScale = new THREE.Vector2(entry.normalScale || 0.85, entry.normalScale || 0.85);
    m.bumpMap = null;
   }
   if(entry.wet){
    m.roughnessMap = getWetRoughnessMap();
    m.roughness = 0.82;
    m.envMapIntensity = 1.15;
   }
   m.needsUpdate = true;
  } else if(entry.kind === 'asphaltNormalOnly'){
   if(assets.asphaltNormal){
    const n = assets.asphaltNormal.clone();
    tuneTex(n, false, rx, ry, false);
    m.normalMap = n;
    m.normalScale = new THREE.Vector2(entry.normalScale || 0.45, entry.normalScale || 0.45);
    m.needsUpdate = true;
   }
  } else if(entry.kind === 'terrazzo'){
   if(assets.terrazzoColor){
    const t = assets.terrazzoColor.clone();
    tuneTex(t, true, rx, ry, false);
    m.map = t;
    const b = assets.terrazzoColor.clone();
    tuneTex(b, false, rx, ry, false);
    m.bumpMap = b;
    m.bumpScale = entry.bumpScale || 0.012;
    if(entry.tint) m.color = col(entry.tint);
    m.needsUpdate = true;
   }
  } else if(entry.kind === 'oak'){
   if(assets.oakColor){
    const t = assets.oakColor.clone();
    tuneTex(t, true, rx, ry, false);
    m.map = t;
    const b = assets.oakColor.clone();
    tuneTex(b, false, rx, ry, false);
    m.bumpMap = b;
    m.bumpScale = entry.bumpScale || 0.016;
    if(entry.tint) m.color = col(entry.tint);
    m.needsUpdate = true;
   }
  } else if(entry.kind === 'oakCrate'){
   if(assets.oakImage){
    const built = buildOakCrateTex(assets.oakImage, entry.tint);
    m.map = built.map;
    m.bumpMap = built.bump;
    m.bumpScale = 0.025;
    m.color = col('#ffffff');
    m.needsUpdate = true;
   }
  }
 }

 function registerSurface(m, kind, opts){
  const entry = Object.assign({ mat: m, kind }, opts || {});
  const ready = (kind === 'asphalt' && assets.asphaltColor && assets.asphaltNormal)
   || (kind === 'asphaltNormalOnly' && assets.asphaltNormal)
   || (kind === 'terrazzo' && assets.terrazzoColor)
   || (kind === 'oak' && assets.oakColor)
   || (kind === 'oakCrate' && assets.oakImage);
  if(!ready && registries[kind]) registries[kind].push(entry);
  applySurfaceUpgrade(entry);
  return m;
 }

 // Kick off async loads for all sibling production .webp textures (silent fallback if absent)
 function loadAllAssets(){
  texLoader.load(ASSET_PATHS.asphaltColor, t=>{
   assets.asphaltColor = tuneTex(t, true, 1, 1, false);
   registries.asphalt.forEach(applySurfaceUpgrade);
  }, undefined, ()=>{});

  texLoader.load(ASSET_PATHS.asphaltNormal, t=>{
   assets.asphaltNormal = tuneTex(t, false, 1, 1, false);
   registries.asphalt.forEach(applySurfaceUpgrade);
   registries.asphaltNormalOnly.forEach(applySurfaceUpgrade);
  }, undefined, ()=>{});

  texLoader.load(ASSET_PATHS.terrazzoColor, t=>{
   assets.terrazzoColor = tuneTex(t, true, 1, 1, false);
   registries.terrazzo.forEach(applySurfaceUpgrade);
  }, undefined, ()=>{});

  imgLoader.load(ASSET_PATHS.oakColor, img=>{
   assets.oakImage = img;
   const t = new THREE.Texture(img);
   assets.oakColor = tuneTex(t, true, 1, 1, false);
   registries.oak.forEach(applySurfaceUpgrade);
   registries.oakCrate.forEach(applySurfaceUpgrade);
  }, undefined, ()=>{});

  imgLoader.load(ASSET_PATHS.fachadas, img=>{
   const packs = sliceFachadas(img);
   if(packs){
    assets.fachadas = packs;
    registries.buildings.forEach(applyBuildingPackToEntry);
   }
  }, undefined, ()=>{});
 }
 loadAllAssets();

 // ================= Reusable Fresnel / Hex Psychic Shader Material
 // Compatible with rivalAI's direct `.material.color.copy(...)` and `.material.opacity = ...`
 function makeFresnelMesh(geo, hexColor, baseOp, isHex){
  const m = new THREE.ShaderMaterial({
   transparent: true,
   depthWrite: false,
   blending: THREE.AdditiveBlending,
   side: THREE.DoubleSide,
   uniforms: {
    uColor: { value: col(hexColor) },
    uOpacity: { value: baseOp },
    uTime: { value: 0 },
    uHex: { value: isHex ? 1.0 : 0.0 }
   },
   vertexShader:
    'varying vec3 vN,vV,vP;void main(){vP=position;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
   fragmentShader:
    'varying vec3 vN,vV,vP;uniform vec3 uColor;uniform float uOpacity,uTime,uHex;'+
    'void main(){'+
    ' float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),uHex>.5?1.75:2.2);'+
    ' float band=.65+.35*sin(vP.y*12.-uTime*5.);'+
    ' float grid=1.;'+
    ' if(uHex>.5){float g1=abs(sin(vP.y*22.+uTime*2.));float g2=abs(sin(atan(vP.x,vP.z)*12.));grid=.55+.45*smoothstep(.7,.96,max(g1,g2));}'+
    ' float a=clamp((f*1.45+.18)*band*grid*uOpacity*2.6,0.,1.);'+
    ' gl_FragColor=vec4(uColor*(1.15+f*.85),a);}'
  });
  m.color = m.uniforms.uColor.value;
  m.opacity = baseOp;
  const mesh = new THREE.Mesh(geo, m);
  mesh.onBeforeRender = function(){
   m.uniforms.uOpacity.value = m.opacity;
   m.uniforms.uTime.value = performance.now() * 0.001;
  };
  return mesh;
 }

 // ================= Volumetric Light Cone / Sunbeam Helper
 const beamTex = ctex(64, 128, (g, w, h)=>{
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(255,240,205,.42)');
  gr.addColorStop(0.45, 'rgba(255,222,168,.18)');
  gr.addColorStop(1, 'rgba(255,210,145,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  // Soft radial edge falloff
  g.globalCompositeOperation = 'destination-in';
  const gx = g.createLinearGradient(0, 0, w, 0);
  gx.addColorStop(0, 'rgba(0,0,0,0)');
  gx.addColorStop(0.28, 'rgba(0,0,0,1)');
  gx.addColorStop(0.72, 'rgba(0,0,0,1)');
  gx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gx;
  g.fillRect(0, 0, w, h);
 });

 function makeVolumetricBeam(w, h, colorHex, opacity){
  const m = new THREE.Mesh(
   new THREE.PlaneGeometry(w, h),
   new THREE.MeshBasicMaterial({
    map: beamTex,
    color: col(colorHex),
    transparent: true,
    opacity: opacity || 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
   })
  );
  volumetricMeshes.push(m);
  m.visible = !isLite;
  return m;
 }

 // ================= Per-Arena Cinematic Mood & Lighting Director
 const MOODS = {
  rooftop: {
   env: 'outdoor',
   fogColor: '#362a44',
   fogNear: 32,
   fogFar: 155,
   exposure: 1.14,
   hemiSky: '#ffd9bc',
   hemiGround: '#2f2944',
   hemiInt: 0.92,
   ambInt: 0.14,
   sunColor: '#ffc690',
   sunInt: 2.55,
   sunPos: [-8, 12, -24],
   sunTarget: [0, 0, -11],
   shadowBounds: 17,
   shadowFar: 65,
   fillColor: '#8fb4ff',
   fillInt: 0.48,
   skyTop: [0.06, 0.08, 0.22],
   skyMid: [0.85, 0.39, 0.29],
   skyLow: [1.0, 0.70, 0.42],
   skyHaze: [0.28, 0.21, 0.33],
   bodyClass: 'mode-rooftop'
  },
  duel: {
   env: 'outdoor',
   fogColor: '#2c1f3a',
   fogNear: 28,
   fogFar: 138,
   exposure: .98,
   hemiSky: '#ffc498',
   hemiGround: '#241c38',
   hemiInt: 0.82,
   ambInt: 0.12,
   sunColor: '#ffb274',
   sunInt: 2.85,
   sunPos: [-9, 10, -25],
   sunTarget: [0, 1, -13],
   shadowBounds: 17,
   shadowFar: 65,
   fillColor: '#88a8ff',
   fillInt: 0.55,
   skyTop: [0.04, 0.05, 0.18],
   skyMid: [0.88, 0.32, 0.26],
   skyLow: [1.0, 0.60, 0.34],
   skyHaze: [0.24, 0.16, 0.30],
   bodyClass: 'mode-duel'
  },
  streets: {
   env: 'outdoor',
   fogColor: '#30293d',
   fogNear: 46,
   fogFar: 225,
   exposure: .97,
   hemiSky: '#ffd6b4',
   hemiGround: '#2a2636',
   hemiInt: 0.92,
   ambInt: 0.15,
   sunColor: '#ffc48a',
   sunInt: 2.65,
   sunPos: [-22, 32, -82],
   sunTarget: [0, 0, -32],
   shadowBounds: 46,
   shadowFar: 185,
   fillColor: '#8fb6ff',
   fillInt: 0.52,
   skyTop: [0.05, 0.08, 0.21],
   skyMid: [0.82, 0.38, 0.28],
   skyLow: [1.0, 0.68, 0.40],
   skyHaze: [0.27, 0.22, 0.32],
   bodyClass: 'mode-streets'
  },
  bank: {
   env: 'bank',
   fogColor: '#191410',
   fogNear: 20,
   fogFar: 68,
   exposure: .93,
   hemiSky: '#ffe3b8',
   hemiGround: '#261e18',
   hemiInt: 0.72,
   ambInt: 0.16,
   sunColor: '#ffd498',
   sunInt: 1.45,
   sunPos: [-10, 14, -8],
   sunTarget: [0, 0, -16],
   shadowBounds: 18,
   shadowFar: 55,
   fillColor: '#a8c2e8',
   fillInt: 0.38,
   skyTop: [0.04, 0.04, 0.06],
   skyMid: [0.14, 0.11, 0.09],
   skyLow: [0.20, 0.16, 0.12],
   skyHaze: [0.10, 0.08, 0.06],
   bodyClass: 'mode-bank'
  }
 };

 function applyArenaMood(modeName){
  const key = modeName === 'bank' ? 'bank'
   : (modeName === 'max' || modeName === 'city') ? 'streets'
   : modeName === 'duel' ? 'duel'
   : 'rooftop';
  currentArena = key;
  const M = MOODS[key];


  S.fog.color.copy(col(M.fogColor));
  S.fog.near = M.fogNear;
  S.fog.far = M.fogFar;
  R.toneMappingExposure = M.exposure;

  hemi.color.copy(col(M.hemiSky));
  hemi.groundColor.copy(col(M.hemiGround));
  hemi.intensity = M.hemiInt;
  amb.intensity = M.ambInt;

  sun.color.copy(col(M.sunColor));
  sun.intensity = M.sunInt;
  sun.position.set(M.sunPos[0], M.sunPos[1], M.sunPos[2]);
  sun.target.position.set(M.sunTarget[0], M.sunTarget[1], M.sunTarget[2]);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -M.shadowBounds;
  sc.right = sc.top = M.shadowBounds;
  sc.far = M.shadowFar;
  sc.updateProjectionMatrix();

  fill.color.copy(col(M.fillColor));
  fill.intensity = M.fillInt;

  if(skyMesh){
   skyMesh.visible = key !== 'bank';
   const u = skyMesh.material.uniforms;
   u.uTop.value.setRGB(...M.skyTop);
   u.uMid.value.setRGB(...M.skyMid);
   u.uLow.value.setRGB(...M.skyLow);
   u.uHaze.value.setRGB(...M.skyHaze);
  }

  document.body.classList.remove('mode-rooftop', 'mode-duel', 'mode-streets', 'mode-bank');
  document.body.classList.add(M.bodyClass);

  // Sync dust color to arena
  if(dust && dust.material){
   dust.material.color.copy(col(key === 'bank' ? '#ffe0a8' : key === 'duel' ? '#ffc5a2' : '#ffd8b0'));
   dust.material.opacity = key === 'bank' ? 0.42 : 0.52;
  }
 }

 // ================= Upgraded Procedural Fallback Building Facades (used only until fachadas.webp loads)
 function makeFallbackFacades(){
  const mk = seed => ctex(256, 512, (g, w, h)=>{
   const bases = ['#3c3640', '#4d4139', '#313d48'];
   g.fillStyle = bases[seed % 3];
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 1400, ['#232228','#69656e','#4c464a'], 2);
   // Cornice & vertical pilasters
   g.fillStyle = 'rgba(20,18,22,.45)';
   g.fillRect(0, 0, w, 14);
   g.fillStyle = 'rgba(255,235,215,.08)';
   for(let x=0;x<w;x+=32) g.fillRect(x, 0, 4, h);
   for(let y=20;y<h-28;y+=24){
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.fillRect(0, y+17, w, 3);
    for(let x=8;x<w-8;x+=24){
     const lit = Math.random() < 0.34;
     const gr = g.createLinearGradient(0, y, 0, y+15);
     if(lit){
      gr.addColorStop(0, ['#ffd690','#ffebc2','#fff4dc','#a8d6ff'][Math.random()*4|0]);
      gr.addColorStop(1, '#b67f48');
     } else {
      gr.addColorStop(0, '#5a6e8e');
      gr.addColorStop(0.45, '#222b3d');
      gr.addColorStop(1, '#121622');
     }
     g.fillStyle = gr;
     g.fillRect(x, y, 14, 15);
     g.fillStyle = 'rgba(0,0,0,.55)';
     g.fillRect(x, y+14, 14, 1.5);
    }
   }
   // Ground floor storefront band
   g.fillStyle = '#1b1d24';
   g.fillRect(0, h-32, w, 32);
   for(let x=10;x<w-14;x+=36){
    g.fillStyle = Math.random() < 0.7 ? '#ffcf88' : '#7cb8e8';
    g.fillRect(x, h-24, 24, 18);
   }
  });
  const fac = [0, 1, 2].map(mk);
  const emi = fac.map(t=>ctex(256, 512, (g, w, h)=>{
   g.drawImage(t.image, 0, 0);
   const d = g.getImageData(0, 0, w, h), a = d.data;
   for(let i=0;i<a.length;i+=4){
    if((a[i]+a[i+1]+a[i+2])/3 < 150) a[i] = a[i+1] = a[i+2] = 0;
   }
   g.putImageData(d, 0, 0);
  }));
  fac.concat(emi).forEach(t=>{ t.encoding = THREE.sRGBEncoding; t.anisotropy = currentAniso; });
  return { fac, emi };
 }

 // ================= ROOFTOP BUILDER (Free, Tutorial, Duel)
 function buildRooftop(roofG){
  const { fac, emi } = makeFallbackFacades();

  // Floor: architectural concrete roof slabs with tar expansion joints + asphalt normal micro-relief
  const floorMat = tmat('cin_roof_floor', (g, w, h)=>{
   g.fillStyle = '#6f6c68';
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 7500, ['#55524e','#87837c','#625f5a'], 2);
   for(let y=0;y<2;y++) for(let x=0;x<2;x++){
    g.fillStyle = 'rgba(0,0,0,' + (0.02 + Math.random()*0.05) + ')';
    g.fillRect(x*128+3, y*128+3, 122, 122);
   }
   // Dark tar seam lines
   g.strokeStyle = 'rgba(26,24,22,.85)';
   g.lineWidth = 4;
   for(let i=0;i<=256;i+=128){
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
   }
   stains(g, w, h, 7, 'rgba(24,22,20,.36)', 52);
   stains(g, w, h, 4, 'rgba(62,44,26,.18)', 34);
  }, { roughness: 0.86, envMapIntensity: 0.85 }, [7, 9], 0.028);
  registerSurface(floorMat, 'asphaltNormalOnly', { rep: [8, 10], normalScale: 0.42 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, 34), floorMat);
  floor.rotation.x = -Math.PI/2;
  floor.position.set(0, 0, -11);
  floor.receiveShadow = true;
  roofG.add(floor);

  // Reflective rainwater puddles catching PMREM sunset sky & building glows
  const puddleMat = new THREE.MeshStandardMaterial({
   color: col('#3a3e4d'),
   roughness: 0.04,
   metalness: 0.25,
   envMapIntensity: 1.75,
   transparent: true,
   opacity: 0.42
  });
  for(const [x, z, sx, sz, rot] of [
   [-4.2, -7.2, 2.4, 1.5, 0.3],
   [6.1, -13.4, 1.8, 2.6, -0.4],
   [-7.8, -19.2, 2.9, 1.7, 0.2],
   [2.2, -3.4, 1.3, 0.9, 0.8],
   [-0.6, -15.5, 2.1, 1.3, -0.2]
  ]){
   const q = new THREE.Mesh(new THREE.CircleGeometry(1, 28), puddleMat);
   q.rotation.x = -Math.PI/2;
   q.rotation.z = rot;
   q.scale.set(sx, sz, 1);
   q.position.set(x, 0.006, z);
   q.receiveShadow = true;
   roofG.add(q);
  }

  // Drainage grates on roof
  const grateMat = mat('#2a2d32', { roughness: 0.45, metalness: 0.65 });
  for(const [x, z] of [[-9.5, -10], [9.5, -18]]){
   roofG.add(box(0.55, 0.02, 0.55, grateMat, x, 0.01, z));
  }

  // Parapets with coping & edge flashing
  const wallM = tmat('wall', concDraw('#86817a'), { roughness: 0.88 }, [6, 1]);
  const capM = tmat('cap', concDraw('#a49f96'), { roughness: 0.78 }, [10, 1]);
  const metM = tmat('met', metalDraw('#787d85', false), { metalness: 0.52, roughness: 0.42, envMapIntensity: 1.1 });
  const darkMet = mat('#2b2f36', { metalness: 0.62, roughness: 0.38 });

  for(const [x, z, w, d] of [[-13, -11, 0.42, 34], [13, -11, 0.42, 34], [0, -28, 26.4, 0.42], [0, 6, 26.4, 0.42]]){
   roofG.add(
    box(w, 1.0, d, wallM, x, 0.5, z),
    box(w + 0.16, 0.09, d + 0.16, capM, x, 1.045, z),
    box(w + 0.18, 0.03, d + 0.18, darkMet, x, 1.1, z)
   );
  }
  // Subtle safety rail along back parapet
  for(let x=-11;x<=11;x+=2.75){
   roofG.add(cyl(0.022, 0.022, 0.48, darkMet, x, 1.34, -27.95));
  }
  roofG.add(box(24, 0.035, 0.035, darkMet, 0, 1.56, -27.95));

  // Stairwell penthouse with framed metal door, caged bulkhead sconce & warm light pool
  {
   const hm = tmat('house', concDraw('#948f88'), { roughness: 0.86 }, [2, 1]);
   const doorM = tmat('door', metalDraw('#4d4035', false), { roughness: 0.52, metalness: 0.35 });
   roofG.add(
    box(3.5, 2.9, 3.1, hm, -10, 1.45, -24),
    box(3.75, 0.16, 3.35, capM, -10, 2.95, -24),
    box(1.16, 2.12, 0.1, darkMet, -10, 1.06, -22.44),
    box(1.0, 2.0, 0.06, doorM, -10, 1.02, -22.41),
    box(0.04, 0.18, 0.08, mat('#d2c598', { metalness: 0.7, roughness: 0.25 }), -9.62, 1.0, -22.36),
    box(0.45, 0.24, 0.05, mat('#1e242c', { roughness: 0.2, metalness: 0.4 }), -10, 1.55, -22.38)
   );
   // Bulkhead lamp + warm practical light
   const lamp = sph(0.09, new THREE.MeshBasicMaterial({ color: col('#ffe4a8') }), -10, 2.38, -22.36);
   lamp.add(glowSprite('#ffcf78', 1.9, 0.88));
   roofG.add(lamp);
   const sconce = new THREE.PointLight(col('#ffbe70'), 1.3, 11, 2);
   sconce.position.set(-10, 2.3, -21.8);
   roofG.add(sconce);
   practicalLights.push({ light: sconce, base: 1.3 });
  }

  // Water tank with oak_veneer_01-color.webp wooden staves & steel bracing
  {
   const tk = tmat('tankw', woodDraw('#785639'), { roughness: 0.76 }, [3, 1]);
   registerSurface(tk, 'oak', { rep: [3, 1], tint: '#b59272', bumpScale: 0.025 });
   roofG.add(
    cyl(1.42, 1.42, 2.65, tk, 10, 3.15, -25),
    cyl(1.55, 1.44, 0.5, darkMet, 10, 4.65, -25),
    cyl(0.05, 0.92, 0.45, darkMet, 10, 5.05, -25)
   );
   for(const y of [2.15, 2.8, 3.45, 4.1]) roofG.add(cyl(1.45, 1.45, 0.06, darkMet, 10, y, -25));
   for(const [a, b] of [[9, -24], [11, -24], [9, -26], [11, -26]]) roofG.add(box(0.15, 1.95, 0.15, metM, a, 0.97, b));
   roofG.add(box(2.2, 0.1, 0.1, metM, 10, 1.25, -24), box(2.2, 0.1, 0.1, metM, 10, 1.25, -26));
   // Cross-bracing
   const br1 = box(2.4, 0.06, 0.06, darkMet, 10, 1.0, -24); br1.rotation.z = 0.65;
   const br2 = box(2.4, 0.06, 0.06, darkMet, 10, 1.0, -24); br2.rotation.z = -0.65;
   roofG.add(br1, br2);
  }

  // HVAC units with spinning fan blades & galvanized ducts
  for(const [x, z] of [[11.55, -3], [11.55, -8]]){
   roofG.add(box(1.45, 1.05, 1.25, metM, x, 0.525, z), box(1.5, 0.06, 1.3, darkMet, x, 1.06, z));
   const fan = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), mat('#14161a', { roughness: 0.6 }));
   fan.rotation.x = -Math.PI/2;
   fan.position.set(x, 1.095, z);
   roofG.add(fan);
   const blGroup = new THREE.Group();
   blGroup.position.set(x, 1.11, z);
   blGroup.add(box(0.84, 0.02, 0.1, '#585d64', 0, 0, 0), box(0.1, 0.02, 0.84, '#585d64', 0, 0, 0));
   roofG.add(blGroup);
   fans.push(blGroup);
   for(let i=-2;i<=2;i++) roofG.add(box(0.02, 0.62, 0.03, '#3c4048', x - 0.73, 0.52, z + i*0.2));
  }
  // Duct run linking HVACs
  roofG.add(box(0.55, 0.42, 4.2, metM, 12.1, 0.42, -5.5));

  // Conduits & pipes
  {
   const pm2 = tmat('pipe2', metalDraw('#8a9099', false), { metalness: 0.58, roughness: 0.36 });
   const p1 = cyl(0.09, 0.09, 30, pm2, -12.45, 0.32, -12);
   const p2 = cyl(0.06, 0.06, 30, pm2, -12.45, 0.56, -12);
   p1.rotation.x = p2.rotation.x = Math.PI/2;
   roofG.add(p1, p2);
   for(let z=2;z>-27;z-=4) roofG.add(box(0.32, 0.44, 0.08, darkMet, -12.45, 0.22, z));
  }

  // Roof vents, radio mast with guy wires & blinking aviation beacon, satellite dish
  for(const [x, z] of [[-11.5, -2], [11.5, -20], [-3, -26.5]]){
   roofG.add(cyl(0.18, 0.18, 0.82, metM, x, 0.41, z), cyl(0.34, 0.18, 0.2, darkMet, x, 0.88, z));
  }
  {
   roofG.add(cyl(0.045, 0.085, 7.6, metM, 11, 3.8, -27));
   for(const y of [2.5, 4.8]) roofG.add(box(0.9, 0.04, 0.04, darkMet, 11, y, -27));
   const bl = sph(0.1, new THREE.MeshBasicMaterial({ color: col('#ff2a2a') }), 11, 7.65, -27);
   const g = glowSprite('#ff3030', 2.0, 0.95);
   bl.add(g);
   roofG.add(bl);
   blinkers.push(g);
  }
  {
   const d = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 22, 12, 0, Math.PI*2, 0, Math.PI/3.5),
    mat('#dcdcd8', { roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide })
   );
   d.rotation.x = -2.2;
   d.position.set(-11.5, 1.42, -6);
   d.castShadow = true;
   roofG.add(d, cyl(0.05, 0.05, 1.24, metM, -11.5, 0.62, -6));
  }

  // Surrounding Metropolis Skyline using the 3 full buildings from ./assets/fachadas.webp
  const B = (x, z, w, dd, top)=>{
   const h = top + 42;
   const k = Math.floor(Math.random() * 3);
   const mp = fac[k].clone(), em = emi[k].clone();
   mp.needsUpdate = em.needsUpdate = true;
   const repX = Math.max(1, Math.round(Math.max(w, dd) / 11));
   const repY = Math.max(1, Math.round(h / 28));
   mp.repeat.set(repX, repY);
   em.repeat.copy(mp.repeat);

   const tint = ['#f0ece8', '#e6ebf2', '#f2e6de'][Math.floor(Math.random()*3)];
   const mMat = new THREE.MeshStandardMaterial({
    color: col(tint),
    map: mp,
    emissive: col('#ffffff'),
    emissiveMap: em,
    emissiveIntensity: 0.85,
    roughness: 0.62,
    metalness: 0.08,
    envMapIntensity: 0.85
   });
   registerBuildingMat(mMat, k, { repX, repY, emissiveIntensity: 0.78 });

   const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mMat);
   m.position.set(x, top - h/2, z);
   roofG.add(m);
   roofG.add(box(w + 0.35, 0.55, dd + 0.35, '#343236', x, top + 0.27, z));
   if(Math.random() < 0.68){
    roofG.add(box(w*0.32, 1.8, dd*0.32, '#424044', x + (Math.random()-0.5)*w*0.38, top + 0.9, z + (Math.random()-0.5)*dd*0.38));
   }
   if(Math.random() < 0.45){
    roofG.add(cyl(0.05, 0.08, 4.5, '#30333a', x + w*0.25, top + 2.25, z));
   }
   if(Math.random() < 0.5){
    const g = glowSprite('#ff3030', 3.2, 0.9);
    g.position.set(x, top + 2.4, z);
    roofG.add(g);
    blinkers.push(g);
   }
  };

  // Hero close skyline framing the rooftop vista
  B(-24, -14, 14, 18, -5);
  B(25, -6, 12, 14, -2);
  B(24, -26, 12, 14, 10);
  B(-23, -34, 12, 12, 15);
  B(0, -48, 20, 14, 7);
  B(-11, -60, 16, 16, 28);
  B(15, -58, 14, 14, 22);
  B(-30, -52, 14, 14, 18);
  B(32, -46, 14, 16, 16);

  // Subtle glowing rooftop neon billboard on a nearby hero tower
  {
   const neon = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 1.9),
    new THREE.MeshBasicMaterial({ color: col('#ff8c52'), transparent: true, opacity: 0.78 })
   );
   neon.position.set(17.8, 7.5, -24);
   neon.rotation.y = -Math.PI/2;
   roofG.add(neon);
   const ng = glowSprite('#ff9858', 8, 0.25);
   ng.position.set(17.5, 7.5, -24);
   roofG.add(ng);
  }

  for(let i=0;i<58;i++){
   const a = Math.random()*Math.PI*2;
   const r = 56 + Math.random()*92;
   const w = 9 + Math.random()*14;
   const x = Math.cos(a)*r;
   const z = Math.sin(a)*r - 10;
   if(z > -5 && Math.abs(x) < 45) continue;
   B(x, z, w, w, -14 + Math.random()*62);
  }

  applyQuality(isLite);
  return { FAC: fac, EMI: emi };
 }

 // ================= BANK BUILDER (Banco Aurora — Asalto al banco)
 function buildBankScene(bankG){
  const A = o=>{
   o.traverse(q=>{ if(q.isMesh){ q.receiveShadow = true; q.castShadow = false; }});
   bankG.add(o);
   return o;
  };

  // Floor: polished terrazzo_tiles-color.webp with specular env reflections
  const marble = tmat('bank_terrazzo', (g, w, h)=>{
   g.fillStyle = '#ddd6c7';
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 3600, ['#b9b09f','#f1ece2','#8c8376','#4b4640'], 2.4);
   g.strokeStyle = 'rgba(110,98,82,.35)';
   g.lineWidth = 2;
   for(let i=0;i<=256;i+=128){
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
   }
  }, { roughness: 0.22, metalness: 0.06, envMapIntensity: 1.25 }, [9, 12], 0.01);
  registerSurface(marble, 'terrazzo', { rep: [9, 12], tint: '#efeae0', bumpScale: 0.01 });

  const fl = new THREE.Mesh(new THREE.PlaneGeometry(28, 38), marble);
  fl.rotation.x = -Math.PI/2;
  fl.position.set(0, 0, -11);
  A(fl);

  // Architectural dark-stone border, brass floor inlay strips & velvet burgundy carpet runner
  const brass = mat('#c8a148', { roughness: 0.24, metalness: 0.82, envMapIntensity: 1.35 });
  const darkMarble = mat('#222125', { roughness: 0.18, metalness: 0.08, envMapIntensity: 1.2 });
  const carpetMat = tmat('bank_carpet', (g, w, h)=>{
   g.fillStyle = '#5c1822';
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 2400, ['#4a111a','#72202c'], 1.5);
   g.fillStyle = '#c8a148';
   g.fillRect(10, 0, 8, h);
   g.fillRect(w-18, 0, 8, h);
  }, { roughness: 0.92 }, [1, 8], 0.01);
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 24), carpetMat);
  runner.rotation.x = -Math.PI/2;
  runner.position.set(0, 0.008, -14.5);
  A(runner);
  for(const x of [-11.4, 11.4]){
   const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 34), brass);
   strip.rotation.x = -Math.PI/2;
   strip.position.set(x, 0.007, -11);
   A(strip);
  }
  const borderN = new THREE.Mesh(new THREE.PlaneGeometry(26.8, 1.4), darkMarble);
  borderN.rotation.x = -Math.PI/2; borderN.position.set(0, 0.005, -28.5); A(borderN);

  // Walls: neoclassical limestone upper + oak_veneer_01-color.webp wainscoting lower + brass chair rail
  const upperWallM = tmat('bwall_up', (g, w, h)=>{
   g.fillStyle = '#d4c6a8';
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 2500, ['#c4b596','#e2d6bc'], 1.8);
   g.strokeStyle = 'rgba(105,88,62,.35)';
   g.lineWidth = 3;
   for(let x=0;x<=w;x+=64){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
   g.strokeRect(4, 10, w-8, h-20);
  }, { roughness: 0.8 }, [6, 1], 0.015);

  const plaster=texLoader.load('./assets/yeso.webp');
  plaster.encoding=THREE.sRGBEncoding;plaster.wrapS=plaster.wrapT=THREE.RepeatWrapping;plaster.repeat.set(5,1);
  upperWallM.map=plaster;upperWallM.color.copy(col('#c8bfab'));
  const oakPanelM = tmat('bank_oak_panel', woodDraw('#5f3b22'), { roughness: 0.42, metalness: 0.06, envMapIntensity: 0.95 }, [10, 1], 0.015);
  registerSurface(oakPanelM, 'oak', { rep: [10, 1], tint: '#8e6242', bumpScale: 0.016 });

  const makeWall = (w, x, z, ry)=>{
   const g = new THREE.Group();
   g.position.set(x, 0, z);
   g.rotation.y = ry;
   const up = new THREE.Mesh(new THREE.PlaneGeometry(w, 6.8), upperWallM);
   up.position.y = 5.6;
   const lo = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.2), oakPanelM);
   lo.position.y = 1.1;
   const rail = box(w, 0.12, 0.14, brass, 0, 2.24, 0.05);
   const base = box(w, 0.22, 0.14, darkMarble, 0, 0.11, 0.05);
   const crown = box(w, 0.36, 0.28, mat('#c5b696', { roughness: 0.65 }), 0, 8.85, 0.1);
   g.add(up, lo, rail, base, crown);
   A(g);
  };
  makeWall(38, -13.4, -11, Math.PI/2);
  makeWall(38, 13.4, -11, -Math.PI/2);
  makeWall(28, 0, -29.5, 0);

  // Coffered dark ceiling with architectural beams
  const ceilM = mat('#221e1a', { roughness: 0.85 });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(28, 38), ceilM);
  ceil.rotation.x = Math.PI/2;
  ceil.position.set(0, 9, -11);
  A(ceil);
  const beamM = mat('#362e26', { roughness: 0.72 });
  for(const z of [-2, -9, -16, -23]) A(box(27, 0.45, 0.55, beamM, 0, 8.78, z));
  for(const x of [-9.5, 0, 9.5]) A(box(0.55, 0.42, 36, beamM, x, 8.78, -11));

  // Tall recessed arched clerestory windows on side walls + volumetric golden sunbeams
  const winGlowMat = new THREE.MeshBasicMaterial({ color: col('#ffe4b4') });
  for(const s of [-1, 1]){
   for(const z of [-6, -15, -24]){
    const wx = s * 13.28;
    A(box(0.18, 4.4, 2.8, darkMarble, wx, 5.5, z));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.9), winGlowMat);
    pane.position.set(wx - s*0.1, 5.5, z);
    pane.rotation.y = -s * Math.PI/2;
    bankG.add(pane);
    // Window mullions
    for(const dy of [-0.9, 0.4]) A(box(0.12, 0.08, 2.4, brass, wx - s*0.12, 5.5 + dy, z));
    A(box(0.12, 3.9, 0.08, brass, wx - s*0.12, 5.5, z));

    // Volumetric golden sunbeam angling down from left windows across the dusty hall
    if(s === -1){
     const bm = makeVolumetricBeam(3.6, 13.5, '#ffd796', 0.16);
     bm.position.set(-7.6, 4.0, z + 0.6);
     bm.rotation.z = -0.68;
     bm.rotation.y = 0.22;
     bankG.add(bm);
     bankBeams.push(bm);
    }
   }
  }

  // Fluted terrazzo/limestone columns with dark plinths & brass capitals
  const colStone = tmat('bank_col', concDraw('#e4ddd0'), { roughness: 0.36, metalness: 0.05, envMapIntensity: 0.9 }, [2, 4], 0.01);
  registerSurface(colStone, 'terrazzo', { rep: [2, 4], tint: '#ece6da', bumpScale: 0.008 });
  for(const x of [-9.5, 9.5]){
   for(const z of [-5, -13, -21]){
    A(cyl(0.54, 0.58, 8.2, colStone, x, 4.5, z));
    A(box(1.45, 0.55, 1.45, darkMarble, x, 0.275, z));
    A(cyl(0.72, 0.72, 0.24, brass, x, 0.64, z));
    A(cyl(0.76, 0.62, 0.32, brass, x, 8.58, z));
    A(box(1.5, 0.24, 1.5, colStone, x, 8.86, z));
   }
  }

  // Oak & terrazzo teller counters with ballistic glass partitions & brass banker lamps
  const counterOak = tmat('bank_counter_oak', woodDraw('#54311c'), { roughness: 0.38, metalness: 0.06, envMapIntensity: 1.0 }, [4, 1], 0.014);
  registerSurface(counterOak, 'oak', { rep: [4, 1], tint: '#7d5234', bumpScale: 0.014 });
  const glass = new THREE.MeshStandardMaterial({
   color: col('#b8e2ff'),
   transparent: true,
   opacity: 0.2,
   roughness: 0.05,
   metalness: 0.15,
   envMapIntensity: 1.5
  });
  for(const s of [-1, 1]){
   A(box(7.2, 1.2, 1.05, counterOak, s*5.6, 0.6, -23));
   A(box(7.4, 0.1, 1.2, marble, s*5.6, 1.25, -23));
   A(box(7.42, 0.05, 1.22, brass, s*5.6, 1.18, -23));
   const gl = new THREE.Mesh(new THREE.BoxGeometry(7.0, 1.45, 0.05), glass);
   gl.position.set(s*5.6, 2.02, -23.18);
   bankG.add(gl);
   for(const dx of [-3.4, -1.15, 1.15, 3.4]) A(box(0.08, 1.5, 0.09, brass, s*5.6 + dx, 2.02, -23.18));
   A(box(7.1, 0.07, 0.09, brass, s*5.6, 2.75, -23.18));
   // Classic green-shade banker lamps
   for(const dx of [-2.1, 2.1]){
    A(cyl(0.08, 0.11, 0.24, brass, s*5.6 + dx, 1.42, -22.85));
    const shadeM = mat('#1d6e42', { roughness: 0.25, emissive: '#144d2d', emissiveIntensity: 0.5 });
    A(box(0.28, 0.1, 0.16, shadeM, s*5.6 + dx, 1.58, -22.85));
   }
  }

  // Iconic Massive Bank Vault (swung open revealing lit interior gold reserve!)
  const steel = mat('#878e98', { roughness: 0.24, metalness: 0.85, envMapIntensity: 1.4 });
  const darkSteel = mat('#3e434b', { roughness: 0.34, metalness: 0.78, envMapIntensity: 1.2 });
  // Vault surround frame
  const vFrame = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.26, 14, 48), darkSteel);
  vFrame.position.set(0, 3.6, -29.3);vFrame.castShadow = true;
  A(vFrame);
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(3.22, 3.22, 3.2, 40, 1, true), mat('#17150f', { roughness: 0.6, metalness: 0.25, side: THREE.BackSide }));
  tunnel.rotation.x = Math.PI/2; tunnel.position.set(0, 3.6, -30.9);
  bankG.add(tunnel);
  // Dark interior vault chamber with gold bullion glinting inside
  const hole = new THREE.Mesh(new THREE.CircleGeometry(3.22, 36), new THREE.MeshBasicMaterial({ color: col('#0c0b09') }));
  hole.position.set(0, 3.6, -32.45);
  bankG.add(hole);
  // Interior gold shelf silhouette visible inside vault opening
  const glintGold = mat('#f0c850', { roughness: 0.18, metalness: 0.9, emissive: '#5a4010', emissiveIntensity: 0.35 });
  for(let r=0;r<3;r++) for(let c=0;c<4;c++){
   bankG.add(box(0.42, 0.16, 0.2, glintGold, -0.75 + c*0.5, 2.15 + r*0.24, -29.32));
  }
  const vaultGlow = glowSprite('#ffd980', 4.5, 0.28);
  vaultGlow.position.set(0, 3.2, -29.15);
  bankG.add(vaultGlow);

  // Heavy circular swung-open vault door with perimeter locking bolts & spoked brass wheel
  const vd = new THREE.Group();
  const door = cyl(3.2, 3.2, 0.65, steel, 0, 0, 0); door.rotation.x = Math.PI/2; vd.add(door);
  const ring2 = cyl(3.48, 3.48, 0.34, darkSteel, 0, 0, -0.2); ring2.rotation.x = Math.PI/2; vd.add(ring2);
  for(let i=0;i<12;i++){
   const a = (i/12)*Math.PI*2;
   const bolt = cyl(0.08, 0.08, 0.38, brass, Math.cos(a)*3.32, Math.sin(a)*3.32, -0.05);
   bolt.rotation.z = a - Math.PI/2;
   vd.add(bolt);
  }
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 12, 28), brass);
  wheelRing.position.z = 0.52;
  vd.add(wheelRing);
  for(let i=0;i<3;i++){
   const sp = box(2.3, 0.12, 0.12, brass, 0, 0, 0.52);
   sp.rotation.z = i * Math.PI/3;
   vd.add(sp);
  }
  const hub = cyl(0.36, 0.36, 0.36, brass, 0, 0, 0.46); hub.rotation.x = Math.PI/2; vd.add(hub);
  vd.position.set(5.55, 3.6, -28.95);
  vd.rotation.y = -0.56;
  A(vd);

  // Engraved brushed-brass BANCO AURORA plaque
  const sg = document.createElement('canvas');
  sg.width = 512; sg.height = 104;
  const sc = sg.getContext('2d');
  sc.fillStyle = '#15120e'; sc.fillRect(0, 0, 512, 104);
  sc.strokeStyle = '#d4af54'; sc.lineWidth = 6; sc.strokeRect(5, 5, 502, 94);
  sc.fillStyle = '#ebd082'; sc.font = 'bold 50px Georgia,serif'; sc.textAlign = 'center';
  sc.fillText('BANCO AURORA', 256, 68);
  const st = new THREE.CanvasTexture(sg);
  st.encoding = THREE.sRGBEncoding;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.65), new THREE.MeshStandardMaterial({ map: st, roughness: 0.32, metalness: 0.45 }));
  sign.position.set(-4.0, 7.65, -29.36);
  bankG.add(sign);

  // Hanging brass & frosted-glass chandeliers
  for(const z of [-6, -16]){
   for(const x of [-4.2, 4.2]){
    A(cyl(0.035, 0.035, 1.1, brass, x, 8.45, z));
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.045, 10, 24), brass);
    hoop.rotation.x = Math.PI/2;
    hoop.position.set(x, 7.9, z);
    bankG.add(hoop);
    const l = sph(0.32, new THREE.MeshBasicMaterial({ color: col('#fff1cc') }), x, 7.9, z);
    l.add(glowSprite('#ffe4a0', 3.6, 0.72));
    bankG.add(l);
   }
  }
  for(const z of [-6, -18]){
   const pl = new THREE.PointLight(0xffe0a8, 1.35, 28, 1.55);
   pl.position.set(0, 7.6, z);
   bankG.add(pl);
   practicalLights.push({ light: pl, base: 1.35, keepInLite: true });
  }
  // Subtle vault cool security rim light
  const vaultRim = new THREE.PointLight(0x88b4ff, 0.8, 14, 1.8);
  vaultRim.position.set(0, 5.2, -27.2);
  bankG.add(vaultRim);
  practicalLights.push({ light: vaultRim, base: 0.8 });

  // Heavy oak double entry doors on side walls (where robbers enter)
  for(const x of [-13.28, 13.28]){
   A(box(0.18, 4.15, 2.75, brass, x, 2.08, -14));
   A(box(0.14, 3.95, 2.45, counterOak, x, 2.0, -14));
  }
  applyQuality(isLite);
 }

 // ================= STREETS BUILDER (Pelea máxima & Ciudad libre)
 function buildStreetScene(streetG, FAC, EMI){
  const A = o=>{ streetG.add(o); return o; };

  // Wet-sheen photographic asphalt road (./assets/asphalt_04-color.webp + asphalt_04-normal.webp)
  const asph = tmat('asph_cin', (g, w, h)=>{
   g.fillStyle = '#36373c';
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 8000, ['#26272b','#505158','#3f4046'], 1.6);
   stains(g, w, h, 9, 'rgba(0,0,0,.32)', 52);
   g.strokeStyle = 'rgba(18,18,20,.65)';
   for(let i=0;i<5;i++){
    let x = Math.random()*w, y = Math.random()*h;
    g.beginPath(); g.moveTo(x, y);
    for(let k=0;k<10;k++){ x += Math.random()*20-10; y += Math.random()*20-10; g.lineTo(x, y); }
    g.stroke();
   }
  }, { roughness: 0.84, metalness: 0.04, envMapIntensity: 1.1 }, [3, 28], 0.03);
  registerSurface(asph, 'asphalt', { rep: [3, 28], tint: '#8998aa', normalScale: 0.78, wet: true });

  const flat = (w, d, m, x, y, z)=>{
   const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
   p.rotation.x = -Math.PI/2;
   p.position.set(x, y, z);
   p.receiveShadow = true;
   return A(p);
  };
  flat(16, 154, asph, 0, 0, -50);
  streetG.userData.road = asph;

  // Road markings: double yellow centerlines, lane dividers, crosswalk, storm drains & manholes
  const lineM = mat('#aaa99f', { roughness: 0.76 });
  registerSurface(lineM, 'asphaltNormalOnly', { rep: [1, 4], normalScale: 0.55 });
  const yelM = mat('#cb9b3e', { roughness: 0.62 });
  for(let z=20;z>-120;z-=6.5){
   flat(0.11, 3.2, yelM, -0.14, 0.012, z);
   flat(0.11, 3.2, yelM, 0.14, 0.012, z);
  }
  for(const x of [-7.55, 7.55]) flat(0.16, 154, lineM, x, 0.012, -50);
  for(let x=-6.8;x<=6.8;x+=1.05) flat(0.56, 3.6, lineM, x, 0.014, -2.5);
  // Stop bar before crosswalk
  flat(7.2, 0.42, lineM, 3.8, 0.014, 0.3);

  const ironM = mat('#2a2d33', { roughness: 0.38, metalness: 0.72, envMapIntensity: 1.1 });
  for(const z of [-28, -62, -92]){
   const mh = new THREE.Mesh(new THREE.CircleGeometry(0.44, 22), ironM);
   mh.rotation.x = -Math.PI/2;
   mh.position.set(3.0, 0.015, z);
   A(mh);
  }
  for(const s of [-1, 1]) for(const z of [-14, -44, -76]){
   flat(0.65, 0.95, ironM, s*7.45, 0.015, z);
  }

  // Sidewalks using terrazzo_tiles-color.webp (weathered urban concrete paving) + beveled curbs
  const sw = tmat('sidewalk_cin', (g, w, h)=>{
   g.fillStyle = '#97938c';
   g.fillRect(0, 0, w, h);
   speck(g, w, h, 4500, ['#7b7770','#b2ada4'], 1.6);
   g.strokeStyle = 'rgba(46,44,42,.7)';
   g.lineWidth = 2;
   for(let i=0;i<=256;i+=64){
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
   }
   stains(g, w, h, 6, 'rgba(35,32,28,.28)', 42);
  }, { roughness: 0.86, envMapIntensity: 0.8 }, [2, 36], 0.018);
  registerSurface(sw, 'terrazzo', { rep: [2, 38], tint: '#b5b1aa', bumpScale: 0.015 });

  const lot = tmat('lot_cin', concDraw('#65625d'), { roughness: 0.92 }, [5, 25]);
  registerSurface(lot, 'asphaltNormalOnly', { rep: [5, 25], normalScale: 0.45 });
  const curbM = mat('#aca79e', { roughness: 0.82 });

  for(const s of [-1, 1]){
   A(box(4.1, 0.16, 154, sw, s*10.05, 0.08, -50));
   A(box(0.28, 0.19, 154, curbM, s*8.1, 0.095, -50));
   flat(13.2, 154, lot, s*18.6, 0.006, -50);
  }

  // Avenue Canyon Buildings using the 3 photographic full buildings from ./assets/fachadas.webp
  const awningCols = ['#7e2424', '#1f4438', '#263858', '#6a4a24'];
  const shopLamp = mat('#ffdda8', {emissive:col('#ffab56'),emissiveIntensity:1.85});
  const BB = (x, z, w, d, h)=>{
   const k = Math.floor(Math.random() * 3);
   const mp = FAC[k % FAC.length].clone();
   const em = EMI[k % EMI.length].clone();
   mp.needsUpdate = em.needsUpdate = true;
   const repX = Math.max(1, Math.round(Math.max(w, d) / 11));
   const repY = h > 44 ? Math.max(1, Math.round(h / 34)) : 1;
   mp.repeat.set(repX, repY);
   em.repeat.copy(mp.repeat);

   const tint = ['#f2eee8', '#e8edf4', '#f4eae2'][Math.floor(Math.random()*3)];
   const bMat = new THREE.MeshStandardMaterial({
    color: col(tint),
    map: mp,
    emissive: col('#ffffff'),
    emissiveMap: em,
    emissiveIntensity: 0.85,
    roughness: 0.64,
    metalness: 0.06,
    envMapIntensity: 0.9
   });
   registerBuildingMat(bMat, k, { repX, repY, emissiveIntensity: 0.78 });

   const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
   m.position.set(x, h/2, z);
   m.receiveShadow = true;
   A(m);
   // Parapet cap & rooftop mechanical penthouse
   A(box(w + 0.45, 0.65, d + 0.45, '#353438', x, h + 0.32, z));
   if(Math.random() < 0.6){
    A(box(w*0.35, 2.2, d*0.35, '#414046', x, h + 1.4, z));
   }

   // El escaparate ya está en la textura. Iluminar el alero sin cubrir el cristal.
   if(Math.abs(x)>20 && z>-100){
    const side = Math.sign(x), faceX = x - side*w/2;
    const aw = box(1.1, 0.12, d*0.84, mat(awningCols[Math.floor(Math.random()*awningCols.length)], { roughness: 0.82 }), faceX - side*0.52, 3.65, z);
    aw.rotation.z = side*0.22;
    A(aw);
    A(box(0.08,0.042,d*0.77,shopLamp,faceX-side*0.84,3.49,z));
   }
   if(Math.random() < 0.4){
    const g = glowSprite('#ff3030', 3.2, 0.9);
    g.position.set(x, h + 2.2, z);
    A(g);
    blinkers.push(g);
   }
  };

  for(const s of [-1, 1]){
   for(let z=18;z>-112;){
    const d = 10 + Math.random()*10;
    const w = 12 + Math.random()*8;
    const h = 22 + Math.random()*54;
    BB(s*(25 + w/2), z - d/2, w, d, h);
    z -= d + 0.6;
   }
  }
  // Dos filas escalonadas y las azoteas comparten una sola llamada de dibujo.
  const heights = [19,26,15,21,12,7,11,24,16,25,22];
  const skyline = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
   new THREE.MeshStandardMaterial({map:FAC[2],emissiveMap:EMI[2],emissive:col('#ffdbac'),
    emissiveIntensity:.78,roughness:.82}), heights.length*3);
  const building = new THREE.Matrix4();
  heights.forEach((h,i)=>{
   const x=(i-5)*9, z=-116-(i%3)*3, rear=h*.7+7;
   skyline.setMatrixAt(3*i, building.makeScale(8.1,h,8).setPosition(x,h/2,z));
   skyline.setMatrixAt(3*i+1, building.makeScale(3,1.4,4).setPosition(x+1,h+.7,z));
   skyline.setMatrixAt(3*i+2, building.makeScale(9,rear,8).setPosition(x-4,rear/2,-136));
  });
  skyline.userData.distant=true;
  A(skyline);
  for(let x=-44;x<=44;x+=14){
   BB(x, 30, 15.2, 12, 30 + Math.random()*40);
  }
  applyQuality(isLite);
 }

 // Per-floor material for destructible towers (clean vertical slice of 1 building from fachadas.webp)
 function makeTowerFloorMat(towerSlice, floorIndex, totalFloors, FAC, EMI){
  const k = towerSlice % 3;
  const mp = FAC[k % FAC.length].clone();
  const em = EMI[k % EMI.length].clone();
  mp.needsUpdate = em.needsUpdate = true;
  mp.repeat.set(1, 1 / totalFloors);
  mp.offset.set(0, floorIndex / totalFloors);
  em.repeat.copy(mp.repeat);
  em.offset.copy(mp.offset);

  const m = new THREE.MeshStandardMaterial({
   color: col('#f2efe9'),
   map: mp,
   emissive: col('#ffffff'),
   emissiveMap: em,
   emissiveIntensity: 0.82,
   roughness: 0.62,
   metalness: 0.08,
   envMapIntensity: 0.9
  });
  registerBuildingMat(m, k, {
   isTowerFloor: true,
   floorIndex,
   totalFloors,
   emissiveIntensity: 0.78
  });
  return m;
 }

 // ================= SCULPTED CINEMATIC MODELS =================

 // 1. Rivals (DAX, NYRA, EL GRIS, COLOSO, TITÁN) — articulated armored tactical silhouette + Fresnel aura/shield
 function makeRival(d, fabricTex){
  const g = new THREE.Group();
  const sk = mat('#c78d62', { roughness: 0.48, metalness: 0.02 });
  const su = fabricTex(d.suit);
  const armor = mat('#1d2028', { roughness: 0.34, metalness: 0.58, envMapIntensity: 1.2 });
  const trim = mat(d.c, { roughness: 0.25, metalness: 0.5, emissive: col(d.c), emissiveIntensity: 0.55 });
  const pa = fabricTex('#1d2026');
  const sh = mat('#141518', { roughness: 0.32, metalness: 0.35 });
  const gl = new THREE.MeshBasicMaterial({ color: col(d.c) });

  const lat = (pts, m, y, sz)=>{
   const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0], p[1])), 22), m);
   o.position.y = y;
   if(sz) o.scale.z = sz;
   g.add(o);
   return o;
  };

  // Sculpted athletic torso & pelvis
  lat([[0,0],[.17,.02],[.19,.16],[.21,.36],[.25,.53],[.23,.61],[.13,.67],[0,.68]], su, 0.95, 0.64);
  lat([[0,0],[.19,0],[.2,.1],[.18,.2],[0,.22]], pa, 0.81, 0.72);

  // Chest tactical vest / armored sternum + glowing psychic core + collar
  g.add(
   box(0.32, 0.34, 0.26, armor, 0, 1.36, 0.02),
   box(0.08, 0.12, 0.03, trim, 0, 1.4, 0.155),
   cyl(0.145, 0.17, 0.13, armor, 0, 1.62, -0.01),
   cyl(0.052, 0.06, 0.12, sk, 0, 1.67, 0),
   box(0.39, 0.06, 0.24, armor, 0, 0.96, 0),
   box(0.09, 0.05, 0.03, trim, 0, 0.96, 0.125)
  );
  // Shoulder pauldrons
  for(const s of [-1, 1]){
   const p = sph(0.11, armor, s*0.26, 1.54, 0);
   p.scale.set(1.15, 0.72, 1.0);
   g.add(p);
   g.add(box(0.06, 0.02, 0.14, trim, s*0.27, 1.58, 0));
  }
  // Flowing tactical coat tail behind legs
  const coat = new THREE.Group();
  coat.position.set(0, 0.94, -0.11);
  const cPanel = box(0.38, 0.64, 0.04, su, 0, -0.32, -0.02);
  cPanel.rotation.x = 0.14;
  coat.add(cPanel);
  g.add(coat);

  // Sculpted head with brow ridge, cyber-psychic glowing visor/eyes & hair
  const head = new THREE.Group();
  head.position.y = 1.80;
  g.add(head);
  const hd = sph(0.112, sk, 0, 0, 0);
  hd.scale.set(0.88, 1.08, 0.98);
  hd.position.z=-.026;head.add(hd,portrait(d.n==='NYRA'?2:cast++%2));
  const hair = new THREE.Mesh(
   new THREE.SphereGeometry(0.122, 18, 12, 0, Math.PI*2, 0, Math.PI/1.85),
   mat(d.n === 'EL GRIS' ? '#8c929c' : d.n === 'NYRA' ? '#162030' : '#181412', { roughness: 0.72 })
  );
  hair.position.set(0, 0.024, -0.012);
  hair.rotation.x = -0.24;
  head.add(hair);
  head.add(
   sph(0.024, sk, 0, -0.006, 0.106),
   box(0.048, 0.008, 0.01, mat('#704334'), 0, -0.052, 0.102),
   box(0.15, 0.036, 0.05, armor, 0, 0.018, 0.082)
  );
  for(const x of [-0.04, 0.04]){
   const eye = sph(0.017, gl, x, 0.018, 0.102);
   eye.add(glowSprite(d.c, 0.22, 0.75));
   head.add(eye, sph(0.022, sk, x*2.6, 0, 0));
  }

  // Articulated limbs with forearm bracers & armored boots
  const limb = (x, y, len, r, m, end, bracer)=>{
   const j = new THREE.Group();
   j.position.set(x, y, 0);
   const kn = new THREE.Group();
   kn.position.y = -len*0.5;
   kn.add(sph(r*0.92, m, 0, 0, 0), cyl(r*0.86, r*0.7, len*0.5, m, 0, -len*0.25, 0), end(len));
   if(bracer) kn.add(cyl(r*0.92, r*0.82, len*0.28, armor, 0, -len*0.32, 0));
   j.add(sph(r*1.06, m, 0, 0, 0), cyl(r, r*0.86, len*0.5, m, 0, -len*0.25, 0), kn);
   g.add(j);
   j.kn = kn;
   return j;
  };
  const hand = len=>{ const q = sph(0.046, sk, 0, -len*0.5 - 0.04, 0); q.scale.set(0.8, 1.2, 0.55); return q; };
  const boot = len=>{
   const b = new THREE.Group();
   b.add(
    cyl(0.068, 0.072, 0.18, sh, 0, -len*0.5 + 0.05, 0),
    box(0.11, 0.08, 0.24, sh, 0, -len*0.5 - 0.03, 0.05)
   );
   return b;
  };
  const aL = limb(-0.27, 1.52, 0.64, 0.056, su, hand, true);
  const aR = limb(0.27, 1.52, 0.64, 0.056, su, hand, true);
  const lL = limb(-0.105, 0.90, 0.86, 0.076, pa, boot, false);
  const lR = limb(0.105, 0.90, 0.86, 0.076, pa, boot, false);
  aL.kn.rotation.x = aR.kn.rotation.x = -0.25;
  lL.kn.rotation.x = lR.kn.rotation.x = 0.12;

  g.traverse(q=>{ if(q.isMesh) q.castShadow = true; });

  // Fresnel Psychic Aura & Hex Energy Shield (fully compatible with rivalAI!)
  const aura = makeFresnelMesh(new THREE.SphereGeometry(1, 24, 18), d.c, 0.12, false);
  aura.scale.set(0.76, 1.15, 0.66);
  aura.position.y = 1.2;
  g.add(aura);

  const shield = makeFresnelMesh(new THREE.SphereGeometry(1.18, 28, 20), '#7ad0ff', 0, true);
  shield.position.y = 1.12;
  g.add(shield);

  // Swirling telekinetic energy orb
  const orb = sph(0.14, new THREE.MeshBasicMaterial({ color: col('#ffffff') }), 0.32, 1.22, 0.54);
  orb.add(glowSprite(d.c, 1.5, 0.95), glowSprite('#ffffff', 0.55, 0.85));
  orb.visible = false;
  g.add(orb);

  S.add(g);
  return { g, aL, aR, lL, lR, aura, shield, orb, coat };
 }

 // 2. Police & Bank Robbers (copGroup) — sculpted humanoid with tactical vest/balaclava/cap
 // Preserves exact userData.arm, userData.gun, userData.glint & height bounds!
 function copGroup(o){
  const Rflag = o && o.rob;
  const g = new THREE.Group();
  const uni = mat(Rflag ? '#1b1d22' : '#24355a', { roughness: 0.72 });
  const vest = mat(Rflag ? '#111216' : '#161e30', { roughness: 0.58, metalness: 0.18 });
  const dk = mat(Rflag ? '#101114' : '#161d2c', { roughness: 0.78 });
  const sk = mat(Rflag ? '#22242a' : '#c28b67', { roughness: 0.54 });
  const skinReal = mat('#c28b67', { roughness: 0.54 });
  const bl = mat('#101114', { roughness: 0.34, metalness: 0.35 });
  const metal = mat('#4e545e', { roughness: 0.3, metalness: 0.75 });
  const badge = mat('#e2bc54', { roughness: 0.24, metalness: 0.85 });

  // Sculpted legs & tactical boots (feet flush at y = -0.90)
  for(const x of [-0.105, 0.105]){
   g.add(
    cyl(0.082, 0.068, 0.44, dk, x, -0.24, 0),
    cyl(0.068, 0.058, 0.42, dk, x, -0.64, 0),
    box(0.13, 0.11, 0.26, bl, x, -0.845, 0.04)
   );
  }
  // Pelvis, torso, tactical vest, utility belt, pouches
  g.add(
   box(0.36, 0.16, 0.22, dk, 0, -0.04, 0),
   box(0.42, 0.54, 0.23, uni, 0, 0.24, 0),
   box(0.44, 0.40, 0.26, vest, 0, 0.26, 0),
   box(0.44, 0.07, 0.26, bl, 0, -0.02, 0),
   box(0.08, 0.09, 0.05, bl, -0.17, -0.02, 0.13),
   box(0.08, 0.09, 0.05, bl, 0.17, -0.02, 0.13)
  );
  if(Rflag){
   // Robber tactical harness & chest magazines
   g.add(
    box(0.09, 0.13, 0.05, bl, -0.1, 0.22, 0.145),
    box(0.09, 0.13, 0.05, bl, 0.01, 0.22, 0.145),
    box(0.09, 0.13, 0.05, bl, 0.12, 0.22, 0.145)
   );
   const strap = box(0.07, 0.58, 0.28, mat('#2c2e34', { roughness: 0.8 }), 0, 0.24, 0);
   strap.rotation.z = 0.52;
   g.add(strap);
  } else {
   // Police brass badge, collar & shoulder radio
   g.add(
    box(0.065, 0.075, 0.02, badge, -0.12, 0.35, 0.135),
    box(0.07, 0.025, 0.02, badge, 0.11, 0.34, 0.135),
    box(0.05, 0.11, 0.05, bl, 0.18, 0.44, 0.08),
    cyl(0.01, 0.01, 0.16, bl, 0.18, 0.55, 0.08)
   );
  }

  // Neck & sculpted head
  g.add(cyl(0.052, 0.06, 0.1, Rflag ? sk : skinReal, 0, 0.54, 0));
  const head = sph(0.115, sk, 0, 0.64, 0);
  head.scale.set(0.9, 1.08, 0.98);
  g.add(head);

  if(Rflag){
   // Ski-mask eye slit showing eyes & dark knit beanie
   g.add(
    box(0.11, 0.036, 0.03, skinReal, 0, 0.66, 0.098),
    sph(0.013, bl, -0.032, 0.66, 0.112),
    sph(0.013, bl, 0.032, 0.66, 0.112),
    cyl(0.115, 0.12, 0.07, vest, 0, 0.74, 0)
   );
  } else {
   head.position.z=-.028;const face=portrait(cast++%2);face.position.y=.64;g.add(face);
   // Police peaked cap with brass emblem & sunglasses
   g.add(
    cyl(0.135, 0.122, 0.085, dk, 0, 0.755, -0.005),
    box(0.22, 0.022, 0.14, bl, 0, 0.72, 0.105),
    box(0.045, 0.045, 0.02, badge, 0, 0.76, 0.122),
    box(0.13, 0.034, 0.03, bl, 0, 0.655, 0.102)
   );
  }

  // Articulated arms
  const arm = x=>{
   const a = new THREE.Group();
   a.position.set(x, 0.45, 0);
   a.add(
    sph(0.064, uni, 0, 0, 0),
    cyl(0.058, 0.05, 0.28, uni, 0, -0.14, 0),
    sph(0.05, uni, 0, -0.28, 0),
    cyl(0.05, 0.042, 0.26, uni, 0, -0.41, 0),
    sph(0.048, Rflag ? bl : skinReal, 0, -0.56, 0)
   );
   g.add(a);
   return a;
  };
  arm(-0.27).rotation.x = -0.14;
  const ar = arm(0.27);

  // Detailed sidearm in right hand
  const gun = new THREE.Group();
  gun.position.set(0, -0.66, 0.03);
  gun.add(
   box(0.045, 0.22, 0.065, metal, 0, -0.02, 0.01),
   box(0.042, 0.08, 0.095, bl, 0, 0.04, -0.03)
  );
  ar.add(gun);
  const gl = glowSprite('#ff3030', 0.9, 0);
  gl.position.set(0, -0.82, 0.03);
  ar.add(gl);

  g.userData.arm = ar;
  g.userData.gun = gun;
  g.userData.glint = gl;
  return g;
 }

 // 3. Sculpted Vehicles (Cars, Taxis, Patrol Cruisers, Buses)
 const PAINT = ['#b8bcc4','#1c1f26','#8c1b1e','#1e3b6e','#e8e6e0','#2b4d38','#c99928','#535862'];
 function makeWheel(r, w){
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), mat('#141518', { roughness: 0.78 }));
  tire.rotation.z = Math.PI/2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r*0.62, r*0.62, w + 0.015, 14), mat('#b9c0ca', { roughness: 0.24, metalness: 0.85, envMapIntensity: 1.3 }));
  rim.rotation.z = Math.PI/2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r*0.2, r*0.2, w + 0.03, 10), mat('#2a2d34', { roughness: 0.35, metalness: 0.7 }));
  hub.rotation.z = Math.PI/2;
  wg.add(tire, rim, hub);
  return wg;
 }

 function carGroup(o){
  const taxi = o && o.taxi;
  const c = taxi ? '#e5ae14' : PAINT[Math.floor(Math.random()*PAINT.length)];
  const body = mat(c, { roughness: 0.2, metalness: 0.55, envMapIntensity: 1.35 });
  const glass = mat('#101722', { roughness: 0.06, metalness: 0.35, envMapIntensity: 1.65 });
  const trim = mat('#181a1f', { roughness: 0.55, metalness: 0.2 });
  const chrome = mat('#cfd6df', { roughness: 0.16, metalness: 0.9, envMapIntensity: 1.4 });
  const g = new THREE.Group(), W = 1.9, D = 4.2;

  // Lower body, sculpted hood/trunk, sloped cabin & roof
  g.add(
   box(W, 0.54, D, body, 0, -0.2, 0),
   box(W*0.92, 0.14, D*0.94, body, 0, 0.1, 0),
   box(W*0.84, 0.46, D*0.48, glass, 0, 0.37, -0.14),
   box(W*0.82, 0.07, D*0.42, body, 0, 0.62, -0.14),
   // Front & rear bumpers + chrome grille
   box(W*1.02, 0.2, 0.28, trim, 0, -0.4, D/2 - 0.06),
   box(W*1.02, 0.2, 0.28, trim, 0, -0.4, -D/2 + 0.06),
   box(W*0.56, 0.16, 0.06, chrome, 0, -0.16, D/2 + 0.01),
   // Side mirrors
   box(0.14, 0.09, 0.12, body, -W*0.51, 0.22, 0.65),
   box(0.14, 0.09, 0.12, body, W*0.51, 0.22, 0.65)
  );
  // Sloped windshield & rear glass panels
  const wf = box(W*0.82, 0.52, 0.06, glass, 0, 0.36, 0.94); wf.rotation.x = -0.58;
  const wr = box(W*0.82, 0.52, 0.06, glass, 0, 0.36, -1.22); wr.rotation.x = 0.58;
  g.add(wf, wr);

  for(const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]){
   const w = makeWheel(0.36, 0.26);
   w.position.set(x*W/2*0.92, -0.36, z*D*0.32);
   g.add(w);
  }
  const hl = new THREE.MeshBasicMaterial({ color: col('#fff5d6') });
  const tl = new THREE.MeshBasicMaterial({ color: col('#ff241c') });
  for(const x of [-0.66, 0.66]){
   const hlm = box(0.36, 0.14, 0.05, hl, x, -0.08, D/2 + 0.02);
   hlm.add(glowSprite('#ffe6a8', 0.9, 0.45));
   const tlm = box(0.38, 0.12, 0.05, tl, x, -0.06, -D/2 - 0.02);
   tlm.add(glowSprite('#ff2a20', 0.75, 0.42));
   g.add(hlm, tlm);
  }
  if(taxi){
   const sign = box(0.54, 0.18, 0.24, new THREE.MeshBasicMaterial({ color: col('#fff0a8') }), 0, 0.74, -0.14);
   sign.add(glowSprite('#ffd868', 0.9, 0.45));
   g.add(sign);
  }
  return g;
 }

 function patrolGroup(){
  const g = new THREE.Group(), W = 1.9, D = 4.4;
  const wh = mat('#eceef2', { roughness: 0.2, metalness: 0.35, envMapIntensity: 1.3 });
  const bk = mat('#13161c', { roughness: 0.22, metalness: 0.45, envMapIntensity: 1.3 });
  const glass = mat('#101722', { roughness: 0.06, metalness: 0.35, envMapIntensity: 1.65 });
  const trim = mat('#181a1f', { roughness: 0.55 });
  const stripe = mat('#1b4fd6', { roughness: 0.32, metalness: 0.25 });

  g.add(
   box(W, 0.56, D, wh, 0, -0.2, 0),
   box(W*1.01, 0.34, D*0.52, bk, 0, -0.22, -0.05),
   box(W*1.02, 0.08, D*0.98, stripe, 0, -0.02, 0),
   box(W*0.86, 0.48, D*0.48, glass, 0, 0.36, -0.15),
   box(W*0.82, 0.07, D*0.44, wh, 0, 0.62, -0.15),
   box(W*1.01, 0.2, 0.28, trim, 0, -0.42, D/2 - 0.06),
   box(W*1.01, 0.2, 0.28, trim, 0, -0.42, -D/2 + 0.06),
   // Heavy pursuit front push-bar
   box(1.15, 0.07, 0.08, trim, 0, -0.16, D/2 + 0.14),
   box(0.08, 0.42, 0.14, trim, -0.46, -0.26, D/2 + 0.1),
   box(0.08, 0.42, 0.14, trim, 0.46, -0.26, D/2 + 0.1)
  );
  const wf = box(W*0.84, 0.52, 0.06, glass, 0, 0.36, 0.96); wf.rotation.x = -0.56;
  const wr = box(W*0.84, 0.52, 0.06, glass, 0, 0.36, -1.26); wr.rotation.x = 0.56;
  g.add(wf, wr);

  for(const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]){
   const w = makeWheel(0.36, 0.26);
   w.position.set(x*W/2*0.92, -0.38, z*D*0.32);
   g.add(w);
  }
  // Roof lightbar (preserves g.userData.lb = [rs, bs])
  g.add(box(1.16, 0.09, 0.32, bk, 0, 0.7, -0.15));
  const r = box(0.44, 0.13, 0.26, new THREE.MeshBasicMaterial({ color: col('#ff2030') }), -0.29, 0.79, -0.15);
  const b = box(0.44, 0.13, 0.26, new THREE.MeshBasicMaterial({ color: col('#245aff') }), 0.29, 0.79, -0.15);
  const rs = glowSprite('#ff2030', 3.8, 1);
  const bs = glowSprite('#3068ff', 3.8, 1);
  r.add(rs); b.add(bs);
  g.add(r, b);

  const hl = new THREE.MeshBasicMaterial({ color: col('#fff6dc') });
  for(const x of [-0.66, 0.66]){
   const hlm = box(0.36, 0.14, 0.05, hl, x, -0.06, D/2 + 0.02);
   hlm.add(glowSprite('#ffe8b0', 1.1, 0.55));
   g.add(hlm);
  }
  g.userData.lb = [rs, bs];
  return g;
 }

 function busGroup(){
  const c = ['#c42e28', '#255fb8', '#d9981e'][Math.floor(Math.random()*3)];
  const body = mat(c, { roughness: 0.26, metalness: 0.35, envMapIntensity: 1.25 });
  const trim = mat('#e4e6ea', { roughness: 0.35, metalness: 0.25 });
  const glass = mat('#0e1520', { roughness: 0.06, metalness: 0.35, envMapIntensity: 1.65 });
  const g = new THREE.Group(), W = 2.5, H = 2.9, D = 10;

  g.add(
   box(W, H*0.54, D, body, 0, -H*0.21, 0),
   box(W*1.01, 0.16, D*1.005, trim, 0, -H*0.02, 0),
   box(W*1.01, H*0.32, D*0.96, glass, 0, H*0.22, 0),
   box(W, H*0.12, D, body, 0, H*0.43, 0),
   box(W*0.86, 0.2, D*0.38, trim, 0, H*0.54, -0.8),
   box(W*0.86, 0.16, D*0.22, trim, 0, H*0.52, 2.5),
   box(W*0.82, 0.42, 0.06, new THREE.MeshBasicMaterial({ color: col('#ffbe38') }), 0, H*0.4, D/2 + 0.02)
  );
  // Window mullions along bus sides
  for(let z=-3.8;z<=3.8;z+=1.9){
   g.add(box(W*1.02, H*0.32, 0.12, mat('#181a1f', { roughness: 0.5 }), 0, H*0.22, z));
  }
  for(const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]){
   const w = makeWheel(0.5, 0.3);
   w.position.set(x*W/2*0.9, -H/2 + 0.5, z*D*0.33);
   g.add(w);
  }
  const hl = new THREE.MeshBasicMaterial({ color: col('#fff4d0') });
  for(const x of [-0.86, 0.86]){
   const hlm = box(0.36, 0.18, 0.06, hl, x, -H*0.32, D/2 + 0.02);
   hlm.add(glowSprite('#ffe6a8', 1.1, 0.45));
   g.add(hlm);
  }
  return g;
 }

 // 4. Weapons & Detailed Props
 function pistolGroup(){
  const g = new THREE.Group();
  const slide = mat('#323740', { roughness: 0.26, metalness: 0.82, envMapIntensity: 1.35 });
  const grip = mat('#191b1f', { roughness: 0.65, metalness: 0.15 });
  const barrel = mat('#7c838e', { roughness: 0.22, metalness: 0.88 });
  g.add(
   box(0.068, 0.078, 0.33, slide, 0, 0.045, 0.05),
   box(0.058, 0.16, 0.082, grip, 0, -0.065, -0.07),
   box(0.028, 0.028, 0.09, barrel, 0, 0.045, 0.24),
   box(0.018, 0.018, 0.02, mat('#5dff9a', { emissive: '#5dff9a', emissiveIntensity: 0.7 }), 0, 0.09, 0.19),
   box(0.022, 0.045, 0.065, grip, 0, -0.015, 0.01)
  );
  return g;
 }

 // Shared reusable materials for repeatable weapon/prop/street builders (no registry leaks)
 const swordHiltMat = new THREE.MeshStandardMaterial({ color: col('#4a3220'), roughness: 0.68 });
 registerSurface(swordHiltMat, 'oak', { rep: [1, 1], tint: '#6e4a2e', bumpScale: 0.012 });
 const deskOakMat = tmat('bank_desk_oak', woodDraw('#684126'), { roughness: 0.42, metalness: 0.05, envMapIntensity: 0.95 });
 registerSurface(deskOakMat, 'oak', { rep: [2, 1], tint: '#966846', bumpScale: 0.014 });
 const bancaOakMat = tmat('banca_oak', woodDraw('#6e4e2d'), { roughness: 0.62 });
 registerSurface(bancaOakMat, 'oak', { rep: [2, 1], tint: '#9a704c', bumpScale: 0.015 });
 const streetConeMat = new THREE.MeshBasicMaterial({
  map: beamTex,
  color: col('#ffd694'),
  transparent: true,
  opacity: 0.12,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide
 });

 function swordGroup(){
  const g = new THREE.Group();
  const bl = mat('#e8eef5', { roughness: 0.12, metalness: 0.92, envMapIntensity: 1.6 });
  const guard = mat('#d4ac48', { roughness: 0.24, metalness: 0.85, envMapIntensity: 1.4 });
  g.add(
   box(0.046, 0.011, 0.86, bl, 0, 0, 0.31),
   box(0.014, 0.016, 0.84, mat('#8a98a8', { roughness: 0.2, metalness: 0.9 }), 0, 0, 0.30),
   box(0.22, 0.042, 0.04, guard, 0, 0, -0.13),
   cyl(0.024, 0.022, 0.23, swordHiltMat, 0, 0, -0.26).rotateX(Math.PI/2),
   sph(0.028, guard, 0, 0, -0.38)
  );
  const gl = glowSprite('#bfe6ff', 0.6, 0.55);
  gl.position.z = 0.62;
  g.add(gl);
  return g;
 }

 function knifeGroup(){
  const g = new THREE.Group();
  const bl = mat('#dfe6ee', { roughness: 0.14, metalness: 0.9, envMapIntensity: 1.5 });
  const bolster = mat('#787f88', { roughness: 0.3, metalness: 0.8 });
  const grip = mat('#1a1b1f', { roughness: 0.65 });
  g.add(
   box(0.034, 0.01, 0.24, bl, 0, 0, 0.07),
   box(0.045, 0.032, 0.025, bolster, 0, 0, -0.05),
   box(0.038, 0.028, 0.12, grip, 0, 0, -0.12)
  );
  return g;
 }

 function batonGroup(){
  const g = new THREE.Group();
  const m = mat('#17191e', { roughness: 0.42, metalness: 0.35 });
  const tip = mat('#3e434d', { roughness: 0.3, metalness: 0.7 });
  g.add(
   cyl(0.024, 0.026, 0.58, m, 0, 0, 0).rotateX(Math.PI/2),
   cyl(0.026, 0.026, 0.05, tip, 0, 0, 0.29).rotateX(Math.PI/2),
   box(0.13, 0.042, 0.044, m, 0.04, 0, -0.12)
  );
  return g;
 }

 function deskGroup(){
  const g = new THREE.Group();
  const w = deskOakMat;
  const brass = mat('#c8a148', { roughness: 0.28, metalness: 0.8 });
  const dark = mat('#181b20', { roughness: 0.45, metalness: 0.3 });
  g.add(
   box(1.6, 0.08, 0.82, w, 0, 0.36, 0),
   box(0.08, 0.72, 0.76, w, -0.76, 0, 0),
   box(0.08, 0.72, 0.76, w, 0.76, 0, 0),
   box(1.46, 0.52, 0.05, w, 0, 0.08, -0.34),
   // Monitor, green blotter & brass lamp
   box(0.42, 0.26, 0.035, dark, -0.15, 0.56, -0.2),
   box(0.38, 0.22, 0.01, new THREE.MeshBasicMaterial({ color: col('#4da2d8') }), -0.15, 0.56, -0.18),
   box(0.06, 0.1, 0.06, dark, -0.15, 0.43, -0.2),
   box(0.45, 0.012, 0.28, mat('#1e4a32', { roughness: 0.8 }), 0.25, 0.408, 0.08),
   cyl(0.06, 0.08, 0.2, brass, 0.55, 0.5, -0.22)
  );
  return g;
 }

 function atmGroup(){
  const g = new THREE.Group();
  const body = mat('#36404d', { roughness: 0.38, metalness: 0.55, envMapIntensity: 1.15 });
  const trim = mat('#1b2028', { roughness: 0.42, metalness: 0.45 });
  const scr = new THREE.MeshBasicMaterial({ color: col('#56b8ff') });
  g.add(
   box(0.82, 1.7, 0.62, body, 0, 0, 0),
   box(0.62, 0.5, 0.05, trim, 0, 0.38, 0.30),
   box(0.50, 0.36, 0.02, scr, 0, 0.38, 0.325),
   box(0.52, 0.18, 0.12, trim, 0, 0.04, 0.34),
   box(0.32, 0.04, 0.04, mat('#0f1114'), 0, -0.2, 0.32),
   box(0.78, 0.14, 0.04, mat('#c8a148', { roughness: 0.3, metalness: 0.7 }), 0, 0.74, 0.31)
  );
  const sg = glowSprite('#56b8ff', 1.2, 0.35);
  sg.position.set(0, 0.38, 0.36);
  g.add(sg);
  return g;
 }

 function safeGroup(){
  const g = new THREE.Group();
  const m = mat('#32373e', { roughness: 0.34, metalness: 0.72, envMapIntensity: 1.25 });
  const brass = mat('#d0a848', { roughness: 0.24, metalness: 0.85 });
  g.add(box(0.92, 1.0, 0.82, m, 0, 0, 0), box(0.8, 0.88, 0.06, mat('#282c32', { roughness: 0.38, metalness: 0.7 }), 0, 0, 0.41));
  const d = cyl(0.16, 0.16, 0.06, brass, -0.05, 0.05, 0.45);
  d.rotation.x = Math.PI/2;
  g.add(d, box(0.05, 0.22, 0.06, mat('#aeb5bf', { roughness: 0.25, metalness: 0.85 }), 0.28, 0, 0.45));
  return g;
 }

 const canvasWeave=texLoader.load('./assets/tejido.webp');
 canvasWeave.encoding=THREE.sRGBEncoding;canvasWeave.wrapS=canvasWeave.wrapT=THREE.RepeatWrapping;canvasWeave.repeat.set(2,2);
 const bagFabric=new THREE.MeshStandardMaterial({map:canvasWeave,color:col('#645e4c'),roughness:.86});
 const webbing=mat('#393b32',{roughness:.91});
 function bagGroup(){
  const g=new THREE.Group();
  const shell=sph(.255,bagFabric,0,-.025,0);shell.scale.set(1.12,.80,.9);g.add(shell);
  for(const x of [-.15,.15]){
   const strap=new THREE.Mesh(new THREE.TorusGeometry(.188,.018,6,28),webbing);
   strap.rotation.y=Math.PI/2;strap.position.set(x,-.018,0);strap.scale.set(1.05,.94,1);g.add(strap);
  }
  const loop=new THREE.Mesh(new THREE.TorusGeometry(.091,.012,6,20,Math.PI),webbing);
  loop.position.set(0,.162,0);loop.scale.y=.75;g.add(loop);
  g.add(box(.31,.012,.012,'#6c7066',0,.171,.038));
  return g;
 }

 function plantGroup(){
  const g = new THREE.Group();
  const pot = mat('#8d583a', { roughness: 0.65 });
  const soil = mat('#2a1d14', { roughness: 0.95 });
  const lf = mat('#2a6e36', { roughness: 0.52 });
  g.add(
   cyl(0.23, 0.17, 0.46, pot, 0, -0.28, 0),
   cyl(0.25, 0.24, 0.06, pot, 0, -0.05, 0),
   cyl(0.21, 0.21, 0.02, soil, 0, -0.04, 0)
  );
  for(let i=0;i<8;i++){
   const a = (i/8)*Math.PI*2;
   const l = sph(0.18, lf, Math.cos(a)*0.16, 0.08 + (i%3)*0.12, Math.sin(a)*0.16);
   l.scale.set(0.85, 1.85, 0.42);
   l.rotation.set(Math.sin(a)*0.35, -a, Math.cos(a)*0.35);
   g.add(l);
  }
  return g;
 }

 function barGroup(){
  const g = new THREE.Group();
  const gm = mat('#eab946', { roughness: 0.16, metalness: 0.94, envMapIntensity: 1.65 });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.3, 4), gm);
  b.rotation.z = Math.PI/2;
  b.rotation.x = Math.PI/4;
  b.scale.set(0.55, 1.0, 0.82);
  g.add(b);
  return g;
 }

 function postGroup(){
  const g = new THREE.Group();
  const gl = mat('#d0a848', { roughness: 0.22, metalness: 0.88, envMapIntensity: 1.4 });
  g.add(cyl(0.036, 0.04, 0.95, gl, 0, 0, 0), cyl(0.17, 0.18, 0.05, gl, 0, -0.46, 0), sph(0.062, gl, 0, 0.5, 0));
  return g;
 }

 function posteGroup(){
  const g = new THREE.Group();
  const m = mat('#282c34', { roughness: 0.4, metalness: 0.68, envMapIntensity: 1.15 });
  g.add(
   cyl(0.16, 0.20, 0.45, m, 0, -2.78, 0),
   cyl(0.065, 0.11, 6.0, m, 0, 0, 0),
   box(0.08, 0.08, 1.48, m, 0, 2.9, 0.72),
   box(0.34, 0.13, 0.54, m, 0, 2.86, 1.38)
  );
  const b = box(0.26, 0.04, 0.42, new THREE.MeshBasicMaterial({ color: col('#ffe4a6') }), 0, 2.78, 1.38);
  b.add(glowSprite('#ffd484', 3.4, 0.72));
  g.add(b);
  // Volumetric warm streetlight cone (shared material toggled cleanly in Lite mode)
  const cone = new THREE.Mesh(
   new THREE.ConeGeometry(2.3, 5.4, 16, 1, true),
   streetConeMat
  );
  cone.position.set(0, 0.1, 1.38);
  g.add(cone);
  return g;
 }

 function semGroup(){
  const g = new THREE.Group();
  const m = mat('#282c34', { roughness: 0.42, metalness: 0.65 });
  g.add(
   cyl(0.07, 0.095, 4.4, m, 0, 0, 0),
   box(0.38, 1.04, 0.32, mat('#16181c', { roughness: 0.45, metalness: 0.4 }), 0, 1.6, 0.2)
  );
  const on = Math.floor(Math.random()*3);
  ['#ff2a20', '#ffb020', '#30ff70'].forEach((c, i)=>{
   const yy = 1.92 - i*0.32;
   // Hood visor over each signal lens
   g.add(box(0.22, 0.03, 0.14, m, 0, yy + 0.11, 0.39));
   const l = sph(0.1, new THREE.MeshBasicMaterial({ color: col(i === on ? c : '#202226') }), 0, yy, 0.36);
   if(i === on) l.add(glowSprite(c, 1.4, 0.85));
   g.add(l);
  });
  return g;
 }

 function hidGroup(){
  const g = new THREE.Group();
  const m = mat('#b2281e', { roughness: 0.36, metalness: 0.35, envMapIntensity: 1.1 });
  const cap = mat('#8a1e16', { roughness: 0.4, metalness: 0.4 });
  g.add(
   cyl(0.15, 0.18, 0.58, m, 0, -0.05, 0),
   sph(0.15, m, 0, 0.24, 0),
   cyl(0.045, 0.055, 0.09, cap, 0, 0.38, 0),
   cyl(0.055, 0.055, 0.42, cap, 0, 0.06, 0).rotateZ(Math.PI/2)
  );
  return g;
 }

 function boteGroup(){
  const g = new THREE.Group();
  const m = mat('#275237', { roughness: 0.5, metalness: 0.35 });
  const rim = mat('#1b3826', { roughness: 0.4, metalness: 0.5 });
  g.add(cyl(0.27, 0.24, 0.88, m, 0, 0, 0), cyl(0.30, 0.29, 0.08, rim, 0, 0.45, 0));
  return g;
 }

 function bancaGroup(){
  const g = new THREE.Group();
  const w = bancaOakMat;
  const m = mat('#262a30', { roughness: 0.42, metalness: 0.68 });
  g.add(
   box(1.62, 0.06, 0.46, w, 0, 0.05, 0),
   box(1.62, 0.36, 0.055, w, 0, 0.31, -0.22),
   box(0.06, 0.46, 0.42, m, -0.7, -0.2, 0),
   box(0.06, 0.46, 0.42, m, 0.7, -0.2, 0),
   box(0.06, 0.06, 0.42, m, -0.7, 0.22, -0.02),
   box(0.06, 0.06, 0.42, m, 0.7, 0.22, -0.02)
  );
  return g;
 }

 // Upgraded Launcher & Crate Oak Hooks
 function upgradeLauncher(launcher){
  while(launcher.children.length) launcher.remove(launcher.children[0]);
  const ch = mat('#323842', { roughness: 0.36, metalness: 0.72, envMapIntensity: 1.25 });
  const br = mat('#5c6574', { roughness: 0.24, metalness: 0.86, envMapIntensity: 1.4 });
  const ac = mat('#ff3a30', { roughness: 0.25, emissive: '#ff2218', emissiveIntensity: 0.9 });
  const barrel = cyl(0.2, 0.24, 1.1, br, 0, 1.2, 0.34);
  barrel.rotation.x = Math.PI/2.6;
  launcher.add(
   box(1.3, 0.96, 1.25, ch, 0, 0.48, 0),
   box(1.4, 0.14, 1.35, mat('#1e2228', { roughness: 0.5, metalness: 0.6 }), 0, 0.07, 0),
   barrel,
   box(0.32, 0.12, 0.06, ac, 0, 0.74, 0.63)
  );
  const g = glowSprite('#ff4430', 0.9, 0.65);
  g.position.set(0, 0.74, 0.68);
  launcher.add(g);
 }

 // Register wood crate materials so oak_veneer_01-color.webp upgrades them automatically (idempotent)
 function upgradeCrateMat(m, tint){
  if(m.userData && m.userData._cinCrate) return m;
  m.userData = Object.assign(m.userData || {}, { _cinCrate: 1 });
  return registerSurface(m, 'oakCrate', { tint });
 }

 // ================= PER-FRAME CINEMATIC UPDATE
 function update(dt, state){
  const t = performance.now() * 0.001;
  if(skyMesh && skyMesh.visible){
   skyMesh.material.uniforms.uTime.value = state.skyTime ?? t;
  }

  // Time-stop CSS visual cue
  const ts = state.stopK < 0.85;
  if(document.body.classList.contains('timestop') !== ts){
   document.body.classList.toggle('timestop', ts);
  }

  // Subtle bank sunbeam dust shimmer
  if(currentArena === 'bank' && !isLite){
   for(let i=0;i<bankBeams.length;i++){
    bankBeams[i].material.opacity = 0.13 + Math.sin(t*0.6 + i*1.7)*0.03;
   }
  }

  // Rival dynamic aura bounce light & coat sway
  if(!isLite && state.riv && state.rv && state.gameState !== 'menu'){
   const rp = state.riv.p;
   rivalLight.position.set(rp.x, rp.y + 1.5, rp.z + 1.2);
   rivalLight.color.copy(col(state.riv.state === 'wind' ? '#ff3a28' : state.riv.c));
   const targetInt = state.riv.state === 'wind' ? 3.2 : 1.55;
   rivalLight.intensity += (targetInt - rivalLight.intensity) * Math.min(1, dt * 8);
   if(state.rv.coat){
    state.rv.coat.rotation.x = 0.08 + Math.sin(t*2.8)*0.08;
   }
  } else {
   rivalLight.intensity *= 0.85;
  }

  // Patrol siren red/blue street bounce light
  if(!isLite && currentArena === 'streets' && state.objs){
   let patrol = null;
   for(let i=0;i<state.objs.length;i++){
    const o = state.objs[i];
    if(o.alive && o.kind === 'patrulla'){ patrol = o; break; }
   }
   if(patrol){
    const blink = ((t*5)|0) % 2;
    sirenLight.position.set(patrol.p.x, patrol.p.y + 1.6, patrol.p.z);
    sirenLight.color.copy(col(blink ? '#ff2438' : '#2a64ff'));
    sirenLight.intensity = 2.6;
   } else {
    sirenLight.intensity *= 0.85;
   }
  } else {
   sirenLight.intensity = 0;
  }

  // Camera FOV remains strictly fixed across all modes, powers, time-stop, and impacts.
 }

 // ================= LITE MODE QUALITY SCALING
 function applyQuality(lite){
  isLite = !!lite;
  document.body.classList.toggle('lite', isLite);
  currentAniso = isLite ? Math.min(2, maxAniso) : maxAniso;

  for(let i=0;i<allManagedTex.length;i++){
   allManagedTex[i].anisotropy = currentAniso;
   allManagedTex[i].needsUpdate = true;
  }
  for(let i=0;i<volumetricMeshes.length;i++){
   volumetricMeshes[i].visible = !isLite;
  }
  streetConeMat.visible = !isLite;
  for(let i=0;i<practicalLights.length;i++){
   const p = practicalLights[i];
   p.light.intensity = (isLite && !p.keepInLite) ? 0 : (isLite ? p.base * 0.85 : p.base);
  }
  if(isLite){
   rivalLight.intensity = 0;
   sirenLight.intensity = 0;
  }
 }

 return {
  installSkyDome,
  applyArenaMood,
  buildRooftop,
  buildBankScene,
  buildStreetScene,
  makeTowerFloorMat,
  upgradeLauncher,
  upgradeCrateMat,
  update,
  applyQuality,
  models: {
   makeRival,
   copGroup,
   carGroup,
   patrolGroup,
   busGroup,
   pistolGroup,
   swordGroup,
   knifeGroup,
   batonGroup,
   deskGroup,
   atmGroup,
   safeGroup,
   bagGroup,
   plantGroup,
   barGroup,
   postGroup,
   posteGroup,
   semGroup,
   hidGroup,
   boteGroup,
   bancaGroup
  }
 };
}

window.createCinematic = createCinematic;
})();
