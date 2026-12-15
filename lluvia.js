// La escena y las gotas lejanas usan WebGL. Esta capa independiente solo
// dibuja la lluvia entre los ojos y los tres primeros metros de la calle.
const LLUVIA=(()=>{
 const canvas=document.createElement('canvas');
 canvas.id='lluviaCercana';
 canvas.hidden=true;
 canvas.setAttribute('aria-hidden','true');
 $('c').after(canvas);
 const params=new Float32Array(20),projection=new THREE.Matrix4();
 const code=`
 struct Scene {
  camera:mat4x4f,
  clock:f32, frozen:f32, charge:f32, pulse:f32,
 }
 @group(0) @binding(0) var<uniform> scene:Scene;
 struct Drop {
  @builtin(position) pos:vec4f,
  @location(0) coord:vec2f,
  @location(1) opacity:f32,
  @location(2) flash:f32,
 }
 fn random(id:u32)->f32{
  var h=(id ^ (id >> 16u))*0x7feb352du;
  h=(h ^ (h >> 15u))*0x846ca68bu;
  return f32(h ^ (h >> 16u))*(1./4294967296.);
 }
 @vertex fn rain(@builtin(instance_index) i:u32,@builtin(vertex_index) v:u32)->Drop{
  let id=4u*i+1u;
  let depth=.83+2.23*random(id);
  let speed=8.+4.*random(id+1u);
  let phase=scene.clock*speed/9.+random(id+2u);
  let fall=fract(phase);
  let y=9.*(1.-fall);
  let x=9.*(random(id+3u+9017u*u32(floor(phase)))-.5)+fall*.64;
  var p=vec3f(x,y,-depth);
  // La presión del núcleo desvía las gotas hacia afuera al soltar la onda.
  let radial=p.xy-vec2f(0.,1.45);
  let d=length(radial);
  let power=(scene.charge*.21+scene.pulse)*exp(-d*d*.58);
  p.x+=power*radial.x;
  p.y+=power*radial.y;
  let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),
                              vec2f(-1,1),vec2f(1,-1),vec2f(1,1));
  let uv=corners[v];
  let width=mix(.00175+.00047*depth,.012,scene.frozen);
  let trail=mix(.004*speed,.014,scene.frozen);
  p.x+=uv.x*width-.073*uv.y*trail;
  p.y+=uv.y*trail;
  let clip=scene.camera*vec4f(p,1.);
  var drop:Drop;
  drop.pos=vec4f(clip.xy,.5*(clip.z+clip.w),clip.w);
  drop.coord=uv;
  drop.opacity=smoothstep(.01,.14,y)*(1.-smoothstep(8.5,9.,y));
  drop.flash=power;
  return drop;
 }
 @fragment fn water(drop:Drop)->@location(0) vec4f{
  let uv=drop.coord;
  let r=length(uv);
  let glint=max(0.,1.-3.5*distance(uv,vec2f(-.26,.36)));
  let bead=(.08+.56*r*r+glint)*(1.-smoothstep(.72,.99,r));
  let streak=.23*(1.-abs(uv.x))*(1.-uv.y*uv.y);
  let a=clamp(mix(streak,bead,scene.frozen)*drop.opacity,0.,1.);
  return vec4f(mix(vec3f(.69,.83,.94),vec3f(.29,.93,1.),drop.flash)*a,a);
 }`;
 let device,context,pipeline,group,buffer,started=false;
 function visible(value){
  if(canvas.hidden===value)canvas.hidden=!value;
  const text=value?'Escena WebGL · Lluvia cercana WebGPU':liteChk.checked?'WebGL · Modo ligero':'Escena y lluvia WebGL';
  if($('renderMode').textContent!==text)$('renderMode').textContent=text;
 }
 function fallback(reason){
  if(reason)console.warn('La lluvia continúa en WebGL.',reason.error?.message||reason.message||reason);
  pipeline=null;
  context?.unconfigure();
  context=null;
  device?.destroy();
  device=null;
  visible(false);
 }
 async function init(){
  started=true;
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter)return;
  const gpu=await adapter.requestDevice();
  device=gpu;
  gpu.lost.then(()=>{if(device===gpu)fallback()});
  gpu.addEventListener('uncapturederror',fallback);
  const format=navigator.gpu.getPreferredCanvasFormat();
  const module=gpu.createShaderModule({code});
  const over={srcFactor:'one',dstFactor:'one-minus-src-alpha'};
  const pass=await gpu.createRenderPipelineAsync({
   layout:'auto',vertex:{module,entryPoint:'rain'},
   fragment:{module,entryPoint:'water',targets:[{format,blend:{color:over,alpha:over}}]}
  });
  if(device!==gpu)return;
  context=canvas.getContext('webgpu');
  context.configure({device,format,alphaMode:'premultiplied'});
  buffer=gpu.createBuffer({size:params.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  group=gpu.createBindGroup({layout:pass.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]});
  pipeline=pass;
 }
 function draw(frozen){
  if(liteChk.checked||R.getPixelRatio()<.98||document.hidden||!R.info.render.frame){
   visible(false);
   return;
  }
  if(!started)init().catch(fallback);
  if(!pipeline)return;
  try{
   const scale=Math.min(1.25,R.getPixelRatio(),1600/innerWidth);
   const width=Math.round(innerWidth*scale),height=Math.round(innerHeight*scale);
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).toArray(params);
   params[16]=time;params[17]=+frozen;params[18]=ONDA.amount;params[19]=ONDA.cast;
   device.queue.writeBuffer(buffer,0,params);
   const encoder=device.createCommandEncoder();
   const pass=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),
    clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}]});
   pass.setPipeline(pipeline);
   pass.setBindGroup(0,group);
   pass.draw(6,550);
   pass.end();
   device.queue.submit([encoder.finish()]);
   visible(true);
  }catch(error){fallback(error)}
 }
 return {draw,get active(){return !canvas.hidden},hide:()=>visible(false)};
})();
