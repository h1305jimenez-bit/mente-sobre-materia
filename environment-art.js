/* One shared canopy mesh per form, so loose trees and planted trees cast the same leaf shadows. */
window.createStreetTrees = function (T, bark, foliage) {
  foliage.alphaTest=.46;
  foliage.side=T.DoubleSide;
  const trunk=new T.CylinderGeometry(.085,.18,2.68,10);
  const twig=new T.CylinderGeometry(.025,.085,1,7);
  const up=new T.Vector3(0,1,0);
  const forms=Array.from({length:3},(_,variant)=>{
    const crown=new T.Group(),positions=[],uvs=[],indices=[];
    const stem=new T.Mesh(trunk,bark);
    stem.position.y=1.34;
    crown.add(stem);
    for(let i=0;i<11;i++){
      const a=i*2.39996+variant*.65;
      const y=1.3+i*.17, radius=1.1-i*.055;
      const start=new T.Vector3(0,y,0);
      const tip=new T.Vector3(Math.cos(a)*radius,y+1.16,Math.sin(a)*radius);
      const direction=tip.clone().sub(start);
      const branch=new T.Mesh(twig,bark);
      branch.position.copy(start).lerp(tip,.5);
      branch.scale.y=direction.length();
      branch.quaternion.setFromUnitVectors(up,direction.normalize());
      crown.add(branch);
      for(let k=0;k<3;k++){
        const b=a+k*2.09+.34,c=Math.cos(b),s=Math.sin(b);
        const size=1.42+.16*Math.sin(i+variant);
        const ox=tip.x*.86+.24*c,oy=tip.y-.72+.17*k,oz=tip.z*.86+.24*s;
        const base=positions.length/3;
        for(const [x,h] of [[-.5,0],[.5,0],[.5,1],[-.5,1]]){
          positions.push(ox+c*x*size+s*h*.25,oy+h*size,oz+s*x*size-c*h*.25);
        }
        indices.push(base,base+1,base+2,base,base+2,base+3);
        uvs.push(0,0,1,0,1,1,0,1);
      }
    }
    // Bake the woody skeleton once; each tree needs just bark and foliage draws.
    const woodPositions=[],woodNormals=[],woodUVs=[],woodIndices=[];
    const point=new T.Vector3(),normal=new T.Vector3(),normalMatrix=new T.Matrix3();
    for(const piece of crown.children){
      piece.updateMatrix();normalMatrix.getNormalMatrix(piece.matrix);
      const attributes=piece.geometry.attributes,offset=woodPositions.length/3;
      for(let i=0;i<attributes.position.count;i++){
        point.fromBufferAttribute(attributes.position,i).applyMatrix4(piece.matrix);
        normal.fromBufferAttribute(attributes.normal,i).applyMatrix3(normalMatrix).normalize();
        woodPositions.push(point.x,point.y,point.z);woodNormals.push(normal.x,normal.y,normal.z);
        woodUVs.push(attributes.uv.getX(i),attributes.uv.getY(i));
      }
      for(const i of piece.geometry.index.array)woodIndices.push(offset+i);
    }
    crown.clear();
    const woodGeo=new T.BufferGeometry();
    woodGeo.setAttribute('position',new T.Float32BufferAttribute(woodPositions,3));
    woodGeo.setAttribute('normal',new T.Float32BufferAttribute(woodNormals,3));
    woodGeo.setAttribute('uv',new T.Float32BufferAttribute(woodUVs,2));
    woodGeo.setIndex(woodIndices);crown.add(new T.Mesh(woodGeo,bark));
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    crown.add(new T.Mesh(geo,foliage));
    crown.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
    return crown;
  });
  let serial=0;
  return function tree(base) {
    const group=new T.Group();
    const crown=forms[serial++%forms.length].clone();
    crown.position.y=base;
    crown.rotation.y=serial*1.19;
    group.add(crown);
    return group;
  };
};
