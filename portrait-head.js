/* A shaped jaw, brow and nose carry the same face texture as the cheeks. */
window.createPortraitHeads = function (T) {
  const atlas=new T.TextureLoader().load('./assets/rostros.webp');
  atlas.encoding=T.sRGBEncoding;
  const material=new T.MeshStandardMaterial({map:atlas,roughness:.74,metalness:0});
  const meshes=[];
  function geometry(tile){
    const positions=[],uvs=[],indices=[];
    const rows=24,cols=30;
    // Jaw, cheekbone, temple and crown widths in meters.
    const outline=[.033,.061,.080,.091,.095,.094,.091,.082,.068,.036];
    for(let j=0;j<=rows;j++){
      const h=j/rows,row=h*(outline.length-1),i=Math.floor(row);
      const radius=T.MathUtils.lerp(outline[i],outline[Math.min(i+1,outline.length-1)],row-i);
      for(let k=0;k<=cols;k++){
        const angle=(k/cols-.5)*Math.PI, nx=Math.sin(angle), mid=Math.cos(angle);
        const nose=Math.exp(-nx*nx/.027-(h-.37)**2/.017)*.030;
        const ridge=Math.exp(-nx*nx/.052-(h-.55)**2/.04)*.011;
        const mouth=Math.exp(-nx*nx/.19-(h-.22)**2/.008)*.009;
        const z=(.074+.023*Math.sin(Math.PI*h))*mid+nose+ridge+mouth;
        positions.push(nx*radius,-.123+h*.261,z);
        // Each cell contains a cropped frontal strip, with the ear margins removed.
        uvs.push((tile%2+.5+nx*.483)/2,(1-Math.floor(tile/2)+.012+h*.976)/2);
      }
    }
    for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
      const a=j*(cols+1)+k;indices.push(a,a+1,a+cols+1,a+1,a+cols+2,a+cols+1);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();
    return geo;
  }
  for(let i=0;i<4;i++)meshes.push(geometry(i));
  return tile=>{const face=new T.Mesh(meshes[tile],material);face.castShadow=face.receiveShadow=true;return face;};
};
