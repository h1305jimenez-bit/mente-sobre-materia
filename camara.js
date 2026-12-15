// Un fotograma en vuelo como máximo. La cámara y el detector viven en el
// dispositivo. El hilo de la escena solo necesita puntos y lateralidad.
const CAMARA=(()=>{
 const root='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
 const model='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

 async function create(){
  const {FilesetResolver,HandLandmarker}=await import(root+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(root+'/wasm');
  const options={
   baseOptions:{modelAssetPath:model,delegate:typeof document==='undefined'?'CPU':'GPU'},runningMode:'VIDEO',numHands:2,
   minHandDetectionConfidence:.45,minHandPresenceConfidence:.45,minTrackingConfidence:.4
  };
  if(options.baseOptions.delegate==='CPU')return HandLandmarker.createFromOptions(files,options);
  try{return await HandLandmarker.createFromOptions(files,options)}
  catch{
   options.baseOptions.delegate='CPU';
   return HandLandmarker.createFromOptions(files,options);
  }
 }

 function detect(detector,image,ts){
  const start=performance.now();
  const r=detector.detectForVideo(image,ts);
  return {landmarks:r.landmarks,labels:r.handednesses||r.handedness,ms:performance.now()-start};
 }

 if(typeof document==='undefined'){
  let detector;
  self.onmessage=async({data})=>{
   const {frame,ts}=data;
   try{
    if(!frame){
     detector=await create();
     self.postMessage({ready:true});
    }else self.postMessage(detect(detector,frame,ts));
   }catch{
    self.postMessage({error:true});
   }finally{frame?.close()}
  };
  return;
 }

 function open(){
  let worker=null,detector=null,pending=null,timer=0,closed=false,loading=false;
  let ready,fail,limit=960;
  const started=new Promise((resolve,reject)=>{ready=resolve;fail=reject});
  const service={
   started,
   get threaded(){return !!worker},
   get busy(){return closed||loading||!!pending},
   close(){
    closed=true;
    clearTimeout(timer);
    worker?.terminate();
    worker=null;
    pending=null;
    detector?.close();
    detector=null;
    ready(false);
   },
   read(video,ts,receive){
    if(service.busy)return;
    if(!worker){
     let data;
     try{data=detect(detector,video,ts)}catch{data=null}
     receive(data);
     return;
    }
    pending=receive;
    timer=setTimeout(fallback,10000);
    const active=worker;
    // Transferir el búfer evita copiar los píxeles en JavaScript.
    const width=video.videoWidth||video.width;
    const height=video.videoHeight||video.height;
    const size=Math.max(width,height);
    const options=size>limit?{resizeWidth:Math.round(limit*width/size),resizeHeight:Math.round(limit*height/size)}:{};
    createImageBitmap(video,options).then(frame=>{
     if(active!==worker){frame.close();return}
     try{active.postMessage({frame,ts},[frame])}
     catch{frame.close();fallback()}
    },fallback);
   }
  };

  async function fallback(){
   if(closed||loading)return;
   clearTimeout(timer);
   worker?.terminate();
   worker=null;
   loading=true;
   const receive=pending;
   pending=null;
   try{
    const main=await create();
    if(closed){main.close();return}
    detector=main;
    loading=false;
    ready(true);
   }catch{
    fail(new Error('Detector no disponible'));
    receive?.({error:true});
   }
  }

  if(window.Worker&&window.OffscreenCanvas&&window.createImageBitmap){
   try{
    worker=new Worker('./camara.js?v=32');
    worker.onerror=e=>{e.preventDefault();fallback()};
    worker.onmessage=({data})=>{
     if(!worker||closed)return;
     clearTimeout(timer);
     if(data.error){fallback();return}
     if(data.ready){ready(true);return}
     if(data.ms>60)limit=640;
     const receive=pending;
     pending=null;
     receive?.(data);
    };
    timer=setTimeout(fallback,30000);
    worker.postMessage({init:true});
   }catch{fallback()}
  }else fallback();
  return service;
 }

 return {open};
})();
