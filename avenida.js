(function () {
 'use strict';

 const ID = 'avenida';
 const STEP = 1 / 60;
 const MAX_STEPS = 5;
 const PANEL_COLS = 6;
 const PANEL_ROWS = 8;
 const PANEL_W = 0.42;
 const PANEL_H = 2.12;
 const PANEL_D = 1.55;
 const STAGES = ['', 'Despertar', 'El coche', 'El árbol', 'El edificio', 'Final'];
 const objective = $('objective');

 let RAPIER = null;
 let rapierReady = false;
 let readyError = '';
 let world = null;
 let eventQueue = null;
 let accumulator = 0;
 let active = false;
 let loading = false;
 let startToken = 0;
 let rain = null;
 let drops = null;
 let glass = null;
 let facadeBacking = null;
 let rumbleAt = 0;
 let hintAt = 0;
 let lastImpactAt = 0;
 let district;
 let batches, splashes;

 const managed = [];
 const colliderOwners = new Map();
 const sceneExtras = [];
 const panels = [];
 const trees = [];
 const officers = [];
 const patrols = [];
 const grabbed = new Set();
 const crushedGeometry = [];

 const mission = {
  stage: 0,
  stageT: 0,
  grabs: 0,
  throws: 0,
  carThrown: false,
  leadCar: null,
  leadOfficersOut: false,
  treeBlocked: false,
  patrolsStopped: 0,
  treeLostT: 0,
  facadeStarted: false,
  facadeQueue: [],
  facadeClock: 0,
  panelsLoose: 0,
  panelsFallen: 0,
  finalT: 0,
  finished: false
 };

 const ready = (async function loadRapier() {
  try {
   const module = await import('./vendor/rapier.mjs');
   const api = module.default;
   await api.init();
   RAPIER = api;
   rapierReady = true;
   return api;
  } catch (error) {
   readyError = error && error.message ? error.message : String(error);
   console.error('Avenida: no se pudo cargar Rapier', error);
   return null;
  }
 })();

 const AVMAT = {
  aluminium: new THREE.MeshStandardMaterial({ color: col('#8d9295'), roughness: 0.28, metalness: 0.72 }),
  glass: new THREE.MeshStandardMaterial({ color: col('#77909a'), roughness: 0.08, metalness: 0.18, transparent: true, opacity: 0.68 }),
  plastic: new THREE.MeshStandardMaterial({ color: col('#24282a'), roughness: 0.72 }),
  bag: new THREE.MeshStandardMaterial({ color: col('#17191a'), roughness: 0.9 }),
  orange: new THREE.MeshStandardMaterial({ color: col('#c65f1d'), roughness: 0.75 }),
  sign: new THREE.MeshStandardMaterial({ color: col('#697176'), roughness: 0.42, metalness: 0.52 }),
  paper: new THREE.MeshStandardMaterial({ color: col('#59646b'), roughness: 0.68, metalness: 0.2 }),
  soil: new THREE.MeshStandardMaterial({ color: col('#43352a'), roughness: 1 }),
  root: new THREE.MeshStandardMaterial({ color: col('#39291f'), roughness: 1 }),
  concrete: new THREE.MeshStandardMaterial({ color: col('#777a79'), roughness: 0.94 }),
  brick: new THREE.MeshStandardMaterial({ color: col('#75605a'), roughness: 0.94 }),
  window: new THREE.MeshStandardMaterial({ color: col('#52636b'), roughness: 0.12, metalness: 0.34, transparent: true, opacity: 0.82 }),
  armor: new THREE.MeshStandardMaterial({ color: col('#343a3b'), roughness: 0.48, metalness: 0.58 }),
  armorDark: new THREE.MeshStandardMaterial({ color: col('#171b1c'), roughness: 0.58, metalness: 0.3 })
 };
 const RAIN_NORMAL = col('#8b999d');

 const AVGEO = {
  can: new THREE.CylinderGeometry(0.08, 0.08, 0.28, 12),
  canTop: new THREE.CylinderGeometry(0.073, 0.073, 0.008, 12),
  bottle: new THREE.CylinderGeometry(0.065, 0.075, 0.31, 10),
  bottleNeck: new THREE.CylinderGeometry(0.027, 0.052, 0.12, 10),
  bag: new THREE.SphereGeometry(0.32, 10, 8),
  cone: new THREE.ConeGeometry(0.19, 0.5, 12),
  stripe: new THREE.CylinderGeometry(.061, .092, .08, 12, 1, true),
  label: new THREE.CylinderGeometry(.081, .081, .195, 16, 1, true),
  cap: new THREE.CylinderGeometry(.032, .032, .032, 12),
  coneBase: new THREE.BoxGeometry(0.42, 0.045, 0.42),
  pole: new THREE.CylinderGeometry(0.025, 0.03, 1.35, 8),
  signPlate: new THREE.BoxGeometry(0.58, 0.45, 0.045),
  newsBox: new THREE.BoxGeometry(0.58, 0.94, 0.48),
  branch: new THREE.CylinderGeometry(0.72, 1, 1, 8),
  rootBall: new THREE.SphereGeometry(0.58, 10, 7),
  panel: new THREE.BoxGeometry(PANEL_W, PANEL_H, PANEL_D),
  soilChunk: new THREE.DodecahedronGeometry(0.16, 0),
  slab: new THREE.BoxGeometry(0.55, 0.16, 0.42),
  shard: new THREE.BufferGeometry()
 };

 AVGEO.shard.setAttribute('position', new THREE.Float32BufferAttribute([
  -0.07, -0.025, 0,
  0.09, -0.015, 0,
  0.01, 0.12, 0
 ], 3));

 function mesh(geometry, material, x, y, z) {
  const value = new THREE.Mesh(geometry, material);
  value.position.set(x || 0, y || 0, z || 0);
  value.castShadow = true;
  value.receiveShadow = true;
  return value;
 }

 function addStick(group, ax, ay, az, bx, by, bz, radius, material) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const direction = b.clone().sub(a);
  const value = mesh(AVGEO.branch, material);
  value.position.copy(a).add(b).multiplyScalar(0.5);
  value.scale.set(radius, direction.length(), radius);
  value.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  group.add(value);
  return value;
 }

 function canGroup() {
  const group = new THREE.Group();
  const label = tmat('avEtiqueta', (g,w,h)=>{
   g.fillStyle='#863427';g.fillRect(0,0,w,h);
   g.fillStyle='#f9e6bb';
   for(let i=0;i<3;i++){
    const x=w*(i+.5)/3;
    g.beginPath();g.arc(x,h*.49,w*.125,0,2*Math.PI);g.fill();
   }
   g.fillRect(0,h*.08,w,h*.023);g.fillRect(0,h*.89,w,h*.023);
   speck(g,w,h,260,['#79352d','#ffc386'],1);
  }, {roughness:.32,metalness:.25});
  group.add(mesh(AVGEO.can, AVMAT.aluminium), mesh(AVGEO.label, label),
   mesh(AVGEO.canTop, AVMAT.aluminium, 0, 0.144, 0), mesh(AVGEO.canTop, AVMAT.aluminium, 0, -0.144, 0));
  return group;
 }

 function bottleGroup() {
  const group = new THREE.Group();
  group.add(mesh(AVGEO.cap, AVMAT.plastic, 0, .234, 0), mesh(AVGEO.bottle, AVMAT.glass, 0, -0.04, 0), mesh(AVGEO.bottleNeck, AVMAT.glass, 0, 0.175, 0));
  return group;
 }

 function trashBagGroup() {
  const group = new THREE.Group();
  const bag = mesh(AVGEO.bag, AVMAT.bag, 0, -0.03, 0);
  bag.scale.set(0.85, 1.15, 0.75);
  group.add(bag);
  addStick(group, -0.08, 0.27, 0, 0, 0.42, 0, 0.035, AVMAT.bag);
  addStick(group, 0.08, 0.27, 0, 0, 0.42, 0, 0.035, AVMAT.bag);
  return group;
 }

 function coneGroup() {
  const group = new THREE.Group();
  group.add(mesh(AVGEO.stripe, mat('#f4edd6'), 0, .09, 0), mesh(AVGEO.coneBase, AVMAT.plastic, 0, -0.227, 0), mesh(AVGEO.cone, AVMAT.orange, 0, 0.04, 0));
  return group;
 }

 function signGroup() {
  const group = new THREE.Group();
  group.add(mesh(AVGEO.pole, AVMAT.sign, 0, -0.12, 0), mesh(AVGEO.signPlate, AVMAT.sign, 0, 0.67, 0));
  return group;
 }

 // La ciudad y la misión comparten los mismos modelos y texturas de árboles.
 const loader = new THREE.TextureLoader();
 const bark = loader.load('./assets/corteza.webp');
 bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
 bark.repeat.set(2, 3);
 const leaves = loader.load('./assets/ramaje.webp');
 bark.encoding = leaves.encoding = THREE.sRGBEncoding;
 const streetTree = createStreetTrees(THREE,
  new THREE.MeshStandardMaterial({map: bark, roughness: .94}),
  new THREE.MeshStandardMaterial({map: leaves, roughness: .86})
 );
 function treeGroup() {
  const group = new THREE.Group();
  const trunk = streetTree(0);
  trunk.position.y = -3.75;
  trunk.scale.set(1.46, 1.71, 1.46);
  group.add(trunk);
  for (let index = 0; index < 6; index++) {
   const angle = index / 6 * Math.PI * 2;
   addStick(group, Math.cos(angle) * 0.16, -3.58, Math.sin(angle) * 0.16, Math.cos(angle) * 1.0, -3.78, Math.sin(angle) * 0.9, 0.09, AVMAT.root);
  }
  const ball = mesh(AVGEO.rootBall, AVMAT.soil, 0, -3.55, 0);
  ball.scale.set(1.2, 0.76, 1.15);
  group.add(ball);
  return group;
 }

 let facadeTex = null;
 function facadeMaterials() {
  if (facadeTex) return facadeTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8f8b83'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = Math.random(); g.fillStyle = 'rgba(' + (v > .5 ? '255,255,255' : '0,0,0') + ',' + (Math.random() * .06) + ')'; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  for (let i = 0; i < 6; i++) { const x = Math.random() * 256; const gr = g.createLinearGradient(x, 0, x + 10, 0); gr.addColorStop(0, 'rgba(40,36,30,0)'); gr.addColorStop(.5, 'rgba(40,36,30,.10)'); gr.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = gr; g.fillRect(x, 0, 10, 256); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  facadeTex = {
   wall: new THREE.MeshStandardMaterial({ map: t, color: col('#ffffff'), roughness: 0.93 }),
   frame: new THREE.MeshStandardMaterial({ color: col('#2b2f31'), roughness: 0.55, metalness: 0.45 }),
   glass: new THREE.MeshStandardMaterial({ color: col('#1c2428'), roughness: 0.06, metalness: 0.65, envMapIntensity: 1.2 }),
   lit: new THREE.MeshStandardMaterial({ color: col('#2a2a24'), emissive: col('#c9b58a'), emissiveIntensity: 0.35, roughness: 0.2 }),
   sill: new THREE.MeshStandardMaterial({ color: col('#a29d93'), roughness: 0.85 })
  };
  return facadeTex;
 }
 function panelMesh(options) {
  const M = facadeMaterials();
  const type = options && options.panelType;
  const group = new THREE.Group();
  const fx = -PANEL_W / 2;
  group.add(box(PANEL_W, PANEL_H, PANEL_D, M.wall, 0, 0, 0));
  if (type === 'store') {
   group.add(box(0.05, PANEL_H * 0.78, PANEL_D * 0.92, M.frame, fx - 0.01, -PANEL_H * 0.08, 0));
   group.add(box(0.04, PANEL_H * 0.7, PANEL_D * 0.84, M.glass, fx - 0.03, -PANEL_H * 0.1, 0));
  } else if (type !== 'solid') {
   const lit = Math.random() < 0.18;
   group.add(box(0.05, 1.3, 1.02, M.frame, fx - 0.01, 0.16, 0));
   group.add(box(0.04, 1.18, 0.9, lit ? M.lit : M.glass, fx - 0.03, 0.16, 0));
   group.add(box(0.05, 1.18, 0.04, M.frame, fx - 0.05, 0.16, 0));
   group.add(box(0.16, 0.07, 1.14, M.sill, fx - 0.05, -0.53, 0));
  }
  return group;
 }

 function armoredGroup() {
  const group = new THREE.Group();
  group.add(
   box(2.35, 1.85, 5.9, AVMAT.armor, 0, 0, 0),
   box(2.05, 0.56, 1.65, AVMAT.armorDark, 0, 1.05, 1.55),
   box(1.65, 0.48, 0.05, AVMAT.window, 0, 1.03, 2.4),
   box(1.65, 0.15, 0.18, AVMAT.armorDark, 0, -0.72, 3.02)
  );
  for (const x of [-1, 1]) for (const z of [-1.75, 1.75]) {
   const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.3, 16), AVMAT.armorDark);
   wheel.rotation.z = Math.PI / 2;
   wheel.position.set(x * 1.13, -0.78, z);
   wheel.castShadow = true;
   group.add(wheel);
  }
  return group;
 }

 Object.assign(KINDS, {
  avLata: ['una lata', [0.16, 0.28, 0.16], '#8d9295', 0.18],
  avBotella: ['una botella', [0.15, 0.43, 0.15], '#77909a', 0.34],
  avBolsa: ['una bolsa de basura', [0.55, 0.65, 0.5], '#17191a', 2.2],
  avCono: ['un cono', [0.42, 0.55, 0.42], '#c65f1d', 1.4],
  avCartel: ['una señal', [0.58, 1.55, 0.16], '#697176', 7],
  avPeriodico: ['un cajón de periódicos', [0.58, 0.94, 0.48], '#59646b', 18],
  avArbol: ['un árbol', [4.8, 8, 4.8], '#4a382a', 650],
  avPanel: ['un panel de fachada', [PANEL_W, PANEL_H, PANEL_D], '#777a79', 85],
  avBlindado: ['un camión blindado', [2.4, 2.4, 6.2], '#343a3b', 720],
  avTierra: ['tierra y raíces', [0.34, 0.3, 0.34], '#43352a', 2.4],
  avLosa: ['un trozo de acera', [0.55, 0.16, 0.42], '#777a79', 8]
 });

 Object.assign(BUILD, {
  avLata: canGroup,
  avBotella: bottleGroup,
  avBolsa: trashBagGroup,
  avCono: coneGroup,
  avCartel: signGroup,
  avPeriodico: function () { return mesh(AVGEO.newsBox, AVMAT.paper); },
  avArbol: treeGroup,
  avPanel: panelMesh,
  avBlindado: armoredGroup,
  avTierra: function () { return mesh(AVGEO.soilChunk, AVMAT.soil); },
  avLosa: function () { return mesh(AVGEO.slab, AVMAT.concrete); }
 });

 function bodyType(name) {
  if (name === 'fixed') return RAPIER.RigidBodyDesc.fixed();
  if (name === 'kinematic') return RAPIER.RigidBodyDesc.kinematicPositionBased();
  return RAPIER.RigidBodyDesc.dynamic();
 }

 function colliderDesc(spec) {
  let value;
  if (spec.kind === 'ball') value = RAPIER.ColliderDesc.ball(spec.r);
  else if (spec.kind === 'capsule') value = RAPIER.ColliderDesc.capsule(spec.half, spec.r);
  else if (spec.kind === 'cylinder') value = RAPIER.ColliderDesc.cylinder(spec.half, spec.r);
  else value = RAPIER.ColliderDesc.cuboid(spec.hx, spec.hy, spec.hz);
  if (spec.x || spec.y || spec.z) value.setTranslation(spec.x || 0, spec.y || 0, spec.z || 0);
  if (spec.rotation) value.setRotation(spec.rotation);
  value.setDensity(0);
  value.setFriction(spec.friction === undefined ? 0.72 : spec.friction);
  value.setRestitution(spec.restitution === undefined ? 0.08 : spec.restitution);
  value.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
  value.setContactForceEventThreshold(spec.threshold || 18);
  return value;
 }

 function attachBody(object, options) {
  options = options || {};
  const kind = options.type || 'dynamic';
  const vehicle = ['coche', 'taxi', 'patrulla', 'bus', 'avBlindado'].includes(object.kind);
  const mass = Math.max(0.05, object.mass || 1);
  const quaternion = object.m.quaternion;
  const descriptor = bodyType(kind)
   .setTranslation(object.p.x, object.p.y, object.p.z)
   .setRotation({ x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w })
   .setAdditionalMass(vehicle || options.inertia ? 0 : mass)
   .setCanSleep(true);
  if (kind === 'dynamic') {
   descriptor.setLinearDamping(options.linearDamping === undefined ? 0.16 : options.linearDamping);
   descriptor.setAngularDamping(options.angularDamping === undefined ? 0.34 : options.angularDamping);
   descriptor.setSleeping(!!options.sleeping);
   descriptor.setCcdEnabled(!!options.ccd);
  }
  const rigidBody = world.createRigidBody(descriptor);
  const specs = options.colliders || [{ kind: 'box', hx: object.hx * 0.94, hy: object.hh * 0.94, hz: object.hz * 0.94, threshold: Math.max(12, Math.min(100, object.mass * 1.5)) }];
  const handles = [];
  const data = {
   rb: rigidBody,
   type: kind,
   colliders: handles,
   target: { x: object.p.x, y: object.p.y, z: object.p.z },
   pos: { x: 0, y: 0, z: 0 },
   rot: { x: 0, y: 0, z: 0, w: 1 },
   vel: { x: 0, y: 0, z: 0 },
   ang: { x: 0, y: 0, z: 0 },
   force: { x: 0, y: 0, z: 0 },
   vehicle,
   shadow: vehicle && object.m.getObjectByName('contactShadow'),
   liftTime: 0,
   wasHeld: false,
   wasFrozen: false,
   persistent: options.persistent !== false,
   glassBurst: false
  };
  for (const spec of specs) {
   const shape = colliderDesc(spec);
   // Los vehículos tienen un solo volumen. Su distribución de masa da a
   // Rapier la inercia de la carrocería en los rebotes y los aterrizajes.
   if (vehicle || options.inertia) shape.setMass(mass);
   const collider = world.createCollider(shape, rigidBody);
   handles.push(collider.handle);
   colliderOwners.set(collider.handle, object);
  }
  if (kind === 'dynamic') rigidBody.recomputeMassPropertiesFromColliders();
  if (data.shadow) {
   data.shadow.castShadow = data.shadow.receiveShadow = false;
   S.add(data.shadow);
   groundShadow(object, data.shadow);
  }
  object.rb = rigidBody;
  object._av = data;
  object.asleep = 1;
  managed.push(object);
  return object;
 }

 function removeBody(object) {
  const data = object && object._av;
  if (!data) return;
  if (data.shadow) S.remove(data.shadow);
  for (const handle of data.colliders) colliderOwners.delete(handle);
  if (world && data.rb && data.rb.isValid()) {
   try { world.removeRigidBody(data.rb); } catch (error) { console.warn('Avenida: no se pudo retirar un cuerpo', error); }
  }
  object.rb = null;
  object._av = null;
 }

 function addStaticBox(x, y, z, hx, hy, hz, friction) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
  world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(friction === undefined ? 0.86 : friction), body);
  return body;
 }

 function setDynamic(object) {
  if (!object || !object._av) return;
  const data = object._av;
  if (data.type !== 'dynamic') {
   data.rb.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
   if (!data.vehicle) data.rb.setAdditionalMass(Math.max(0.05, object.mass || 1), true);
   data.rb.recomputeMassPropertiesFromColliders();
   data.rb.setLinearDamping(0.16);
   data.rb.setAngularDamping(0.34);
   data.type = 'dynamic';
  }
  data.rb.wakeUp();
 }

 function spawnObject(kind, x, y, z, options, bodyOptions) {
  const object = addObj(kind, x, y, z, options);
  return attachBody(object, bodyOptions);
 }

 function resetMissionState() {
  grabbed.clear();
  panels.length = 0;
  trees.length = 0;
  officers.length = 0;
  patrols.length = 0;
  Object.assign(mission, {
   stage: 0,
   stageT: 0,
   grabs: 0,
   throws: 0,
   carThrown: false,
   leadCar: null,
   leadOfficersOut: false,
   treeBlocked: false,
   patrolsStopped: 0,
   treeLostT: 0,
   facadeStarted: false,
   facadeQueue: [],
   facadeClock: 0,
   panelsLoose: 0,
   panelsFallen: 0,
   finalT: 0,
   finished: false
  });
 }

 function cleanupPhysics() {
  LLUVIA.hide();
  MANZANAS.hide();
  for(const geometry of crushedGeometry)geometry.dispose();
  crushedGeometry.length=0;
  batches?.dispose();
  batches=null;
  splashes?.clear();
  PULSO.clear();
  active = false;
  loading = false;
  objective.hidden = true;
  document.body.classList.remove('avenida');
  for (const object of managed) {
   if (object._av?.shadow) S.remove(object._av.shadow);
   object.rb = null;
   object._av = null;
  }
  managed.length = 0;
  colliderOwners.clear();
  if (eventQueue) {
   try { eventQueue.free(); } catch (error) { console.warn('Avenida: no se pudo liberar la cola', error); }
   eventQueue = null;
  }
  if (world) {
   try { world.free(); } catch (error) { console.warn('Avenida: no se pudo liberar Rapier', error); }
   world = null;
  }
  accumulator = 0;
  for (const value of sceneExtras) S.remove(value);
  sceneExtras.length = 0;
  if (rain) {
   S.remove(drops);
   drops.geometry.dispose();
   drops.material.dispose();
   drops = null;
   S.remove(rain);
   rain.geometry.dispose();
   rain.material.dispose();
   rain = null;
  }
  if (glass) {
   S.remove(glass.mesh);
   glass.mesh.geometry.dispose();
   glass.mesh.material.dispose();
   glass = null;
  }
  facadeBacking = null;
 }

 function stopMission(clearLegacy) {
  startToken++;
  cleanupPhysics();
  if (clearLegacy) resetWorld();
 }

 let hiddenSkyline = [];
 function hideFarSkyline() {
  hiddenSkyline.forEach(function (g) { g.visible = true; });
  hiddenSkyline = [];
  const seen = new Set();
  S.updateMatrixWorld(true);
  S.traverse(function (o) {
   if (!(o.isMesh || o.isSprite) || !o.geometry || o.parent === S || o.userData.distant) return;
   if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
   const bs = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
   if (bs.radius < 300 && bs.center.z < -95 && bs.center.y > 12) seen.add(o);
  });
  seen.forEach(function (g) { if (g.visible) { g.visible = false; hiddenSkyline.push(g); } });
 }
 EXT.start.push(function () { if (MODE !== ID) { hiddenSkyline.forEach(function (g) { g.visible = true; }); hiddenSkyline = []; } });
 function applyOvercast() {
  hideFarSkyline();
  CIN.applyArenaMood(ID);
  S.fog.color.copy(col('#91a8bb'));
  S.fog.near = 6;
  S.fog.far = 122;
  const storm=PULSO.selected==='tormenta';
  R.toneMappingExposure = storm ? 0.57 : 0.67;
  hemi.color.copy(col('#acc9e4'));
  hemi.groundColor.copy(col('#3b4655'));
  hemi.intensity = 0.72;
  amb.intensity = 0.15;
  sun.color.copy(col('#ffe4c1'));
  sun.intensity = 0.56;
  sun.position.set(-14, 26, -41);
  sun.target.position.set(0, 0, -17);
  const shadowCamera=sun.shadow.camera;
  shadowCamera.left=shadowCamera.bottom=-22;
  shadowCamera.right=shadowCamera.top=22;
  shadowCamera.updateProjectionMatrix();
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.00025;
  fill.color.copy(col('#bfd7ef'));
  fill.intensity = 0.38;
  if(storm){
   S.fog.color.copy(col('#587092'));
   S.fog.far=120;
   sun.color.copy(col('#a3c6ef'));
   sun.intensity=.28;
   hemi.color.copy(col('#759ac4'));
   hemi.groundColor.copy(col('#32415b'));
   fill.color.copy(col('#a9d2ff'));
  }
  S.traverse(function (object) {
   const uniforms = object.material && object.material.uniforms;
   if (!uniforms || !uniforms.uTop || !uniforms.uMid || !uniforms.uLow || !uniforms.uHaze) return;
   // Nubosidad azul sobre el último claro de luz al fondo de la avenida.
   if (!object.userData.avOvercastMat) {
    object.userData.avOvercastMat = new THREE.ShaderMaterial({
     side: object.material.side, depthWrite: false, fog: false,
     uniforms: { uStorm:{value:0},uTime: { value: 0 }, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
     vertexShader: 'varying vec3 vDir;void main(){vDir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader: 'varying vec3 vDir;uniform float uTime,uStorm;' +
      'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}' +
      'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}' +
      'float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*ns(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}' +
      'void main(){vec3 d=normalize(vDir);float h=d.y;' +
      'vec3 top=vec3(.085,.16,.235),hor=vec3(.61,.68,.72);' +
      'vec3 c=mix(hor,top,smoothstep(0.,.52,h));' +
      'vec2 uv=d.xz/(max(0.,h)+.13)*1.45+vec2(uTime*.004,uTime*.002);' +
      'float n=fb(uv)+.24*fb(uv*2.8+3.1);' +
      'float cloud=smoothstep(.4,.88,n)*smoothstep(0.,.16,h);' +
      'float light=pow(max(0.,dot(d,normalize(vec3(-.09,.08,-1.)))),36.);' +
      'c*=1.-cloud*.38;' +
      'c+=vec3(.33,.17,.054)*light*(1.-cloud);' +
      'if(h<0.)c=hor*.85;' +
      'if(uStorm>.5){'+
      ' float halo=pow(max(0.,dot(d,normalize(vec3(.05,.28,-1.)))),12.);'+
      ' c=c*vec3(.32,.47,.67)+halo*vec3(.16,.29,.52)*(1.-cloud)*(.83+.17*sin(uTime*1.8));'+
      '}'+
      'gl_FragColor=vec4(c,1.);}'
    });
   }
   object.material = object.userData.avOvercastMat;
   object.material.uniforms.uStorm.value=storm?1:0;
  });
  document.body.classList.remove('mode-rooftop', 'mode-duel', 'mode-bank');
  document.body.classList.add('mode-streets');
 }

 function createRain() {
  const count = $('liteChk').checked ? 1200 : 2400;
  const positions = new Float32Array(count * 6);
  for (let index = 0; index < count; index++) resetDrop(positions, index, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({ color: RAIN_NORMAL, transparent: true, opacity: 0.26, depthWrite: false });
  rain = new THREE.LineSegments(geometry, material);
  rain.frustumCulled = false;
  rain.renderOrder = 2;
  S.add(rain);
  // Se comparte la posición inicial de cada estela. Al parar el tiempo se
  // ven esas mismas gotas con un brillo en el borde, en una sola pasada.
  const beads = new THREE.BufferGeometry();
  beads.setAttribute('position', geometry.attributes.position);
  beads.setIndex(Array.from({length:count}, (_,i)=>2*i));
  drops = new THREE.Points(beads, new THREE.ShaderMaterial({
   uniforms:{ focal:{value:1} }, transparent:true, depthWrite:false,
   vertexShader:`
    uniform float focal;
    varying float fade;
    void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     float d=max(.2,-p.z);
     fade=(1.-smoothstep(9.,26.,d))*smoothstep(.45,1.,d);
     gl_PointSize=clamp(.038*focal/d,1.,16.);
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    varying float fade;
    void main(){
     vec2 p=(gl_PointCoord-.5)*vec2(2.45,2.);
     float r=dot(p,p);
     if(r>1.)discard;
     float spark=pow(max(0.,1.-length(p+vec2(.24,.44))),6.);
     float rim=smoothstep(.3,.97,r);
     vec3 c=mix(vec3(.23,.48,.65),vec3(.87,.96,1.),rim+spark*1.8);
     gl_FragColor=vec4(c,fade*(.3+.54*rim+spark)*(1.-smoothstep(.79,1.,r)));
    }`
  }));
  drops.name='Gotas suspendidas';
  drops.visible=drops.frustumCulled=false;
  drops.renderOrder=3;
  S.add(drops);
 }

 function resetDrop(array, index, initial) {
  const offset = index * 6;
  const near = index % 4 === 0;
  const city=PULSO.selected==='ciudad';
  const x = city?cam.position.x+(Math.random()-.5)*35:(Math.random() - 0.5) * (near ? 14 : 38);
  const y = initial ? Math.random() * 15 : 12 + Math.random() * 4;
  const z = city?cam.position.z+(Math.random()-.5)*35:near ? -1.1 - Math.random() * 10 : 4 - Math.random() * 76;
  const length = near ? .045 + Math.random() * .09 : .18 + Math.random() * .32;
  array[offset] = x;
  array[offset + 1] = y;
  array[offset + 2] = z;
  array[offset + 3] = x + 0.035;
  array[offset + 4] = y + length;
  array[offset + 5] = z - 0.018;
 }

 function updateRain(sdt) {
  if (!rain) return;
  const frozen = !!stopOn || stopK < 0.82 || mission.stage === 5;
  LLUVIA.draw(frozen);
  drops.visible = frozen;
  rain.visible = !frozen;
  if (frozen) {
   drops.material.uniforms.focal.value = innerHeight * R.getPixelRatio() * cam.projectionMatrix.elements[5] / 2;
   return;
  }
  const attribute = rain.geometry.attributes.position;
  const array = attribute.array;
  for (let index = 0; index < array.length; index += 6) {
   const fall = sdt * (11 + ((index / 6) % 7) * 0.55);
   array[index] += sdt * 0.65;
   array[index + 1] -= fall;
   array[index + 3] += sdt * 0.65;
   array[index + 4] -= fall;
   if (array[index + 4] < 0) resetDrop(array, index / 6, false);
  }
  attribute.needsUpdate = true;
 }

 function createGlassPool() {
  const count = 96;
  const material = AVMAT.glass.clone();
  material.side = THREE.DoubleSide;
  const geometry = AVGEO.shard.clone();
  const instanced = new THREE.InstancedMesh(geometry, material, count);
  instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  instanced.frustumCulled = false;
  const dummy = new THREE.Object3D();
  for (let index = 0; index < count; index++) {
   dummy.scale.setScalar(0);
   dummy.updateMatrix();
   instanced.setMatrixAt(index, dummy.matrix);
  }
  S.add(instanced);
  glass = {
   mesh: instanced,
   count,
   cursor: 0,
   pos: new Float32Array(count * 3),
   vel: new Float32Array(count * 3),
   spin: new Float32Array(count * 3),
   angle: new Float32Array(count * 3),
   life: new Float32Array(count),
   dummy
  };
 }

 function spawnGlass(position, amount) {
  if (!glass) return;
  const count = Math.min(amount || 8, glass.count);
  for (let item = 0; item < count; item++) {
   const index = glass.cursor++ % glass.count;
   const offset = index * 3;
   glass.pos[offset] = position.x + (Math.random() - 0.5) * 0.5;
   glass.pos[offset + 1] = position.y + (Math.random() - 0.5) * 0.4;
   glass.pos[offset + 2] = position.z + (Math.random() - 0.5) * 0.6;
   glass.vel[offset] = (Math.random() - 0.65) * 5;
   glass.vel[offset + 1] = 1.5 + Math.random() * 4;
   glass.vel[offset + 2] = (Math.random() - 0.5) * 5;
   glass.spin[offset] = Math.random() * 7;
   glass.spin[offset + 1] = Math.random() * 7;
   glass.spin[offset + 2] = Math.random() * 7;
   glass.angle.fill(0,offset,offset+3);
   glass.life[index] = 1.8 + Math.random() * 1.8;
  }
 }

 function updateGlass(sdt) {
  if (!glass || sdt <= 0) return;
  const value = glass.dummy;
  let changed = false;
  for (let index = 0; index < glass.count; index++) {
   if (glass.life[index] <= 0) continue;
   changed = true;
   const offset = index * 3;
   glass.life[index] -= sdt;
   if (glass.life[index] <= 0) {
    value.scale.setScalar(0);
   } else {
    glass.vel[offset + 1] -= 9.8 * sdt;
    glass.pos[offset] += glass.vel[offset] * sdt;
    glass.pos[offset + 1] += glass.vel[offset + 1] * sdt;
    glass.pos[offset + 2] += glass.vel[offset + 2] * sdt;
    if (glass.pos[offset + 1] < 0.04) {
     glass.pos[offset + 1] = 0.04;
     glass.vel[offset + 1] *= -0.18;
     glass.vel[offset] *= 0.72;
     glass.vel[offset + 2] *= 0.72;
    }
    value.position.set(glass.pos[offset], glass.pos[offset + 1], glass.pos[offset + 2]);
    for(let axis=offset;axis<offset+3;axis++){
     if(glass.pos[offset+1]<=.04)glass.spin[axis]*=.64;
     glass.angle[axis]+=glass.spin[axis]*sdt;
    }
    value.rotation.fromArray(glass.angle.subarray(offset,offset+3));
    value.scale.setScalar(Math.min(1, glass.life[index] * 3));
   }
   value.updateMatrix();
   glass.mesh.setMatrixAt(index, value.matrix);
  }
  if (changed) glass.mesh.instanceMatrix.needsUpdate = true;
 }

 function addTreePit(x, z) {
  const group = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), AVMAT.soil);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.175;
  group.add(soil);
  const curb = AVMAT.concrete;
  group.add(
   box(2.45, 0.12, 0.18, curb, 0, 0.18, -1.14),
   box(2.45, 0.12, 0.18, curb, 0, 0.18, 1.14),
   box(0.18, 0.12, 2.1, curb, -1.14, 0.18, 0),
   box(0.18, 0.12, 2.1, curb, 1.14, 0.18, 0)
  );
  group.position.set(x, 0, z);
  S.add(group);
  sceneExtras.push(group);
 }

 function buildFacade() {
  const backing = new THREE.Group();
  backing.add(
   box(0.65, 18.6, 10.7, AVMAT.armorDark, 12.72, 9.3, -27),
   box(1.3, 0.5, 11.4, AVMAT.concrete, 12.4, 18.85, -27)
  );
  S.add(backing);
  sceneExtras.push(backing);
  facadeBacking = backing;
  addStaticBox(12.72, 9.3, -27, 0.32, 9.3, 5.35, 0.82);
  for (let row = 0; row < PANEL_ROWS; row++) {
   for (let column = 0; column < PANEL_COLS; column++) {
    const z = -27 + (column - (PANEL_COLS - 1) / 2) * (PANEL_D + 0.08);
    const y = PANEL_H / 2 + 0.16 + row * (PANEL_H + 0.1);
    const panelType = row === 0 ? 'store' : (column === 0 || column === PANEL_COLS - 1) && row % 2 ? 'solid' : 'window';
    const panel = addObj('avPanel', 12.16, y, z, { asleep: true, panelType });
    panel.avPanel = { row, column, type: panelType, loose: false };
    panel.locked = true;
    panel.indestructible = true;
    attachBody(panel, {
     type: 'fixed',
     colliders: [{ kind: 'box', hx: PANEL_W * 0.48, hy: PANEL_H * 0.48, hz: PANEL_D * 0.48, friction: 0.76, threshold: 45 }]
    });
    panels.push(panel);
   }
  }
 }

 function buildStreetObjects() {
  // El suelo se extiende hasta las paredes para que las latas no caigan por los extremos.
  addStaticBox(0, -0.13, -50, 22.5, 0.13, 58, 0.88);
  addStaticBox(-10.05, 0.02, -50, 2.05, 0.12, 56, 0.94);
  addStaticBox(10.05, 0.02, -50, 2.05, 0.12, 56, 0.94);

  const small = [
   ['avLata', -2.8, -5.2], ['avLata', -1.5, -7.1], ['avLata', 2.3, -5.9], ['avLata', 3.1, -9.2],
   ['avBotella', -3.8, -10.2], ['avBotella', 1.1, -11.8], ['avBotella', 4.2, -7.8],
   ['avBolsa', -7.2, -13.5], ['avBolsa', 7.4, -18.2], ['avBolsa', -7.1, -27],
   ['avCono', -1.1, -15], ['avCono', 0.7, -16], ['avCono', 2.1, -15.4],
   ['avCartel', -8.9, -20], ['avCartel', 8.9, -35],
   ['avPeriodico', -9.6, -8.4], ['avPeriodico', 9.7, -22.5]
  ];
  for (const item of small) {
   const kind = item[0];
   const x = item[1];
   const z = item[2];
   const bodyOptions = { type: 'dynamic', sleeping: true, ccd: kind === 'avLata' || kind === 'avBotella' };
   if (kind === 'avLata') bodyOptions.colliders = [{ kind: 'cylinder', half: 0.14, r: 0.078, friction: 0.55, threshold: 8 }];
   if (kind === 'avBotella') bodyOptions.colliders = [{ kind: 'cylinder', half: 0.205, r: 0.07, friction: 0.48, restitution: 0.16, threshold: 8 }];
   spawnObject(kind, x, undefined, z, { asleep: true }, bodyOptions);
  }

  const cars=[[-5.7, -12, 0.04], [5.6, -23, -0.05], [-5.6, -37, 0.03], [5.7, -52, -0.04]];
  if(['reto','libre'].includes(PULSO.selected)){
   // La carga caída atraviesa ambos carriles. Mantener un coche al alcance
   // también en vertical, cuando las aceras quedan fuera del encuadre.
   cars.push([3.25,-11.5,-.43,true]);
   for(const [kind,x,z] of [
    ['barril',-2,-6.1],['barril',2.7,-7.3],['barril',4.8,-14],
    ['cajon',1.45,-5.4],['cajon',-3.35,-8.7],['cajon',-2.55,-9],
    ['caja',-.8,-4.6],['caja',-3.2,-11.2],['grande',-4.1,-15.8]
   ]){
    const barrel=kind==='barril';
    const o=spawnObject(kind,x,undefined,z,{asleep:true},{sleeping:true,
     colliders:barrel?[{kind:'cylinder',half:.45,r:.35}]:undefined});
    if(barrel){o.hx=o.hz=.35}
   }
  }
  for (const data of cars) {
   const car = addObj('coche', data[0], undefined, data[1], { asleep: true, taxi:data[3] });
   car.m.rotation.y = data[2];
   attachBody(car, { type: 'dynamic', sleeping: true, colliders: [{ kind: 'box', hx: 0.92, hy: 0.66, hz: 2.04, friction: 0.9, threshold: 70 }] });
  }
  const bus = addObj('bus', -5.2, undefined, -61, { asleep: true });
  bus.m.rotation.y = 0.02;
  attachBody(bus, { type: 'dynamic', sleeping: true, colliders: [{ kind: 'box', hx: 1.2, hy: 1.4, hz: 4.9, friction: 0.92, threshold: 110 }] });
  spawnObject('banca', -9.6, undefined, -15.5, { asleep: true }, { type: 'dynamic', sleeping: true });
  spawnObject('banca', 9.6, undefined, -43, { asleep: true }, { type: 'dynamic', sleeping: true });

  // Paredes invisibles: las fachadas y los extremos de la avenida retienen lo que lances.
  addStaticBox(-13.4, 20, -50, 0.4, 22, 60, 0.6);
  addStaticBox(13.4, 20, -50, 0.4, 22, 60, 0.6);
  addStaticBox(0, 20, 7.5, 14, 22, 0.4, 0.6);
  addStaticBox(0, 20, -108, 14, 22, 0.4, 0.6);
  addStaticBox(0, 42.5, -50, 14, 0.4, 60, 0.6);
  for (let index = 0; index < TREE_POS.length; index++) {
   addTreePit(TREE_POS[index][0], TREE_POS[index][1]);
   spawnTree(index);
  }
  buildFacade();
 }

 const TREE_POS = [[-10.1, -20], [10.15, -33], [-10.05, -45]];
 function spawnTree(index) {
  {
   const x = TREE_POS[index][0];
   const z = TREE_POS[index][1];
   const tree = addObj('avArbol', x, 4, z, { asleep: true });
   tree.avTree = { index, uprooted: false };
   attachBody(tree, {
    type: 'fixed',
    colliders: [
     { kind: 'capsule', half: 2.45, r: 0.36, y: -1.25, friction: 0.92, threshold: 80 },
     { kind: 'ball', r: 1.42, x: -0.65, y: 2.45, z: 0.1, friction: 0.72, threshold: 70 },
     { kind: 'ball', r: 1.38, x: 0.78, y: 2.65, z: -0.2, friction: 0.72, threshold: 70 },
     { kind: 'ball', r: 1.25, x: 0.05, y: 3.35, z: 0.45, friction: 0.72, threshold: 70 },
     { kind: 'ball', r: 0.62, x: 0, y: -3.5, z: 0, friction: 0.95, threshold: 80 }
    ]
   });
   trees.push(tree);
   return tree;
  }
 }

 function uprootTree(tree) {
  if (!tree || !tree.avTree || tree.avTree.uprooted) return;
  tree.avTree.uprooted = true;
  setDynamic(tree);
  tree._av.rb.setGravityScale(0.55, true);
  const base = tree._av.rb.translation(tree._av.pos);
  for (let index = 0; index < 6; index++) {
   const angle = index / 6 * Math.PI * 2;
   const chunk = spawnObject('avTierra', base.x + Math.cos(angle) * 0.7, 0.35 + Math.random() * 0.4, base.z + Math.sin(angle) * 0.7, null, {
    type: 'dynamic',
    ccd: true,
    persistent: false,
    colliders: [{ kind: 'ball', r: 0.17, friction: 0.88, threshold: 12 }]
   });
   chunk.ttl = 7;
   chunk._av.rb.applyImpulse({ x: Math.cos(angle) * (3 + Math.random() * 3), y: 4 + Math.random() * 4, z: Math.sin(angle) * (3 + Math.random() * 3) }, true);
  }
  for (let index = 0; index < 4; index++) {
   const angle = index / 4 * Math.PI * 2 + 0.4;
   const slab = spawnObject('avLosa', base.x + Math.cos(angle) * 1.0, 0.4, base.z + Math.sin(angle) * 1.0, null, { type: 'dynamic', ccd: true, persistent: false });
   slab.ttl = 8;
   slab._av.rb.applyImpulse({ x: Math.cos(angle) * 28, y: 34 + Math.random() * 18, z: Math.sin(angle) * 28 }, true);
   slab._av.rb.applyTorqueImpulse({ x: Math.random() * 12, y: Math.random() * 8, z: Math.random() * 12 }, true);
  }
  burst(new V(base.x, 0.3, base.z), '#766455', 28, 8);
  noise(0.9, 0.32, 240);
  tone(52, 0.9, 'sine', 0.08, 0, 31);
  shake = Math.max(shake, 0.55);
  slowFor(0.35, 0.45);
  big('RAÍCES FUERA', 0.9);
  ev('uproot');
 }

 function createWorld() {
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 4;
  world.numInternalPgsIterations = 1;
  world.maxCcdSubsteps = 1;
  eventQueue = new RAPIER.EventQueue(true);
  if(PULSO.selected==='puente'){
   world.numSolverIterations=8;
   PUENTE.populate(spawnObject,addStaticBox);
  }else if(PULSO.selected==='ciudad'){
   MANZANAS.boundaries(addStaticBox);
   URBE.populate(spawnObject);
  }else buildStreetObjects();
  if(['ciudad','libre'].includes(PULSO.selected))TALLER.populate(spawnObject,PULSO.selected==='ciudad');
  batches=agruparPiezas(managed);
  if(!splashes)splashes=crearSalpicaduras();
  createRain();
  createGlassPool();
 }

 function updateObjective() {
  let text = '';
  switch (mission.stage) {
   case 1:
    text = 'Objetos distintos ' + Math.min(3, mission.grabs) + '/3 · Lanzamientos ' + Math.min(1, mission.throws) + '/1';
    break;
   case 2:
    text = mission.carThrown ? 'Levanta a los dos agentes' : 'Levanta y lanza la patrulla';
    break;
   case 3:
    text = (mission.treeBlocked ? 'Calle bloqueada' : 'Cruza un árbol en la calle') + ' · Patrullas ' + mission.patrolsStopped + '/2';
    break;
   case 4:
    text = mission.facadeStarted ? 'Paneles caídos ' + Math.min(16, mission.panelsFallen) + '/16'
     : 'Sujeta un panel a la derecha y ' + (useCam ? 'cierra la izquierda' : IS_TOUCH ? 'mantén Alto' : 'mantén F');
    break;
   case 5:
    text = 'Misión cumplida';
    break;
  }
  if (objective.textContent !== text) objective.textContent = text;
 }

 function setStage(number) {
  mission.stage = number;
  mission.stageT = 0;
  $('rnd').textContent = STAGES[number];
  updateObjective();
  const token = startToken;
  if (number === 1) {
   big('DESPERTAR', 1.1);
   say(useCam ? 'Cierra la derecha para agarrar' : 'Mantén pulsado para agarrar');
   setTimeout(function () {
    if (token === startToken && active && mission.stage === 1) say(useCam ? 'Abre la derecha para lanzar' : IS_TOUCH ? 'Toca Lanzar con otro dedo' : 'Pulsa 2 para lanzar');
   }, 3200);
  } else if (number === 2) {
   big('EL COCHE', 1.1);
   say('Levanta la patrulla y lánzala');
   spawnLeadPatrol();
  } else if (number === 3) {
   big('EL ÁRBOL', 1.1);
   say('Lleva un árbol al centro y suéltalo');
   spawnBlockingPatrols();
   setTimeout(function () {
    if (token === startToken && active && mission.stage === 3) say('Suelta el árbol cuando esté horizontal');
   }, 3000);
  } else if (number === 4) {
   for (const panel of panels) panel.locked = false;
   big('EL EDIFICIO', 1.1);
   spawnFinalAttack();
  } else if (number === 5) {
   mission.finalT = 0;
   slowFor(0.06, 3.2);
   stopOn = 1;
   for (const officer of officers) {
    if (!officer.alive || !officer.cop || officer.cop.down) continue;
    setDynamic(officer);
    officer.v.set((Math.random() - 0.5) * 2, 4.2, -2);
    officer._av.rb.setLinvel({ x: officer.v.x, y: officer.v.y, z: officer.v.z }, true);
   }
   big('SILENCIO', 1.7);
  }
 }

 function spawnPatrolVehicle(x, z, target, speed, role) {
  const car = addObj('patrulla', x, undefined, z, { asleep: true });
  car.avDrive = { target, speed, role, stopped: false, crashed: false };
  attachBody(car, {
   type: 'kinematic',
   colliders: [{ kind: 'box', hx: 0.94, hy: 0.7, hz: 2.14, friction: 0.94, threshold: 90 }]
  });
  patrols.push(car);
  return car;
 }

 function spawnLeadPatrol() {
  mission.leadCar = spawnPatrolVehicle(-1.8, -78, -18, 17, 'lead');
  siren();
 }

 function spawnCop(x, z, rate) {
  const cop = addObj('poli', x, undefined, z, { asleep: true });
  cop.cop = { t: 1.3 + Math.random() * 1.2, st: 'idle', down: 0, rate: rate || 1.45 };
  cop.avCop = true;
  attachBody(cop, {
   type: 'kinematic',
   colliders: [{ kind: 'capsule', half: 0.52, r: 0.3, friction: 0.9, threshold: 24 }]
  });
  officers.push(cop);
  return cop;
 }

 function deployLeadOfficers() {
  if (mission.leadOfficersOut || !mission.leadCar) return;
  mission.leadOfficersOut = true;
  const car = mission.leadCar;
  spawnCop(car.p.x - 1.65, car.p.z + 0.8, 1.65);
  spawnCop(car.p.x + 1.65, car.p.z + 0.8, 1.65);
  tone(310, 0.12, 'square', 0.02);
  tone(310, 0.12, 'square', 0.02, 0.2);
  const token = startToken;
  setTimeout(function () {
   if (token === startToken && active && mission.stage === 2) say(useCam ? 'Levanta el índice izquierdo para detener el tiempo' : IS_TOUCH ? 'Mantén Alto para detener el tiempo' : 'Mantén Espacio para detener el tiempo');
  }, 600);
 }

 function spawnBlockingPatrols() {
  spawnPatrolVehicle(-2.6, -92, -7, 7.5, 'blocker');
  spawnPatrolVehicle(2.7, -102, -8, 8, 'blocker');
  siren();
 }

 function spawnFinalAttack() {
  const truck = addObj('avBlindado', 0, undefined, -76, { asleep: true });
  truck.avDrive = { target: -41, speed: 6.5, role: 'armor', stopped: false, crashed: false };
  attachBody(truck, {
   type: 'kinematic',
   colliders: [{ kind: 'box', hx: 1.18, hy: 1.16, hz: 3.05, friction: 0.96, threshold: 130 }]
  });
  patrols.push(truck);
  spawnCop(-3.3, -35.5, 1.8);
  spawnCop(0, -37.5, 1.9);
  spawnCop(3.3, -35, 1.8);
  siren();
 }

 function bothHandsForFacade() {
  return (useCam && mind.grip) || (!useCam && !!kb.f);
 }

 // Un objeto aplastado conserva su cuerpo, masa y agarre. La geometría de
 // fábrica se comparte entre vehículos, así que sólo se dobla la copia.
 const crushable=new Set(['coche','barril','caja','cajon','grande','avLata','avBotella','avCono','avPeriodico']);
 function canCrush(o){
  return (PULSO.timed||PULSO.free||PULSO.city)&&!!o?._av&&!o.crushed&&!o.locked&&crushable.has(o.kind);
 }

 function buckle(o){
  const car=o.kind==='coche',barrel=o.kind==='barril';
  o.m.traverse(part=>{
   if(!part.isMesh)return;
   const geo=part.geometry,p=geo.parameters;
   let dent;
   if(car&&geo.type==='ExtrudeGeometry')dent=geo.clone();
   else if(barrel&&p.height>.7)dent=new THREE.CylinderGeometry(.35,.34,.9,28,9);
   else if(part===o.m&&geo.type==='BoxGeometry')dent=new THREE.BoxGeometry(p.width,p.height,p.depth,6,4,5);
   else return;
   const pos=dent.attributes.position;
   const initial=pos.array.slice();
   for(let i=0;i<pos.count;i++){
    let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(car){
     // El techo cede de un lado y el capó se pliega sobre el eje delantero.
     const crease=Math.exp(-((z-1.35)**2)*7);
     y-=Math.max(0,y-.2)*(.53+.22*x);
     y+=.13*crease*Math.sin(13*z);
     x*=1+.13*crease;
    }else{
     const fold=Math.sin(y/o.hh*7+.75*x/o.hx)*.17;
     x*=1+fold;z*=1-fold*.8;
     y-=Math.max(0,y)*.55*Math.exp(-7*(x/o.hx)**2);
    }
    pos.setXYZ(i,x,y,z);
   }
   // Interpolar los pliegues sobre una copia privada del modelo. La
   // progresión coincide con la reducción del colisionador de Rapier.
   o._av.press.folds.push({dent,initial,end:pos.array.slice()});
   pos.array.set(initial);
   pos.setUsage(THREE.DynamicDrawUsage);
   crushedGeometry.push(dent);
   part.geometry=dent;
  });
 }

 function crush(o){
  if(!canCrush(o)||o!==held)return;
  const collider=world.getCollider(o._av.colliders[0]);
  const round=['barril','avLata','avBotella'].includes(o.kind);
  o.crushed=true;
  o._av.press={t:0,collider,round,h:o.hh,x:o.hx,z:o.hz,folds:[],
   size:round?{y:collider.halfHeight(),x:collider.radius()}:collider.halfExtents()};
  buckle(o);
  const pane=o.m.getObjectByName('Parabrisas agrietado');
  if(pane)pane.visible=true;
  const glass=!!pane||o.kind==='avBotella';
  if(glass)spawnGlass(o.p,pane?20:7);
  burst(o.p,glass?'#cbf4ff':'#ffbe79',14,3.8);
  ring(o.p,'#ffca80',o.r*1.8,.32);
  RESONANCIA.hit(o.p,o.mass,1,glass);
  noise(.32,.12,glass?2300:810);
  tone(146,.42,'triangle',.08,0,36);
  shake=Math.max(shake,o.mass>=60?.29:.1);
  stats.broken++;ev('crush');
 }

 function compress(o,dt){
  const a=o._av.press;
  a.t=Math.min(1,a.t+dt/.32);
  const k=1-(1-a.t)**3;
  for(const {dent,initial,end} of a.folds){
   const pos=dent.attributes.position;
   for(let i=0;i<initial.length;i++)pos.array[i]=initial[i]+(end[i]-initial[i])*k;
   pos.needsUpdate=true;
   dent.computeVertexNormals();
   if(a.t===1)dent.computeBoundingSphere();
  }
  const squash=1-k*(o._av.vehicle?.54:.7),spread=1+.11*k;
  o.m.scale.set(spread,squash,spread);
  o.hh=a.h*squash;o.hx=a.x*spread;o.hz=a.z*spread;
  o.r=1.1*Math.max(o.hh,o.hx,o.hz);
  const c=a.collider,s=a.size;
  if(a.round){
   c.setHalfHeight(s.y*squash);
   c.setRadius(s.x*spread);
  }else c.setHalfExtents({x:s.x*spread,y:s.y*squash,z:s.z*spread});
  if(o._av.vehicle)c.setMass(o.mass);
  o.rb.recomputeMassPropertiesFromColliders();
  if(a.t===1)o._av.press=null;
 }

 function breakPanel(panel, selected) {
  if (!panel || !panel.alive || !panel.avPanel || panel.avPanel.loose || !panel._av) return;
  panel.avPanel.loose = true;
  mission.panelsLoose++;
  setDynamic(panel);
  const body = panel._av.rb;
  const speed = selected ? 7.5 : 4.8 + Math.random() * 3.2;
  body.applyImpulse({
   x: -panel.mass * speed,
   y: panel.mass * (0.45 + Math.random() * 1.55),
   z: panel.mass * (Math.random() - 0.5) * 2.4
  }, true);
  body.applyTorqueImpulse({
   x: panel.mass * (Math.random() - 0.5) * 1.3,
   y: panel.mass * (Math.random() - 0.5) * 0.5,
   z: panel.mass * (Math.random() - 0.5) * 1.6
  }, true);
  panel.own = 'p';
  panel.fly = 1;
  burst(panel.p.clone(), panel.avPanel.type === 'window' ? '#b9cbd0' : '#aaa197', 4, 3);
 }

 function beginFacade(selected) {
  if (mission.facadeStarted) return;
  mission.facadeStarted = true;
  const row = selected.avPanel.row;
  const column = selected.avPanel.column;
  mission.facadeQueue = panels.filter(function (panel) { return panel.alive && panel !== selected; }).sort(function (a, b) {
   const da = Math.hypot(a.avPanel.row - row, a.avPanel.column - column);
   const db = Math.hypot(b.avPanel.row - row, b.avPanel.column - column);
   return da - db;
  }).slice(0, 27);
  breakPanel(selected, true);
  big('LA FACHADA CEDE', 1.1);
  noise(1.2, 0.38, 210);
  tone(43, 1.3, 'sine', 0.08, 0, 27);
  shake = Math.max(shake, 0.65);
  ev('facade');
 }

 function updateFacade(sdt) {
  if (!mission.facadeStarted) return;
  mission.facadeClock += sdt;
  while (mission.facadeClock >= 0.075 && mission.facadeQueue.length) {
   mission.facadeClock -= 0.075;
   breakPanel(mission.facadeQueue.shift(), false);
  }
 }

 function findBlockingTree() {
  for (const tree of trees) {
   if (!tree.alive || !tree.avTree.uprooted || !tree._av) continue;
   const position = tree._av.rb.translation(tree._av.pos);
   const rotation = tree._av.rb.rotation(tree._av.rot);
   const upY = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
   if (Math.abs(position.x) < 7.2 && position.z < -11 && position.z > -54 && position.y < 3.1 && Math.abs(upY) < 0.68) return tree;
  }
  return null;
 }

 function crashPatrol(car, tree) {
  if (!car || !car.avDrive || car.avDrive.crashed || !car._av) return;
  car.avDrive.crashed = true;
  car.avDrive.stopped = true;
  setDynamic(car);
  const directionX = tree ? (tree.p.x - car.p.x) * 0.42 : (Math.random() - 0.5) * 1.4;
  car._av.rb.setLinvel({ x: directionX, y: 0.25, z: 7.2 }, true);
  car._av.rb.setAngvel({ x: (Math.random() - 0.5) * 1.2, y: 0.25, z: directionX * -0.25 }, true);
  noise(0.65, 0.3, 190);
  tone(58, 0.65, 'sine', 0.07, 0, 34);
  burst(car.p.clone().setY(0.3), '#9a9084', 16, 6);
  shake = Math.max(shake, 0.42);
  slowFor(0.3, 0.38);
 }

 function updateDrivers(sdt) {
  if(PULSO.city){URBE.drive(sdt);return}
  const block = mission.stage === 3 ? findBlockingTree() : null;
  mission.treeBlocked = !!block;
  for (const vehicle of patrols) {
   if (!vehicle.alive || !vehicle._av || !vehicle.avDrive || vehicle.avDrive.stopped || vehicle._av.type !== 'kinematic') continue;
   const drive = vehicle.avDrive;
   const position = vehicle._av.rb.translation();
   if (drive.role === 'blocker' && block && position.z >= block.p.z - 7.5) {
    crashPatrol(vehicle, block);
    continue;
   }
   const nextZ = Math.min(drive.target, position.z + drive.speed * sdt);
   vehicle._av.rb.setNextKinematicTranslation({ x: position.x, y: position.y, z: nextZ });
   if (nextZ >= drive.target - 0.03) {
    if (drive.role === 'blocker') {
     if (block) crashPatrol(vehicle, block);
     else {
      hitPlayer(12, vehicle.p.clone());
      vehicle._av.rb.setNextKinematicTranslation({ x: vehicle.p.x, y: vehicle.p.y, z: -88 - Math.random() * 12 });
     }
    } else {
     drive.stopped = true;
     if (drive.role === 'lead') deployLeadOfficers();
    }
   }
  }
 }

 function springFor(object, data) {
  const body = data.rb;
  body.resetForces(false);
  body.resetTorques(false);
  const mass = Math.max(0.1, object.mass || 1);
  const position = body.translation(data.pos);
  const velocity = body.linvel(data.vel);
  let omega;
  let maxAcceleration;
  if (mass < 1) { omega = 30; maxAcceleration = 220; }
  else if (mass < 12) { omega = 18; maxAcceleration = 115; }
  else if (mass < 60) { omega = 11; maxAcceleration = 78; }
  else if (mass < 260) { omega = 6.7; maxAcceleration = 52; }
  else { omega = 4.4; maxAcceleration = 31; }
  let ax = omega * omega * (data.target.x - position.x) - 2 * omega * velocity.x;
  let ay = omega * omega * (data.target.y - position.y) - 2 * omega * velocity.y;
  let az = omega * omega * (data.target.z - position.z) - 2 * omega * velocity.z;
  // Al despegar, un pulso corto recorre el objeto y se amortigua. El reloj
  // avanza por pasos físicos incluso al mover lo sujeto con el tiempo parado.
  if (object.held==='p' && data.liftTime<.48) {
   const t=data.liftTime;
   const weight=Math.min(1,mass/150);
   const envelope=(1-t/.48)**2;
   ax+=Math.sin(t*(54-24*weight))*envelope*(11+weight*9);
   ay+=(Math.sin(t*43)*7+weight*6)*envelope;
   data.liftTime+=STEP;
  }
  const magnitude = Math.hypot(ax, ay, az);
  if (magnitude > maxAcceleration) {
   const scale = maxAcceleration / magnitude;
   ax *= scale;
   ay *= scale;
   az *= scale;
  }
  if (data.vehicle) {
   // El techo apunta en la dirección de la aceleración. Relajar el giro
   // hacia la vertical al frenar sin cambiar el rumbo del vehículo.
   const q = body.rotation();
   const upX = 2 * (q.x * q.y - q.w * q.z);
   const upZ = 2 * (q.y * q.z + q.w * q.x);
   const rate = body.angvel();
   const lean = Math.min(0.009, 0.24 / Math.max(1, Math.hypot(ax, az)));
   const response = 1 - Math.exp(-10 * STEP);
   data.ang.x = rate.x + (5 * (az * lean - upZ) - rate.x) * response;
   data.ang.y = rate.y * Math.exp(-3 * STEP);
   data.ang.z = rate.z + (5 * (upX - ax * lean) - rate.z) * response;
   body.setAngvel(data.ang, true);
  }
  // Alinear el tronco con los carriles al arrastrarlo al centro. La mano
  // controla su posición y Rapier sigue resolviendo el peso y los contactos.
  if (object.avTree && Math.abs(data.target.x) < 6) {
   const q = body.rotation();
   const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
   const upZ = 2 * (q.y * q.z + q.w * q.x);
   const direction = TREE_POS[object.avTree.index][0] < 0 ? 1 : -1;
   body.setAngvel({ x: 0, y: direction * upZ * 2.6, z: -direction * upY * 2.6 }, true);
  }
  data.force.x = ax * mass;
  data.force.y = ay * mass;
  data.force.z = az * mass;
  body.addForce(data.force, true);
 }

 function transferLegacyVelocity(object, data, thrown) {
  setDynamic(object);
  const mass = Math.max(0.1, object.mass || 1);
  const scale = thrown ? Math.max(0.26, Math.min(1, 4.1 / Math.sqrt(mass))) : 1;
  let x = object.v.x * scale;
  let y = object.v.y * scale;
  let z = object.v.z * scale;
  const sp = Math.hypot(x, y, z), cap = 38;
  if (sp > cap) { x *= cap / sp; y *= cap / sp; z *= cap / sp; }
  if (y > 14) y = 14;
  data.rb.setGravityScale(1, true);
  data.rb.setLinvel({ x, y, z }, true);
  if (thrown && data.vehicle) {
   // Conservar el balanceo del agarre y el impulso de la mano al soltar.
   const w = data.rb.angvel();
   data.rb.setAngvel({ x: w.x + z * 0.047, y: w.y + x * 0.035, z: w.z - x * 0.047 }, true);
  } else if (thrown) {
   const angularScale = Math.max(0.24, Math.min(1, 3.2 / Math.sqrt(mass)));
   data.rb.setAngvel({ x: object.spin.x * angularScale, y: object.spin.y * angularScale, z: object.spin.z * angularScale }, true);
  }
 }

 // Durante el alto solo el cuerpo sujeto responde al tiempo real. Los demás
 // conservan su velocidad para continuar la trayectoria al bajar el índice.
 function suspendBody(data, suspend) {
  const body = data.rb;
  if (suspend && !data.suspended) {
   data.suspended = { linear: body.linvel(), angular: body.angvel(), sleeping: body.isSleeping() };
   body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
  } else if (!suspend && data.suspended) {
   const saved = data.suspended;
   body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
   body.recomputeMassPropertiesFromColliders();
   body.setLinvel(saved.linear, true);
   body.setAngvel(saved.angular, true);
   if (saved.sleeping) body.sleep();
   data.suspended = null;
  }
 }

 function prepareBodies(dt, freeze) {
  for (let index = managed.length - 1; index >= 0; index--) {
   const object = managed[index];
   if (!object.alive || !object._av || !object._av.rb.isValid()) {
    removeBody(object);
    managed.splice(index, 1);
    continue;
   }
   const data = object._av;
   if(object.pieza){PUENTE.prepare(object);continue}
   const playerHeld = object.held === 'p' || object.held === 'lev';
   if (data.suspended && (!freeze || playerHeld)) suspendBody(data, false);
   if(data.press&&(!freeze||playerHeld))compress(object,dt);
   if (data.type === 'dynamic') {
    const lv = data.rb.linvel(), sp = Math.hypot(lv.x, lv.y, lv.z);
    if (sp > 48) data.rb.setLinvel({ x: lv.x * 48 / sp, y: lv.y * 48 / sp, z: lv.z * 48 / sp }, true);
    const tp = data.rb.translation();
    if (tp.y > 70 || tp.y < -20 || Math.abs(tp.x) > 160 || Math.abs(tp.z) > 260) { object.alive = false; if (object.m) object.m.visible = false; }
   }
   if (object === held && object.held === 'p' && H.ok) {
    // Objetivo directo de la mano: el resorte de Rapier ya da el peso; no sumar el retraso del lerp.
    const aim = camRayPoint(H.x, H.y, holdD);
    data.target.x = PULSO.city?THREE.MathUtils.clamp(aim.x,-49,49):Math.max(-12, Math.min(12, aim.x));
    data.target.y = Math.max(0.6 + (object.hh || 0.3), Math.min(30, aim.y));
    data.target.z = PULSO.city?THREE.MathUtils.clamp(aim.z,-89,9):Math.max(-104, Math.min(5, aim.z));
   } else if (object.orbit) {
    Object.assign(data.target, object.orbit);
   } else {
    data.target.x = object.p.x;
    data.target.y = object.p.y;
    data.target.z = object.p.z;
   }

   if (object.avTree && playerHeld && !object.avTree.uprooted) uprootTree(object);
   if (object.avPanel && object === held && !object.avPanel.loose) {
    if ((mission.stage === 4 || PULSO.free) && bothHandsForFacade()) beginFacade(object);
    else if (performance.now() > hintAt) {
     hintAt = performance.now() + 1800;
     say(useCam ? 'Cierra también la izquierda' : IS_TOUCH ? 'Mantén Alto con otro dedo' : 'Mantén F');
    }
   }
   if (playerHeld && data.type === 'kinematic' && !object.avCop) {
    if (object.avDrive) {
     object.avDrive.stopped = true;
     if (object.avDrive.role === 'lead') deployLeadOfficers();
    }
    setDynamic(object);
   }
   if (object.avCop && (playerHeld || (object.cop && object.cop.down))) setDynamic(object);

   const canSpring = playerHeld && data.type === 'dynamic';
   if (canSpring) {
    data.rb.setGravityScale(object.mass > 60 ? 0.55 : 0.12, true);
    if (!data.wasHeld) { data.liftTime = 0; data.rb.wakeUp(); }
    if (object.mass > 60) {
     P.st = Math.max(0, P.st - Math.min(6.5, object.mass / 115) * dt);
     shake = Math.max(shake, Math.min(0.18, object.mass / 5200));
     const now = performance.now();
     if (now > rumbleAt) {
      rumbleAt = now + 360;
      if (H.heldT > 1.6) RESONANCIA.hit(object.p, object.mass, .08);
     }
    }
   } else if (data.wasHeld && !playerHeld && data.type === 'dynamic') {
    data.rb.resetForces(true);
    data.rb.resetTorques(true);
    const thrown = !!object.fly && object.v.lengthSq() > 1;
    transferLegacyVelocity(object, data, thrown);
   } else if (!playerHeld && data.type === 'dynamic') {
    if (object.frozen) {
     data.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
     data.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
     data.rb.sleep();
    } else {
     if (data.wasFrozen) data.rb.wakeUp();
     // Los poderes usan tanto 0 como false para despertar un objeto.
     const legacySignal = !object.asleep && (object.fly || object.v.lengthSq() > 0.04);
     if (legacySignal) transferLegacyVelocity(object, data, !!object.fly);
    }
   }
   if (object.cop && data.type === 'dynamic') {
    // copAI decide "derribado" con o.v; con Rapier la velocidad vive en el cuerpo.
    if (object.cop.down) object.v.set(0, 0, 0);
    else if (!playerHeld) {
     const lv = data.rb.linvel(), rq = data.rb.rotation();
     const upY = 1 - 2 * (rq.x * rq.x + rq.z * rq.z);
     if (Math.hypot(lv.x, lv.y, lv.z) > 3 || upY < 0.55) object.v.set(0, 4, 0);
    }
   }
   if (data.type === 'dynamic' && freeze && !playerHeld) suspendBody(data, true);
   data.wasHeld = playerHeld;
   data.wasFrozen = !!object.frozen;
   object.asleep = 1;
   if (data.persistent && object.thrown) object.thrown = 0;
  }
 }

 function applyHeldSprings() {
  for (const object of managed) {
   if (!object.alive || !object._av || object._av.type !== 'dynamic') continue;
   if (object.pieza) PUENTE.guide(object,STEP);
   else if (object.held === 'p' || object.held === 'lev') springFor(object, object._av);
   else if (!stopOn && (PULSO.duel || PULSO.free)) {
    ONDA.affect(object, STEP);
    ENERGIA.affect(object);
   }
  }
 }

 function impactObject(object, other, force) {
  if (!object || !object.alive || !object._av) return;
  const now = performance.now();
  const position = object._av.rb.translation(object._av.pos);
  const velocity = object._av.rb.linvel(object._av.vel);
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  // La reacción normal del suelo incluye el peso del vehículo en reposo.
  // Para los efectos cuenta la variación de velocidad en el choque.
  const delta = object.v.distanceTo(velocity);
  const hit = delta > 1.1 && object._av.type === 'dynamic' && !object._av.suspended && now - (object._av.impactAt ?? -Infinity) > 150;
  const strength = Math.min(1,delta/11);
  if (hit) object._av.impactAt = now;
  const windshield = hit && delta>8 && object._av.vehicle && object.m.getObjectByName('Parabrisas agrietado');
  const cracked = windshield && !windshield.visible;
  if(cracked)windshield.visible=true;
  if (hit && force > 45 && now - lastImpactAt > 85) {
   lastImpactAt = now;
   RESONANCIA.hit(position, object.mass, strength, cracked || object.avPanel?.type === 'window');
  }
  // El primer contacto de una pelota elástica en reposo puede producir
  // un impulso de rebote. Exigir una caída apreciable antes de salpicar.
  const fallSpeed=object.mass<=1?1.6:.8;
  if (hit && !other && object.v.y < -fallSpeed && Math.abs(position.x)<8 && position.y<object.r+.2)
   splashes.hit(position,object.mass,strength);
  if (hit && object.mass > 70 && force > 180) shake = Math.max(shake, .45*strength/(1+object.p.distanceTo(cam.position)*.055));
  if (hit && object.avPanel && object.avPanel.type === 'window' && !object._av.glassBurst && force > 110) {
   object._av.glassBurst = true;
   spawnGlass(position, 10);
  }
  const cop = object.cop && !object.cop.down ? object : other && other.cop && !other.cop.down ? other : null;
  const source = cop === object ? other : object;
  if (cop && source && source._av && (force > 80 || speed > 3.5)) {
   setDynamic(cop);
   const sourceVelocity = source._av.rb.linvel(source._av.vel);
   const length = Math.max(0.001, Math.hypot(sourceVelocity.x, sourceVelocity.y, sourceVelocity.z));
   cop._av.rb.setLinvel({
    x: sourceVelocity.x / length * 5.2,
    y: 3.1,
    z: sourceVelocity.z / length * 5.2
   }, true);
  }
 }

 function drainImpacts() {
  if (!eventQueue) return;
  eventQueue.drainContactForceEvents(function (event) {
   try {
    const first = colliderOwners.get(event.collider1()) || null;
    const second = colliderOwners.get(event.collider2()) || null;
    if (!first && !second) return;
    const force = event.totalForceMagnitude();
    if (first) impactObject(first, second, force);
    if (second && second !== first) impactObject(second, first, force);
   } catch (error) {
    console.warn('Avenida: impacto omitido', error);
   }
  });
 }

 function groundShadow(object, shadow) {
  const p = object.p, q = object.m.quaternion;
  const height = Math.max(0, p.y - object.hh);
  shadow.visible = height < 7 && object.m.visible;
  if (!shadow.visible) return;
  const yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
  shadow.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
  shadow.position.set(p.x, 0.023, p.z);
  shadow.scale.setScalar(1 + height * 0.14);
  shadow.material.opacity = 0.94 / (1 + height * height * 0.77);
 }

 function syncBodies() {
  for (const object of managed) {
   const data = object._av;
   if (!object.alive || !data || !data.rb.isValid()) continue;
   const position = data.rb.translation(data.pos);
   const rotation = data.rb.rotation(data.rot);
   const velocity = data.suspended ? data.suspended.linear : data.rb.linvel(data.vel);
   const angular = data.suspended ? data.suspended.angular : data.rb.angvel(data.ang);
   object.p.set(position.x, position.y, position.z);
   object.m.position.copy(object.p);
   object.m.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
   if (data.shadow) groundShadow(object, data.shadow);
   object.v.set(velocity.x, velocity.y, velocity.z);
   object.spin.set(angular.x, angular.y, angular.z);
   // La física clásica omite estos cuerpos. Rapier debe devolverlos al selector.
   if (object.fly && !object.held && !data.suspended && (data.type === 'fixed' || data.rb.isSleeping() || object.v.lengthSq() < 0.25)) {
    object.fly = 0;
   }
   object.asleep = 1;
  }
 }

 function stepPhysics(sdt, dt) {
  if (!world) return;
  const freeze = stopOn && mission.stage !== 5;
  prepareBodies(dt, freeze);
  accumulator = Math.min(STEP * MAX_STEPS, accumulator + Math.max(0, freeze ? dt : sdt));
  let steps = 0;
  while (accumulator >= STEP && steps < MAX_STEPS) {
   if (!freeze) updateDrivers(STEP);
   applyHeldSprings();
   world.step(eventQueue);
   drainImpacts();
   accumulator -= STEP;
   steps++;
  }
  syncBodies();
  batches.sync();
 }

 function officersNeutralized(list) {
  if (!list.length) return false;
  return list.every(function (officer) {
   return !officer.alive || (officer.cop && (officer.cop.down || officer.cop.unarmed));
  });
 }

 function updateMission(sdt, dt) {
  if (stopOn && mission.stage !== 5) sdt = 0;
  mission.stageT += sdt;
  ENERGIA.step(sdt,splashes);
  updateFacade(sdt);
  if (PULSO.active) PULSO.update(sdt,dt);
  stepPhysics(sdt, dt);
  updateRain(sdt);
  updateGlass(sdt);
  splashes.update(sdt);
  if (PULSO.active) {
   PULSO.afterPhysics(sdt);
   return;
  }

  mission.panelsFallen = 0;
  for (const panel of panels) {
   if (!panel.avPanel.loose) continue;
   if (!panel.alive || panel.p.y < 2.8 || (Math.abs(panel.p.x) < 8.1 && panel.p.y < 5.2)) mission.panelsFallen++;
  }

  if (mission.stage === 1) {
   if (mission.grabs >= 3 && mission.throws >= 1) setStage(2);
  } else if (mission.stage === 2) {
   const leadOfficers = officers.slice(0, 2);
   const car = mission.leadCar;
   if (car && !car.alive) {
    mission.carThrown = true;
    deployLeadOfficers();
   }
   const rotation = car && car._av ? car._av.rb.rotation(car._av.rot) : null;
   const flipped = rotation && (Math.abs(rotation.x) > 0.32 || Math.abs(rotation.z) > 0.32);
   if (flipped) mission.carThrown = true;
   if (mission.leadOfficersOut && mission.carThrown && officersNeutralized(leadOfficers)) setStage(3);
  } else if (mission.stage === 3) {
   // Una patrulla agarrada ya no conduce. Cuenta también las detenidas sin choque.
   mission.patrolsStopped = patrols.filter(car => car.avDrive.role === 'blocker' && (car.avDrive.stopped || !car.alive)).length;
   const usable = trees.filter(function (t) { return t.alive && Math.abs(t.p.x) < 14 && t.p.z < 8 && t.p.z > -108 && t.p.y > -1; });
   if (!usable.length) {
    mission.treeLostT = (mission.treeLostT || 0) + dt;
    if (mission.treeLostT > 1.2) {
     mission.treeLostT = 0;
     const i = Math.floor(Math.random() * TREE_POS.length);
     const fresh = spawnTree(i);
     if (fresh) { ring(fresh.p, '#9fd28a', 3, 0.6); say('Otro árbol · déjalo cruzado en la calle'); }
    }
   } else mission.treeLostT = 0;
   if (mission.treeBlocked && mission.patrolsStopped >= 2 && mission.stageT > 2.2) setStage(4);
  } else if (mission.stage === 4) {
   if (mission.facadeStarted && mission.panelsFallen >= 16) setStage(5);
  } else if (mission.stage === 5) {
   mission.finalT += dt;
   slowFor(0.06, 0.4);
   if (mission.finalT > 2.8 && !mission.finished) {
    mission.finished = true;
    finish(1);
   }
  }
  if (active) updateObjective();
 }

 async function startMission() {
  const token = ++startToken;
  if (rapierReady) readyError = '';
  cleanupPhysics();
  resetWorld();
  resetMissionState();
  resetCamTiming();
  BIG = 1;
  setArena(true);
  roofG.visible = false;
  bankG.visible = false;
  streetG.visible = true;
  buildStreetStatic();
  if(!district)district=crearDistrito();
  district();
  applyOvercast();
  if(PULSO.selected==='ciudad'){
   streetG.visible=false;
   MANZANAS.build(streetG.userData.road);
  }
  $('rnd').textContent = 'LA AVENIDA';
  $('rname').textContent = '';
  $('br').style.visibility = 'hidden';
  document.body.classList.add('avenida');
  $('side').hidden = false;
  $('score').hidden = true;
  $('tut').hidden = true;
  state = 'loading';
  loading = true;
  big('Cargando física…', 8);
  await ready;
  if (token !== startToken || MODE !== ID) return;
  if (!rapierReady) {
   cleanupPhysics();
   state = 'end';
   $('end').hidden = false;
   $('endT').textContent = 'No cargó la física';
   $('endP').textContent = 'Rapier no pudo iniciar. Recarga la página e inténtalo de nuevo.';
   return;
  }
  try {
   createWorld();
   active = true;
   loading = false;
   state = 'play';
   objective.hidden = false;
   if (PULSO.selected === 'mision') setStage(1);
   else {
    PULSO.start();
    if (PULSO.free) for (const panel of panels) panel.locked = false;
   }
  } catch (error) {
   console.error('Avenida: no se pudo construir la misión', error);
   readyError = error && error.message ? error.message : String(error);
   cleanupPhysics();
   state = 'end';
   $('end').hidden = false;
   $('endT').textContent = 'No inició la avenida';
   $('endP').textContent = 'La escena física no pudo construirse. Recarga la página.';
  }
 }

 function publicState() {
  let dynamicBodies = 0;
  if (world) {
   world.bodies.forEach(function (body) {
    if (body.bodyType() === RAPIER.RigidBodyType.Dynamic) dynamicBodies++;
   });
  }
  return {
   ready: rapierReady,
   loading,
   active,
   error: readyError,
   stage: mission.stage,
   stageName: STAGES[mission.stage] || '',
   game: PULSO.selected,
   rapierBodyCount: world ? world.bodies.len() : 0,
   dynamicBodyCount: dynamicBodies,
   rapierColliderCount: world ? world.colliders.len() : 0,
   grabs: mission.grabs,
   throws: mission.throws,
   officersDown: officers.filter(function (officer) { return !officer.alive || (officer.cop && officer.cop.down); }).length,
   officersTotal: officers.length,
   treeUprooted: trees.map(function (tree) { return !!(tree.avTree && tree.avTree.uprooted); }),
   treeBlocked: mission.treeBlocked,
   patrolsStopped: mission.patrolsStopped,
   panelsLoose: mission.panelsLoose,
   panelsFallen: mission.panelsFallen,
   finished: mission.finished
  };
 }

 window.AVENIDA = { ready, state: publicState, canCrush, crush, _stage: setStage, get finale() { return active && mission.stage === 5; } };

 EXT.events.push(function (name) {
  if (MODE !== ID || !active || state !== 'play') return;
  if (name === 'grab' && held && !grabbed.has(held)) {
   grabbed.add(held);
   mission.grabs = grabbed.size;
  }
  if (name === 'throw') {
   mission.throws++;
   if (mission.leadCar && mission.leadCar.thrown) mission.carThrown = true;
  }
 });

 EXT.copDown.push(function (object) {
  if (MODE !== ID || !object || !object._av) return;
  setDynamic(object);
 });

 EXT.start.push(function (mode) {
  if (mode !== ID && (active || loading || world)) stopMission(false);
 });

 EXT.finish.push(function (win, mode) {
  if (mode === ID) {
   if (PULSO.duel || PULSO.storm || PULSO.bridge) PULSO.end(win);
   cleanupPhysics();
  }
 });

 const menuButton = $('bMenu');
 if (menuButton) menuButton.addEventListener('click', function () {
  if (MODE === ID) stopMission(true);
 });
 const endMenuButton = $('toMenu');
 if (endMenuButton) endMenuButton.addEventListener('click', function () {
  if (MODE === ID) stopMission(true);
 });

 EXT.modes[ID] = {
  fight: true,
  start: startMission,
  update: function (sdt, dt) {
   if (!active || !world || MODE !== ID || state !== 'play') return;
   try { updateMission(sdt, dt); } catch (error) { console.error('Avenida: fotograma omitido', error); }
  },
  finish: function (win) {
   if (['duelo','reto','tormenta','ciudad','puente'].includes(PULSO.selected)) return PULSO.result;
   return win
    ? ['La avenida quedó en silencio', 'La lluvia se detuvo sobre una calle que ya responde a tu voluntad.']
    : ['La avenida te venció', 'Vuelve a intentarlo: detén el tiempo y usa el peso de la calle a tu favor.'];
  }
 };

 if (!document.getElementById('m_' + ID)) {
  const help = IS_TOUCH
   ? 'Arrastra un objeto y toca Lanzar con otro dedo.'
   : 'Mantén el clic para mover un objeto. Lánzalo con un gesto rápido o con la tecla 2.';
  EXT.addMode(ID, 'Jugar La avenida', help, true);
 }
})();
