// Solo los ficheros de La avenida y las versiones fijadas del detector.
// Las imágenes de la cámara nunca pasan por el almacenamiento sin conexión.
(()=>{
 const base=new URL('./',location.href);
 const prefix='mente-avenida:'+base.pathname+':';
 const key=prefix+'42';
 const url=path=>new URL(path,base).href;
 const assets=[
  'index.html','juego.webmanifest','sin-red.js?v=42',
  'cinematic.css?v=26','enfoque.css?v=42','portrait-head.js','cinematic.js?v=30',
  'vehicles.js?v=40','humans.js?v=30','rainy-avenue.js?v=41','enfoque.js?v=42','camara.js?v=39','vuelo.js?v=39',
  'environment-art.js','energia.js?v=41','resonancia.js?v=33','actores.js?v=42','tormenta.js?v=37','onda.js?v=41','rafaga.js?v=39','manzanas.js?v=40','ciudad-libre.js?v=40',
  'taller.js?v=42','movimiento.js?v=42','puente.js?v=42','elementos-fx.js?v=41','elementos.js?v=42','pulso.js?v=42','avenida.js?v=42',
  'distrito.js?v=41','impactos.js?v=42','lluvia.js?v=35',
  'vendor/three-r128.min.js','vendor/GLTFLoader-r128.js','vendor/rapier.mjs',
  ...['icono-192.png','icono-512.png','simbolo.svg','guante.glb?v=35','nyra.glb','avenida.webp','acera.webp','desgaste.png',
   'asphalt_04-color.webp','asphalt_04-normal.webp','terrazzo_tiles-color.webp','oak_veneer_01-color.webp',
   'fachadas.webp','cielo-avenida.webp','yeso.webp','tejido.webp','rostros.webp','corteza.webp','ramaje.webp'
  ].map(file=>'assets/'+file)
 ].map(url);
 const mp='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
 const vision=new Map([
  [mp+'vision_bundle.mjs','538oH5YZFQ2TcCPDVbrhcOkSDjueQ/HiOip77gcZdmk='],
  [mp+'wasm/vision_wasm_internal.js','lEDPDMDOohgA4xWB7DKu7cxfv530UJeWu8fT+Z5Sq5w='],
  [mp+'wasm/vision_wasm_internal.wasm','+CqObAXgikTMn55+xfhFk1vLsbFQDr6ML0gS+04pF9w='],
  [mp+'wasm/vision_wasm_nosimd_internal.js','q+m2++r4b8tTpe3OOSbILMsGGeGP7U2dnOVh7n9V4FQ='],
  [mp+'wasm/vision_wasm_nosimd_internal.wasm','OLYf6rL9eTTgXL6faLqjCJeKXjt/hcGRO7iuibjvi5c='],
  ['https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
   'ZBhOIpsmMQe8K4BMZiXbE0H/K7cxh0sLzC/mVE4Lyf8='],
  ['https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
   '+8KjAIDDxVcJO13fwzRpgTLrNBBEzO4yLM+LzzYHzeE=']
 ]);

 if(typeof document==='undefined'){
  self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
  self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
  self.addEventListener('fetch',event=>{
   const req=event.request;
   if(req.method!=='GET')return;
   const path=req.url===base.href?url('index.html'):req.url;
   if(!assets.includes(path)&&!vision.has(path))return;
   event.respondWith((async()=>{
    // El servidor sigue entregando las novedades. Los recursos externos
    // tienen versión e integridad fijas y se leen primero de la copia local.
    const cached=()=>caches.match(path,{cacheName:key,ignoreVary:true});
    if(vision.has(path))return await cached()||fetch(req);
    try{
     const res=await fetch(req);
     if(res.ok||res.status<500)return res;
     return await cached()||res;
    }catch{
     return await cached()||Response.error();
    }
   })());
  });
  return;
 }

 const button=document.getElementById('downloadGame');
 const status=document.getElementById('downloadStatus');
 if(!('serviceWorker' in navigator)||!window.caches)return;
 button.hidden=false;
 async function present(){
  const registration=await navigator.serviceWorker.getRegistration(base.href);
  if(!registration?.active||registration.scope!==base.href)return;
  if(!await caches.has(key))return;
  const cache=await caches.open(key);
  const files=new Set((await cache.keys()).map(req=>req.url));
  if([...assets,...vision.keys()].every(path=>files.has(path))){
   button.textContent='Actualizar copia sin conexión';
   status.textContent='La avenida y los detectores de manos y mirada están guardados en este dispositivo.';
  }
 }
 present().catch(()=>{});
 button.onclick=async()=>{
  button.disabled=true;
  status.textContent='Guardando el juego…';
  try{
   const cache=await caches.open(key);
   const paths=[...assets,...vision.keys()];
   const requests=paths.map(path=>new Request(path,vision.has(path)?
    {credentials:'omit',integrity:'sha256-'+vision.get(path)}:{cache:'reload',redirect:'error'}));
   // addAll es atómico. Un fallo de red conserva la última copia completa.
   await cache.addAll(requests);
   await navigator.serviceWorker.register(url('sin-red.js?v=42'),{scope:base.href,updateViaCache:'none'});
   await navigator.serviceWorker.ready;
   for(const prev of await caches.keys()){
    if(prev.startsWith(prefix)&&prev!==key)await caches.delete(prev);
   }
   await present();
  }catch{
   status.textContent='No se pudo guardar el juego. Revisa tu conexión y el espacio disponible.';
  }finally{button.disabled=false}
 };
})();
