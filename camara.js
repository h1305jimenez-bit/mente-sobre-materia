// Un fotograma en vuelo como máximo. La cámara y el detector viven en el
// dispositivo. El hilo de la escena solo necesita puntos y lateralidad.
const CAMARA=(()=>{
 const root='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
 const model='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

 const faceModel='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

 async function create(face){
  const {FilesetResolver,HandLandmarker,FaceLandmarker}=await import(root+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(root+'/wasm');
  if(face)return FaceLandmarker.createFromOptions(files,{
   baseOptions:{modelAssetPath:faceModel,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,
   outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true
  });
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

 // La separación aparente de los ojos permite estimar el avance relativo.
 // Descartar parpadeos y vistas de perfil antes de evaluar un gesto.
 function gaze(result){
  const shapes=result.faceBlendshapes?.[0]?.categories;
  const matrix=result.facialTransformationMatrixes?.[0]?.data;
  if(!shapes||!matrix||Math.abs(matrix[8])>.52)return null;
  const score=name=>shapes.find(c=>c.categoryName===name)?.score;
  const eye=side=>score('eyeLookUp'+side)-score('eyeLookDown'+side);
  const left=eye('Left'),right=eye('Right'),pitch=matrix[9];
  if(![left,right,pitch].every(Number.isFinite)||
    score('eyeBlinkLeft')>.52||score('eyeBlinkRight')>.52||Math.abs(left-right)>.36)return null;
  const roll=Math.atan2(matrix[1],matrix[0]);
  const points=result.faceLandmarks?.[0];
  const span=points?.[33]&&points[263]?Math.abs(points[33].x-points[263].x):0;
  return {eyes:(left+right)/2,pitch,roll:Number.isFinite(roll)?roll:0,span};
 }

 function detect(detector,image,ts,face){
  const start=performance.now();
  const r=detector.detectForVideo(image,ts);
  if(face)return {look:gaze(r),ms:performance.now()-start};
  return {landmarks:r.landmarks,labels:r.handednesses||r.handedness,ms:performance.now()-start};
 }

 if(typeof document==='undefined'){
  let detector,face;
  self.onmessage=async({data})=>{
   const {frame,ts}=data;
   try{
    if(!frame){
     face=!!data.face;
     detector=await create(face);
     self.postMessage({ready:true});
    }else self.postMessage(detect(detector,frame,ts,face));
   }catch{
    self.postMessage({error:true});
   }finally{frame?.close()}
  };
  return;
 }

 function open({face=false}={}){
  let worker=null,detector=null,pending=null,timer=0,closed=false,loading=false;
  let ready,fail,limit=face?640:960;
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
    if(service.busy||(!worker&&!detector))return;
    if(!worker){
     let data;
     try{data=detect(detector,video,ts,face)}catch{data=null}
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
    const main=await create(face);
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
    worker=new Worker('./camara.js?v=34');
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
    worker.postMessage({init:true,face});
   }catch{fallback()}
  }else fallback();
  return service;
 }

 return {open,gaze};
})();
