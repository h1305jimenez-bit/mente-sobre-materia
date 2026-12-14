/* Static scenery only joins the rigid-body simulation when the player lifts it. */
window.createMapControl = function ({THREE, scene, dynamics, surfaces, colliders, sky, toBody, wake}) {
  const V = THREE.Vector3;
  const sources = new Map(), candidates = [];
  const dynamicRoots = new Set(dynamics.map(d => d.g));
  const bounds = new THREE.Box3(), center = new V(), size = new V();
  const cells = new WeakMap();
  const spacing = 2;
  function remove(array, item) {
    const index = array.indexOf(item);
    if (index >= 0) array.splice(index, 1);
  }
  scene.updateMatrixWorld(true);
  for (const root of scene.children) {
    if (dynamicRoots.has(root) || root === sky || root.userData.effect || (!root.isMesh && !root.isGroup)) continue;
    if (!root.visible || root.userData.atmosphere) continue;
    bounds.setFromObject(root);
    if (bounds.isEmpty()) continue;
    bounds.getCenter(center); bounds.getSize(size);
    const ground = root.isMesh && root.geometry.type === 'PlaneGeometry' && size.y < .03 && size.x * size.z > 8;
    const h = size.clone().multiplyScalar(.5).max(new V(.035,.035,.035));
    const name = root.name || (ground ? 'una losa del suelo' : root.isGroup ? 'un elemento del escenario' :
      h.y > 2 && h.x > 2 && h.z > 2 ? 'un edificio' : h.y > 1 && Math.max(h.x,h.z)>1 ? 'un muro' : 'una pieza del escenario');
    const item = {g:root,pos:center.clone(),h,m:Math.max(.2,Math.min(2e7,8*h.x*h.y*h.z*150)),name,mapItem:true,ground};
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.visible || mesh.material.visible === false) return;
      sources.set(mesh,item);
      if (!surfaces.includes(mesh)) candidates.push(mesh);
    });
    if (ground) cells.set(root, new Map());
  }

  function tile(item, worldPoint) {
    const mesh = item.g, p = mesh.worldToLocal(worldPoint.clone());
    const {width,height} = mesh.geometry.parameters;
    const ix = Math.max(0,Math.min(Math.ceil(width/spacing)-1,Math.floor((p.x+width/2)/spacing)));
    const iy = Math.max(0,Math.min(Math.ceil(height/spacing)-1,Math.floor((p.y+height/2)/spacing)));
    const key = ix+','+iy, cache = cells.get(mesh);
    if (cache.has(key)) return cache.get(key);
    const left=ix*spacing, bottom=iy*spacing, w=Math.min(spacing,width-left), d=Math.min(spacing,height-bottom);
    const pos=mesh.localToWorld(new V(left+w/2-width/2,bottom+d/2-height/2,0));
    const patch={name:item.name,g:mesh,pos,h:new V(w/2,.055,d/2),m:w*d*24,mapItem:true,
      cell:{cache,key,w,d,u:left/width,v:bottom/height,du:w/width,dv:d/height}};
    cache.set(key,patch);
    return patch;
  }

  function target(hit) {
    const item=sources.get(hit.object);
    return item?.ground ? tile(item,hit.point) : item;
  }

  const substrate=new THREE.MeshStandardMaterial({color:0x57514a,roughness:1,polygonOffset:true,polygonOffsetFactor:-2});
  const edge=new THREE.MeshStandardMaterial({color:0x665c52,roughness:.93});
  function lift(item) {
    const root=new THREE.Group(), pos=item.pos.clone(), h=item.h;
    if (item.cell) {
      const {w,d,u,v,du,dv,cache,key}=item.cell;
      if (!cache.get(key)) return null;
      // Keep the underlying earth continuous. Each surface cell yields one removable slab.
      const geometry=new THREE.BoxGeometry(w,2*h.y,d);
      const uv=geometry.attributes.uv;
      for(let i=8;i<12;i++)uv.setXY(i,u+uv.getX(i)*du,v+uv.getY(i)*dv);
      const layer=new THREE.Mesh(geometry,[edge,edge,item.g.material,edge,edge,edge]);
      root.add(layer);
      const exposed=new THREE.Mesh(new THREE.PlaneGeometry(w*.995,d*.995),substrate);
      exposed.rotation.x=-Math.PI/2;
      exposed.position.copy(pos);exposed.position.y+=.0015;
      exposed.receiveShadow=true;scene.add(exposed);
      pos.y+=h.y;
      cache.set(key,null);
    } else {
      const original=item.g;
      if(original.parent!==scene)return null;
      root.position.copy(pos);scene.add(root);root.updateMatrixWorld(true);root.attach(original);
      original.traverse(mesh=>{sources.delete(mesh);remove(candidates,mesh);remove(surfaces,mesh);});
      const oldCollider=original.userData.solid;
      if(oldCollider){
        remove(colliders,oldCollider);
        const support=new THREE.Box3(oldCollider.min.clone(),oldCollider.max.clone()).expandByScalar(.14);
        for(const body of dynamics){
          if(body.asleep && body.pos.x+body.h.x>=support.min.x && body.pos.x-body.h.x<=support.max.x &&
             body.pos.y+body.h.y>=support.min.y && body.pos.y-body.h.y<=support.max.y &&
             body.pos.z+body.h.z>=support.min.z && body.pos.z-body.h.z<=support.max.z)wake(body);
        }
      }
    }
    const body = toBody(item.name,root,h.x,h.y,h.z,pos.x,pos.y-h.y,pos.z,{
      m:item.m,tough:Math.max(1500,item.m*650),wallD:!!item.g.userData.solid,b:.12
    });
    // Roofs and adjoining walls may share a seam in the original architecture.
    // Let the lifted piece leave that seam before its normal collision response begins.
    if(!item.cell){
      const initial=new THREE.Box3(pos.clone().sub(h),pos.clone().add(h));
      body.seams=new Set(colliders.filter(s=>initial.intersectsBox(s)));
    }
    return body;
  }
  return {candidates,target,lift};
};
