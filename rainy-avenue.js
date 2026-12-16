/* The road reflects the world pass. First-person hands and the HUD render separately. */
window.createRainyAvenue = function ({scene,renderer,camera,lamps,asphalt,alongZ=false,energy}) {
  const T=THREE, small=matchMedia('(pointer:coarse)').matches;
  const target=new T.WebGLRenderTarget(small?320:640,small?180:360,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  target.texture.encoding=T.sRGBEncoding;
  const mirror=camera.clone(), direction=new T.Vector3(), up=new T.Vector3();
  const matrix=new T.Matrix4(), plane=new T.Plane(), clip=new T.Vector4(), corner=new T.Vector4();
  const water=new T.Mesh(alongZ?new T.PlaneGeometry(16,104):new T.PlaneGeometry(240,8),new T.ShaderMaterial({
    defines:alongZ?{AVENIDA:1}:{},
    uniforms:{...energy,reflection:{value:target.texture},projection:{value:matrix},grain:{value:asphalt.normalMap},time:{value:0},litPosts:{value:[new T.Vector3(),new T.Vector3(),new T.Vector3()]},beacon:{value:new T.Vector3()},beaconColor:{value:new T.Color(0,0,0)}},
    transparent:true,depthWrite:false,
    vertexShader:`uniform mat4 projection;
      varying vec4 projected;varying vec3 world;
      void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;projected=projection*p;
        gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform vec3 litPosts[3],beacon,beaconColor;
      float glint(vec3 source,vec3 reflected,vec3 pos){
        vec3 delta=source-pos;float align=max(0.,dot(reflected,normalize(delta)));
        return pow(align,42.)/(1.+.023*dot(delta,delta));
      }
      uniform sampler2D reflection,grain;uniform float time;varying vec4 projected;varying vec3 world;
      #ifdef AVENIDA
      uniform vec4 pulse,frontWave;
      uniform sampler2D wear;
      // Las zonas mojadas se ven completas al levitar. Variar su contorno
      // sobre el asfalto sin repetir las mismas bandas a lo largo de la calle.
      float atCorner(vec2 cell){
        vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float damp(vec2 p){
        vec2 a=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(atCorner(a),atCorner(a+vec2(1.,0.)),f.x),
                   mix(atCorner(a+vec2(0.,1.)),atCorner(a+1.),f.x),f.y);
      }
      // Una onda radial por celda, con intervalo y punto de impacto propios.
      // Desvanecer las ondas lejanas evita el parpadeo al ras del suelo.
      vec2 drop(vec2 p){
        vec2 cell=floor(p);
        vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        vec3 h=fract((seed.xxy+seed.yzz)*seed.zyx);
        float age=fract(time*(.64+.45*h.y)+h.z);
        vec2 v=fract(p)-.5-(h.xy-.5)*.41;
        float r=length(v);
        float edge=(r-.28*age)*39.;
        return v/max(.001,r)*edge*exp(-edge*edge)*(1.-age);
      }
      #endif
      void main(){vec2 uv=projected.xy/projected.w*.5+.5;
        vec2 n=texture2D(grain,world.xz*.38).rg-.5;
        float ripple=sin(16.*world.z+time*3.+n.y*9.);
        #ifdef AVENIDA
        vec3 mask=texture2D(wear,world.xz*.123).rgb;
        float wet=.64*damp(world.xz*vec2(.57,.39))+.36*mask.b;
        float pool=smoothstep(.22,.72,wet+n.x*.45);
        pool=mix(pool,.48,smoothstep(14.,55.,length(cameraPosition-world)));
        float nearWater=1.-smoothstep(4.,12.,length(cameraPosition-world));
        vec2 wave=drop(world.xz*1.65)*nearWater*pool;
        n+=wave*1.25;
        // Intersección de la esfera de presión con el plano de los charcos.
        vec3 offset=world-frontWave.xyz;
        float d=length(offset)-frontWave.w;
        float crest=(1.-smoothstep(.035,.52,abs(d)))*(1.-smoothstep(5.,9.,frontWave.w));
        n+=offset.xz/max(.2,length(offset.xz))*crest*.89;
        uv+=n*vec2(.012,.026);
        ripple*=.35;
        #else
        float pool=smoothstep(-.75,.6,sin(world.x*.9+sin(world.z*1.8))+sin(world.z*2.4+world.x*.55)*.5+n.x);
        uv+=vec2(n.x*.008,n.y*.011+ripple*.0014);
        #endif
        uv=clamp(uv,.006,.994);
        vec3 c=texture2D(reflection,uv).rgb;
        #ifdef AVENIDA
        // Los charcos nítidos se intercalan con tramos de asfalto rugoso.
        vec2 spread=(1.-pool)*vec2(.0023,.005)*(.48+mask.g);
        c=.4*c+.15*(texture2D(reflection,uv+spread).rgb+texture2D(reflection,uv-spread).rgb+
          texture2D(reflection,uv+vec2(spread.x,-spread.y)).rgb+
          texture2D(reflection,uv+vec2(-spread.x,spread.y)).rgb);
        #endif
        vec3 eye=normalize(cameraPosition-world);
        vec3 reflected=reflect(-eye,normalize(vec3(n.x*.23,1.,n.y*.23+ripple*.018)));
        float warm=0.;for(int i=0;i<3;i++)warm+=glint(litPosts[i],reflected,world);
        c+=vec3(1.,.53,.19)*warm*2.4+beaconColor*glint(beacon,reflected,world)*2.;
        float grazing=1.-abs(eye.y);
        #ifdef AVENIDA
        c+=vec3(1.,.56,.23)*warm*1.8+vec3(.42,.54,.65)*length(wave);
        vec3 delta=pulse.xyz-world;
        vec3 tint=frontWave.w>=0.?vec3(1.,.47,.14):vec3(.11,.63,1.);
        float energy=pulse.w*(3.*glint(pulse.xyz,reflected,world)+1.25/(1.+.57*dot(delta,delta)));
        float cracks=mask.r*(1.-smoothstep(5.,18.,length(cameraPosition-world)));
        c+=tint*energy+vec3(.48,.81,1.)*crest;
        float alpha=(.106+.47*pool)*pow(grazing,1.22)+.35*crest+.18*energy+.52*cracks;
        gl_FragColor=vec4(c*(1.-cracks*.86),min(.85,alpha));
        #else
        gl_FragColor=vec4(c,(.11+.59*pool)*grazing);
        #endif
      }`
  }));
  water.rotation.x=-Math.PI/2;water.position.set(0,alongZ?.018:.0049,alongZ?-48:-21.5);water.userData.effect=true;scene.add(water);
  const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;
  const ctx=glowCanvas.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,249,220,1)');g.addColorStop(.12,'rgba(255,216,147,.85)');
  g.addColorStop(.35,'rgba(255,177,88,.2)');g.addColorStop(1,'rgba(255,161,57,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const halo=new T.SpriteMaterial({map:new T.CanvasTexture(glowCanvas),blending:T.AdditiveBlending,transparent:true,depthWrite:false});
  const lampGlow=halo.clone();lampGlow.color.setHex(0xffb75f);
  const bulbs=lamps.map(lamp=>{
    const sprite=new T.Sprite(halo);sprite.material=lampGlow;sprite.position.set(1.15,2.54,0);sprite.scale.setScalar(alongZ?2.3:.93);
    lamp.g.add(sprite);return {lamp,sprite,pos:new T.Vector3(),distance:0};
  });
  const lights=Array.from({length:3},()=>{const l=new T.PointLight(new T.Color(0xffb35f).convertSRGBToLinear(),alongZ?3.1:2.1,16,1.4);scene.add(l);return l;});
  const count=small?190:420, coords=new Float32Array(count*2*3);
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(coords,3));
  const rain=new T.LineSegments(geom,new T.ShaderMaterial({
    uniforms:{clock:{value:0},origin:{value:new T.Vector3()}},transparent:true,depthWrite:false,
    vertexShader:`uniform float clock;uniform vec3 origin;attribute float end;
      void main(){vec3 p=position;p.y-=clock*6.;p.x+=clock*.7;
        p=mod(p-origin,vec3(18.,9.,18.))-vec3(9.,3.,9.)+origin;
        p+=vec3(-.018,.12,0.)*end;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:'void main(){gl_FragColor=vec4(.65,.72,.74,.23);}'
  }));
  const ends=new Float32Array(count*2);
  for(let i=0;i<count;i++){const v=[Math.random()*18,Math.random()*9,Math.random()*18];coords.set(v,i*6);coords.set(v,i*6+3);ends[i*2+1]=1;}
  geom.setAttribute('end',new T.BufferAttribute(ends,1));rain.frustumCulled=false;rain.userData.effect=true;scene.add(rain);
  let lastReflection=-Infinity;
  function render(now,dt,lite=false,city=false){
    if(alongZ){
      water.scale.x=city?6.5:1;
      water.position.z=city?-40:-48;
    }
    water.material.uniforms.grain.value=asphalt.normalMap||asphalt.map;
    for(const b of bulbs){b.sprite.visible=!b.lamp.dead;b.sprite.getWorldPosition(b.pos);b.distance=b.lamp.dead?Infinity:b.pos.distanceToSquared(camera.position);}
    bulbs.sort((a,b)=>a.distance-b.distance);
    lights.forEach((l,i)=>{const b=bulbs[i];l.visible=b.distance<28*28;if(l.visible)l.position.copy(b.pos);water.material.uniforms.litPosts.value[i].copy(b.pos);});
    rain.material.uniforms.origin.value.copy(camera.position);rain.material.uniforms.clock.value+=dt;
    water.material.uniforms.time.value+=dt;
    rain.visible=city||camera.position.z < -13;
    if((!city&&Math.abs(camera.position.z+21.5)>44)||now-lastReflection<(lite?350:small?150:90)||camera.position.y<.06)return;
    lastReflection=now;
    mirror.position.copy(camera.position);mirror.position.y=2*water.position.y-camera.position.y;
    camera.getWorldDirection(direction);direction.y*=-1;
    up.set(0,1,0).applyQuaternion(camera.quaternion);up.y*=-1;
    mirror.up.copy(up);mirror.lookAt(direction.add(mirror.position));mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    plane.normal.set(0,1,0);plane.constant=-(water.position.y+.01);plane.applyMatrix4(mirror.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const p=mirror.projectionMatrix.elements;
    corner.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
    clip.multiplyScalar(2/clip.dot(corner));p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
    matrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const previous=renderer.getRenderTarget(), shadows=renderer.shadowMap.autoUpdate;
    water.visible=false;renderer.shadowMap.autoUpdate=false;
    try{renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,mirror);}
    finally{renderer.setRenderTarget(previous);renderer.shadowMap.autoUpdate=shadows;water.visible=true;}
  }
  const head=halo.clone(),red=halo.clone(),blue=halo.clone();
  head.color.setHex(0xffe0b7);red.color.setHex(0xff2421);blue.color.setHex(0x436bff);
  function bulb(parent,material,x,y,z,size){
    const lamp=new T.Sprite(material);lamp.position.set(x,y,z);lamp.scale.setScalar(size);parent.add(lamp);return lamp;
  }
  function fitLights(car){
    for(const z of [-.61,.61])bulb(car.g,head,2.19,-.015,z,.65);
    car.g.userData.flares=[bulb(car.g,red,-.1,.79,-.28,.54),bulb(car.g,blue,-.1,.79,.28,.54)];
  }
  function flash(car,on){
    water.material.uniforms.beacon.value.copy(car.pos);water.material.uniforms.beacon.value.y+=.79;
    water.material.uniforms.beaconColor.value.setRGB(on?1:.12,.09,on?.06:1);
    const f=car.g.userData.flares;if(f){f[0].visible=on;f[1].visible=!on;}}
  return {render,fitLights,flash};
};
