const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Knuckle anchor in mirrored screen coordinates; fingertips use an open, pinched or curled pose.
function hand(label, x, pose='open') {
  const cx=1-x, cy=.46, points=Array.from({length:21},()=>({x:cx,y:cy}));
  points[0]={x:cx,y:cy+.1};
  for (const [i,dx] of [[5,-.045],[9,0],[13,.03],[17,.055]]) {
    points[i]={x:cx+dx,y:cy};
    points[i+1]={x:cx+dx,y:cy-.04};
    const bent=pose==='fist' || (pose==='two' && i>=13);
    points[i+3]={x:cx+dx,y:cy+(bent?.018:-.09)};
  }
  points[4]=pose==='pinch'?{...points[8]}:{x:cx-.115,y:cy+.018};
  return {points,label};
}
async function setup() {
  const video={currentTime:0,videoWidth:640,videoHeight:480,readyState:2,async play(){}};
  const window={},status=[],powers=[],events=[],menu=[],storage=new Map();
  let current=[],now=0,requested,stopped=false;
  const ctx=new Proxy({}, {get:()=>()=>{},set:()=>true});
  const track={stop(){stopped=true;},addEventListener(){}};
  const detector={close(){},detectForVideo(){return {
    landmarks:current.map(h=>h.points),handedness:current.map(h=>[{categoryName:h.label,score:.99}])
  };}};
  const source=readFileSync(path.join(__dirname,'../hand-control.js'),'utf8')
    .replace("import(visionUrl + '/vision_bundle.mjs')","Promise.resolve(vision)");
  vm.runInNewContext(source,{window,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    navigator:{mediaDevices:{async getUserMedia(){return {getTracks:()=>[track],getVideoTracks:()=>[track]};}}},
    vision:{FilesetResolver:{async forVisionTasks(){}},HandLandmarker:{async createFromOptions(files,opts){requested=opts.numHands;return detector;}}}});
  const controller=window.createGameHand({video,preview:{},overlay:{width:160,height:120,getContext:()=>ctx},label:{},
    onAim:p=>{if(p)events.push(['aim',p.x]);},onGrab:()=>{events.push(['grab']);return 2;},onDepth:d=>events.push(['depth',d]),
    onMenuAim:p=>menu.push(p?.x??null),onRelease:ok=>events.push(['release',ok]),onPower:id=>powers.push(id),
    onStatus:(_,msg)=>status.push(msg),gripHint:()=>''});
  await controller.start(); assert.equal(requested,2);
  function frames(hands,n,playing=true) {
    for(let i=0;i<n;i++){current=i%2?hands.slice().reverse():hands;now+=60;video.currentTime=now/1000;controller.tick(now,playing);}
  }
  const objects=(pose,x=.72)=>hand('Right',x,pose),support=(pose,x=.26)=>hand('Left',x,pose);
  frames([objects(),support()],10,false); assert.match(status.at(-1),/2\/2/);
  frames([objects('pinch'),support()],9,false); assert.match(status.at(-1),/Escaneo listo/);
  const saved=JSON.parse(storage.get('mente.handProfile.v1'));
  assert.equal(saved.lab,'Right');assert.equal(saved.side,1);
  return {controller,frames,objects,support,powers,events,menu,status,stopped:()=>stopped};
}

test('las manos conservan sus funciones al cambiar el orden del detector y cruzarse',async()=>{
  const {frames,objects,support,events,powers}=await setup();
  frames([objects(),support()],6);frames([objects('pinch'),support('fist')],9);
  assert.equal(events.filter(e=>e[0]==='grab').length,1);assert.deepEqual(powers,['push']);
  // Cross gradually; order in the detector also reverses every frame.
  for(let i=0;i<10;i++)frames([objects('pinch',.72-i*.05),support('fist',.26+i*.05)],1);
  assert.ok(events.filter(e=>e[0]==='aim').at(-1)[1]<.12);
  frames([objects('open',.27),support('open',.71)],6);
  frames([objects('open',.27),support('two',.71)],7);
  frames([objects('open',.27),support('open',.71)],6);
  frames([objects('open',.27),support('pinch',.71)],7);
  assert.deepEqual(powers,['push','stop','nextGear']);assert.equal(events.filter(e=>e[0]==='release'&&e[1]).length,1);
});

test('menú, desaparición de la mano principal y reescaneo cancelan sin disparar',async()=>{
  const {controller,frames,objects,support,powers,events,menu,status,stopped}=await setup();
  frames([objects(),support()],5,false); assert.ok(Math.abs(menu.at(-1)-.5)<.01);
  frames([objects('pinch'),support('fist')],6,false);assert.deepEqual(events,[]);assert.deepEqual(powers,[]);
  frames([objects(),support()],6);frames([objects('pinch'),support()],5);
  frames([support('pinch')],1);frames([objects(),support()],4);
  assert.ok(events.some(e=>e[0]==='release'&&e[1]===false));
  assert.ok(!events.some(e=>e[0]==='release'&&e[1]===true));
  frames([objects('pinch'),support()],4);await controller.scan();assert.match(status.at(-1),/1\/2/);
  frames([objects('pinch'),support('fist')],10); assert.deepEqual(powers,[]);
  controller.stop();assert.ok(stopped());
});
