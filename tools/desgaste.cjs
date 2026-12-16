// Genera una sola textura repetible. Solo se usa al cambiar el material.
// Ejecutar con el mismo Chromium y Playwright de las pruebas del proyecto.
// Nodos Voronoi y Scratches de Material Maker, con un generador de semillas
// local. Licencia MIT en vendor/MATERIAL-MAKER-LICENSE.txt.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const fragment=`
precision highp float;
vec2 rand2(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.xx+q.yz)*q.zy);
}
// Based on https://www.shadertoy.com/view/ldl3W8
// The MIT License
// Copyright © 2013 Inigo Quilez
vec3 iq_voronoi(vec2 x, vec2 size, vec2 stretch, float randomness, vec2 seed) {
 vec2 n = floor(x);
 vec2 f = fract(x);

 vec2 mg, mr, mc;
 float md = 8.0;
 for (int j=-1; j<=1; j++)
 for (int i=-1; i<=1; i++) {
  vec2 g = vec2(float(i),float(j));
  vec2 o = randomness*rand2(seed + mod(n + g + size, size));
  vec2 c = g + o;
  vec2 r = c - f;
  vec2 rr = r*stretch;
  float d = dot(rr,rr);

  if (d<md) {
   mc = c;
   md = d;
   mr = r;
   mg = g;
  }
 }

 md = 8.0;
 for (int j=-2; j<=2; j++)
 for (int i=-2; i<=2; i++) {
  vec2 g = mg + vec2(float(i),float(j));
  vec2 o = randomness*rand2(seed + mod(n + g + size, size));
  vec2 r = g + o - f;
  vec2 rr = (mr-r)*stretch;
  if (dot(rr,rr)>0.00001)
      md = min(md, dot(0.5*(mr+r)*stretch, normalize((r-mr)*stretch)));
 }

 return vec3(md, mc+n);
}

vec4 voronoi(vec2 uv, vec2 size, vec2 stretch, float intensity, float randomness, float seed) {
 uv *= size;
 vec3 v = iq_voronoi(uv, size, stretch, randomness, rand2(vec2(seed, 1.0-seed)));
 return vec4(v.yz, intensity*length((uv-v.yz)*stretch), v.x);
}

float old_scratch(vec2 uv, vec2 size, float waviness, float angle, float randomness, vec2 seed) {
 float subdivide = floor(1.0/size.x);
 float cut = size.x*subdivide;
 uv *= subdivide;
 vec2 r1 = rand2(floor(uv)+seed);
 vec2 r2 = rand2(r1);
 uv = fract(uv);
 vec2 border = 10.0*min(fract(uv), 1.0-fract(uv));
 uv = 2.0*uv-vec2(1.0);
 float a = 6.28318530718*(angle+(r1.x-0.5)*randomness);
 float c = cos(a);
 float s = sin(a);
 uv = vec2(c*uv.x+s*uv.y, s*uv.x-c*uv.y);
 uv.y += 2.0*r1.y-1.0;
 uv.y += 0.5*waviness*cos(2.0*uv.x+6.28318530718*r2.y);
 uv.x /= cut;
 uv.y /= subdivide*size.y;
 return min(border.x, border.y)*(1.0-uv.x*uv.x)*max(0.0, 1.0-1000.0*uv.y*uv.y);
}

float old_scratches(vec2 uv, vec2 size, float waviness, float angle, float randomness, vec2 seed) {
 float v = 0.0;
 for (int i = 0; i < 5; ++i) {
  seed = rand2(seed);
  v = max(v, old_scratch(fract(uv+seed), size, waviness, angle/360.0, randomness, seed));
 }
 return v;
}

float noise(vec2 p,float freq){
 vec2 a=floor(p*freq);
 vec2 f=fract(p*freq);f=f*f*(3.-2.*f);
 return mix(mix(rand2(mod(a,freq)).x,rand2(mod(a+vec2(1,0),freq)).x,f.x),
            mix(rand2(mod(a+vec2(0,1),freq)).x,rand2(mod(a+1.,freq)).x,f.x),f.y);
}
void main(){
 vec2 uv=gl_FragCoord.xy/512.;
 float stains=noise(uv,5.)*.58+noise(uv,14.)*.29+noise(uv,48.)*.13;
 float grit=noise(uv,170.);
 vec2 offset=vec2(noise(uv,16.),noise(uv.yx,25.))*.017+grit*.004;
 float seam=voronoi(uv+offset,vec2(7.),vec2(1.),1.,.91,.56).w;
 float cracks=(1.-smoothstep(.002,.025,seam))*smoothstep(.29,.6,stains);
 float scratches=old_scratches(uv,vec2(.21,.113),.036,6.,.29,vec2(.53,.17));
 float roughness=.38+.27*stains+.1*grit+.53*scratches;
 // El relieve del asfalto oculta los saltos entre niveles de desgaste.
 vec3 steps=vec3(15.,31.,31.);
 gl_FragColor=vec4(floor(vec3(cracks,roughness,stains)*steps+.5)/steps,1.);
}`;
async function bake(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage();
  const image=await page.evaluate(source=>{
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=512;
   const gl=canvas.getContext('webgl');
   const program=gl.createProgram();
   function shader(type,code){
    const s=gl.createShader(type);
    gl.shaderSource(s,code);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
   }
   shader(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
   shader(gl.FRAGMENT_SHADER,source);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
   gl.useProgram(program);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
   const index=gl.getAttribLocation(program,'p');
   gl.vertexAttribPointer(index,2,gl.FLOAT,false,0,0);
   gl.enableVertexAttribArray(index);
   gl.drawArrays(gl.TRIANGLES,0,3);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Error al generar el material');
   // PNG conserva los tres canales de datos independientes.
   return canvas.toDataURL('image/png').split(',')[1];
  },fragment);
  fs.writeFileSync(path.join(__dirname,'../assets/desgaste.png'),Buffer.from(image,'base64'));
 }finally{await browser.close()}
}
bake().catch(e=>{console.error(e);process.exitCode=1});
