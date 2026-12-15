/* Modo externo: entrenamiento de desvio contra un dron. */
(() => {
 'use strict';

 if (window.__DRON_EXT__) return;
 window.__DRON_EXT__ = 1;

 const ID = 'dron';
 const DURATION = 60;
 const BLADE_COLOR = '#66efff';
 const BOLT_COLOR = '#ff536f';
 const T0 = new THREE.Vector3();
 const T1 = new THREE.Vector3();
 const T2 = new THREE.Vector3();

 // Geometrias compartidas: el dron se crea una sola vez y solo se oculta entre modos.
 const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
 const BODY_GEO = new THREE.SphereGeometry(.5, 24, 14);
 const HUB_GEO = new THREE.CylinderGeometry(.11, .13, .09, 16);
 const LEG_GEO = new THREE.CylinderGeometry(.025, .032, .38, 10);
 const SENSOR_GEO = new THREE.SphereGeometry(.095, 18, 10);
 const MUZZLE_GEO = new THREE.CylinderGeometry(.055, .08, .26, 14);
 const ROTOR_RING_GEO = new THREE.TorusGeometry(.34, .014, 8, 28);
 const BLADE_OUTER_GEO = new THREE.BoxGeometry(.078, .03, .88);
 const BLADE_CORE_GEO = new THREE.BoxGeometry(.026, .014, .86);

 const MAT_DARK = new THREE.MeshStandardMaterial({
  color: col('#141a21'), roughness: .64, metalness: .48
 });
 const MAT_SHELL = new THREE.MeshStandardMaterial({
  color: col('#252d36'), roughness: .46, metalness: .68
 });
 const MAT_EDGE = new THREE.MeshStandardMaterial({
  color: col('#080b0f'), roughness: .72, metalness: .32
 });
 const MAT_ROTOR = new THREE.MeshStandardMaterial({
  color: col('#090b0e'), roughness: .38, metalness: .58
 });
 const MAT_RING = new THREE.MeshStandardMaterial({
  color: col('#303944'), roughness: .42, metalness: .72
 });
 const sensorMat = new THREE.MeshStandardMaterial({
  color: col('#ff304f'), emissive: col('#ff183a'), emissiveIntensity: .9,
  roughness: .22, metalness: .2
 });

 let run = null;
 let nightActive = false;
 let savedBackground = null;

 function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

 function addMesh(parent, geo, material, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
 }

 function buildDrone() {
  const g = new THREE.Group();
  g.visible = false;

  addMesh(g, BODY_GEO, MAT_SHELL, 0, 0, 0, 1.15, .52, .88);
  addMesh(g, BOX_GEO, MAT_DARK, 0, -.16, .02, .72, .18, .62);
  addMesh(g, BOX_GEO, MAT_EDGE, 0, .13, -.03, .5, .045, .43);

  const rotors = [];
  const points = [[-.64, -.43], [.64, -.43], [-.64, .43], [.64, .43]];
  for (let i = 0; i < points.length; i++) {
   const x = points[i][0], z = points[i][1];
   const arm = addMesh(g, BOX_GEO, MAT_DARK, x * .5, .02, z * .5, .105, .065, .48);
   arm.rotation.y = Math.atan2(x, z);

   const rotor = new THREE.Group();
   rotor.position.set(x, .13, z);
   const hub = new THREE.Mesh(HUB_GEO, MAT_SHELL);
   hub.castShadow = true;
   addMesh(rotor, BOX_GEO, MAT_ROTOR, 0, .055, 0, .75, .018, .07);
   const bladeB = addMesh(rotor, BOX_GEO, MAT_ROTOR, 0, .05, 0, .07, .016, .75);
   bladeB.rotation.y = .12;
   const guard = new THREE.Mesh(ROTOR_RING_GEO, MAT_RING);
   guard.rotation.x = Math.PI / 2;
   guard.position.y = .025;
   guard.castShadow = true;
   rotor.add(hub, guard);
   g.add(rotor);
   rotors.push(rotor);
  }

  for (const x of [-.42, .42]) {
   const leg = new THREE.Mesh(LEG_GEO, MAT_EDGE);
   leg.position.set(x, -.36, -.03);
   leg.rotation.z = x < 0 ? -.18 : .18;
   leg.castShadow = true;
   g.add(leg);
   addMesh(g, BOX_GEO, MAT_EDGE, x, -.55, .02, .22, .025, .055);
  }

  const sensor = new THREE.Mesh(SENSOR_GEO, sensorMat);
  sensor.position.set(0, .015, .47);
  sensor.renderOrder = 4;
  g.add(sensor);
  const sensorGlow = glowSprite(BOLT_COLOR, .72, .42);
  sensorGlow.position.set(0, .015, .54);
  g.add(sensorGlow);
  const sensorLight = new THREE.PointLight(col(BOLT_COLOR), .55, 4.5, 2);
  sensorLight.position.set(0, .02, .58);
  g.add(sensorLight);

  const muzzle = new THREE.Mesh(MUZZLE_GEO, MAT_EDGE);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, -.20, .47);
  muzzle.castShadow = true;
  g.add(muzzle);

  const navL = new THREE.Mesh(SENSOR_GEO, new THREE.MeshBasicMaterial({ color: col('#58a8ff') }));
  const navR = new THREE.Mesh(SENSOR_GEO, new THREE.MeshBasicMaterial({ color: col('#7dffb1') }));
  navL.scale.setScalar(.33);
  navR.scale.setScalar(.33);
  navL.position.set(-.53, .06, -.34);
  navR.position.set(.53, .06, -.34);
  g.add(navL, navR);

  S.add(g);
  return { g, rotors, sensor, sensorGlow, sensorLight, muzzle };
 }

 const drone = buildDrone();

 function addEnergyBlade(group, colorHex) {
  const auraMat = new THREE.MeshBasicMaterial({
   color: col(colorHex), transparent: true, opacity: .28,
   blending: THREE.AdditiveBlending, depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
   color: col('#ffffff'), transparent: true, opacity: .92,
   blending: THREE.AdditiveBlending, depthWrite: false
  });
  const aura = new THREE.Mesh(BLADE_OUTER_GEO, auraMat);
  const core = new THREE.Mesh(BLADE_CORE_GEO, coreMat);
  aura.position.z = core.position.z = .31;
  aura.renderOrder = core.renderOrder = 4;
  const light = new THREE.PointLight(col(colorHex), 1.45, 4.2, 2);
  light.position.z = .43;
  group.add(aura, core, light);
  for (const z of [.08, .39, .70]) {
   const gl = glowSprite(colorHex, .24, .38);
   gl.position.z = z;
   group.add(gl);
  }
  return { aura, core, light, base: 1.45 };
 }

 function setBladeEnergy(control, charge) {
  if (!control) return;
  const k = clamp(charge || 0, 0, 1);
  control.aura.material.opacity = .24 + k * .3;
  control.core.material.opacity = .88 + k * .12;
  control.light.intensity = control.base + k * 1.6;
  control.aura.scale.set(1 + k * .16, 1 + k * .16, 1 + k * .035);
 }

 function makePlayerSword() {
  const o = addObj('espada', 0, 1.22, -2.35);
  o.m.scale.setScalar(1.2);
  o.dronSword = 1;
  o.energyBlade = addEnergyBlade(o.m, BLADE_COLOR);
  o.r = .66;
  return o;
 }

 function applyNight() {
  if (!nightActive) {
   savedBackground = S.background;
   nightActive = true;
  }
  // El mood interior oculta el cielo crepuscular; se reemplaza por luz nocturna de azotea.
  CIN.applyArenaMood('bank');
  document.body.classList.remove('mode-bank', 'mode-duel', 'mode-streets');
  document.body.classList.add('mode-rooftop');
  S.background = col('#020611');
  if (S.fog) {
   S.fog.color.copy(col('#07101d'));
   S.fog.near = 25;
   S.fog.far = 118;
  }
  R.toneMappingExposure = .74;
  hemi.color.copy(col('#31527f'));
  hemi.groundColor.copy(col('#070a10'));
  hemi.intensity = .42;
  amb.intensity = .085;
  sun.color.copy(col('#8aa7d5'));
  sun.intensity = .52;
  sun.position.set(-10, 22, -18);
  sun.target.position.set(0, 0, -8);
  fill.color.copy(col('#4b83c7'));
  fill.intensity = .78;
 }

 function restoreBackground() {
  if (!nightActive) return;
  S.background = savedBackground;
  savedBackground = null;
  nightActive = false;
 }

 function buildProps() {
  const props = [
   ['caja', -4.3, -5.2], ['cajon', 4.4, -5.8],
   ['barril', -5.2, -8.4], ['bloque', 5.1, -8.8]
  ];
  for (let i = 0; i < props.length; i++) {
   const p = props[i];
   addObj(p[0], p[1], undefined, p[2], { asleep: true });
  }
 }

 function equipSword(dt) {
  if (!run || !run.sword || !run.sword.alive) return;
  const sword = run.sword;
  if (held && held !== sword && held.held === 'p') {
   held.held = null;
   held.fly = 0;
  }
  held = sword;
  vHold = 1;
  vHoldT = 10;
  sword.held = 'p';
  sword.own = 'p';
  sword.fly = 0;
  sword.blade = 0;
  sword.thrown = 0;
  sword.v.set(0, 0, 0);
  holdD = holdD0 = 2.45;
  holdMax = 5;
  swordCd = 999;

  const x = H.ok ? H.x : innerWidth * .5;
  const y = H.ok ? H.y : innerHeight * .56;
  T0.copy(camRayPoint(x, y, 2.45));
  sword.p.lerp(T0, Math.min(1, dt * 28));
  sword.m.position.copy(sword.p);
  {
   const lean = clamp(H.vx / 1500, -1, 1), dip = clamp(H.vy / 1500, -1, 1);
   T1.copy(sword.p);
   T1.x += .45 * lean + (sword.p.x - cam.position.x) * .25;
   T1.y += 1 - Math.abs(dip) * .35;
   T1.z -= .55 + Math.max(0, dip) * .6;
   sword.m.lookAt(T1);
  }
  setBladeEnergy(sword.energyBlade, .18 + Math.min(1, Math.hypot(H.vx, H.vy) / 1500) * .35);

  sword.m.updateMatrixWorld(true);
  T2.set(0, 0, .79);
  sword.m.localToWorld(T2);
  for (let i = 0; i < run.bolts.length; i++) {
   const s = run.bolts[i];
   if (s) {
    s.dronSwordNear = !!(s.owner === 'r' && !s.frozen &&
     (s.p.distanceTo(sword.p) < 1.5 || s.p.distanceTo(T2) < 1.3));
   }
  }

  // Conserva el comportamiento comun de espada: brillo, alcance y evento de desvio.
  equipLogic(0);

  for (let i = 0; i < run.bolts.length; i++) {
   const s = run.bolts[i];
   if (!s || s.dronDeflected || s.owner !== 'p') continue;
   const stillNear = s.p.distanceTo(sword.p) < 1.62 || s.p.distanceTo(T2) < 1.42;
   if (s.dronSwordNear || stillNear) registerDeflection(s);
  }
 }

 function registerDeflection(s) {
  if (!run || !s || s.dronDeflected) return;
  s.dronDeflected = 1;
  run.deflected++;
  run.points += 25;
  T0.copy(drone.g.position).sub(s.p);
  if (T0.lengthSq() < .0001) T0.set(0, 0, -1);
  const speed = Math.max(18, s.v.length());
  s.v.copy(T0.normalize().multiplyScalar(speed));
  s.dmg = Math.max(6, s.dmg || 0);
  if (s.m) {
   s.m.traverse(q => {
    if (q.material && q.material.color) q.material.color.copy(col(BLADE_COLOR));
   });
  }
 }

 function pointSegmentNear(p, v, dt, target, radius) {
  const bx = p.x + v.x * dt, by = p.y + v.y * dt, bz = p.z + v.z * dt;
  const abx = bx - p.x, aby = by - p.y, abz = bz - p.z;
  const apx = target.x - p.x, apy = target.y - p.y, apz = target.z - p.z;
  const den = abx * abx + aby * aby + abz * abz;
  const k = den > .00001 ? clamp((apx * abx + apy * aby + apz * abz) / den, 0, 1) : 0;
  const dx = p.x + abx * k - target.x;
  const dy = p.y + aby * k - target.y;
  const dz = p.z + abz * k - target.z;
  return dx * dx + dy * dy + dz * dz <= radius * radius;
 }

 function removeShot(s) {
  const i = shots.indexOf(s);
  if (i >= 0) {
   if (s.m) S.remove(s.m);
   shots.splice(i, 1);
  }
 }

 function droneHit(s) {
  if (!run || !s || s.dronResolved) return;
  s.dronResolved = 1;
  run.hits++;
  const bonus = 120 + Math.round(run.difficulty * 30);
  run.points += bonus;
  run.wobble = Math.min(1, run.wobble + .76);
  T0.copy(drone.g.position);
  burst(T0, BLADE_COLOR, 18, 7);
  ring(T0, '#ffffff', 2.2, .32);
  tone(1450, .08, 'triangle', .045, 0, 620);
  tone(240, .18, 'square', .025, .03, 110);
  say('Impacto +' + bonus);
  removeShot(s);
 }

 function missedBolt(s) {
  if (!run || !s || s.dronResolved) return;
  s.dronResolved = 1;
  run.misses++;
  run.points = Math.max(0, run.points - 10);
  T0.copy(cam.position);
  hitPlayer(s.dmg || 3, T0);
  removeShot(s);
 }

 function updateBolts(sdt) {
  if (!run) return;
  const step = Math.max(.012, sdt || 0);
  for (let i = run.bolts.length - 1; i >= 0; i--) {
   const s = run.bolts[i];
   if (!s || shots.indexOf(s) < 0) {
    if (s && !s.dronResolved && s.owner === 'r') {
     s.dronResolved = 1;
     run.misses++;
     run.points = Math.max(0, run.points - 10);
    }
    run.bolts.splice(i, 1);
    continue;
   }
   if (s.dronResolved) {
    run.bolts.splice(i, 1);
    continue;
   }
   if (s.dronDeflected && s.owner === 'p' && !s.frozen &&
       pointSegmentNear(s.p, s.v, step, drone.g.position, .68)) {
    droneHit(s);
    run.bolts.splice(i, 1);
    continue;
   }
   if (s.owner === 'r' && !s.frozen &&
       pointSegmentNear(s.p, s.v, step, cam.position, s.r + .52)) {
    missedBolt(s);
    run.bolts.splice(i, 1);
   }
  }
 }

 function updateDrone(sdt) {
  if (!run) return;
  const d = run.difficulty;
  const amp = .55 + d * 2.55;
  T0.set(
   Math.sin(run.elapsed * (.52 + d * .20)) * amp + Math.sin(run.elapsed * .19) * .28,
   2.22 + Math.sin(run.elapsed * 1.27) * .17,
   -5.45 + Math.sin(run.elapsed * .34 + .8) * (.62 + d * .22)
  );
  drone.g.position.lerp(T0, Math.min(1, sdt * 2.8));
  run.wobble = Math.max(0, run.wobble - sdt * 2.4);
  const yaw = Math.atan2(cam.position.x - drone.g.position.x, cam.position.z - drone.g.position.z);
  drone.g.rotation.set(
   Math.sin(run.elapsed * 33) * .11 * run.wobble,
   yaw,
   Math.sin(run.elapsed * 41 + .7) * .17 * run.wobble
  );
  const rotorSpeed = 43 + d * 24;
  for (let i = 0; i < drone.rotors.length; i++) {
   drone.rotors[i].rotation.y += sdt * rotorSpeed * (i % 2 ? -1 : 1);
  }

  const charge = run.attackPhase === 'telegraph'
   ? clamp(1 - run.attackT / .5, 0, 1)
   : 0;
  sensorMat.emissiveIntensity = .8 + charge * 5.2;
  drone.sensorLight.intensity = .45 + charge * 4.2;
  if (drone.sensorGlow.material) drone.sensorGlow.material.opacity = .28 + charge * .68;
 }

 function beginBurst() {
  if (!run) return;
  const d = run.difficulty;
  let count = 1;
  if (d >= .34 && d < .7) count = Math.random() < .58 ? 2 : 1;
  else if (d >= .7) count = Math.random() < .48 ? 3 : 2;
  run.burstTotal = count;
  run.burstLeft = count;
  run.burstIndex = 0;
  run.attackPhase = 'telegraph';
  run.attackT = .5;
 }

 function fireDroneBolt() {
  if (!run) return;
  const d = run.difficulty;
  const spread = (run.burstIndex - (run.burstTotal - 1) * .5) * (.13 + d * .08);
  T0.set(spread, -.20, .56);
  drone.g.updateMatrixWorld(true);
  drone.g.localToWorld(T0);
  T1.copy(cam.position);
  T1.x += (Math.random() - .5) * (.12 + d * .18);
  T1.y += (Math.random() - .5) * (.08 + d * .08) - .03;
  const s = shoot(T0, T1, 'r', 4, BOLT_COLOR, .09 + d * .012, 6.1 + d * 3.1);
  s.src = 'dron';
  s.dronShot = 1;
  s.dronDeflected = 0;
  s.dronResolved = 0;
  run.bolts.push(s);
  run.shotsFired++;
  run.burstIndex++;
  burst(T0, '#ff9aac', 7, 2.5);
  tone(310 + d * 80, .22, 'sawtooth', .032, 0, 125);
 }

 function updateAttack(sdt) {
  if (!run) return;
  run.attackT -= sdt;
  if (run.attackPhase === 'wait') {
   if (run.attackT <= 0) beginBurst();
   return;
  }
  if (run.attackPhase === 'telegraph') {
   if (run.attackT > 0) return;
   fireDroneBolt();
   run.burstLeft--;
   if (run.burstLeft > 0) {
    run.attackPhase = 'gap';
    run.attackT = .15 - run.difficulty * .06;
   } else {
    run.attackPhase = 'wait';
    run.attackT = Math.max(.62, 1.6 - run.difficulty * .78) + Math.random() * .32;
   }
   return;
  }
  if (run.attackPhase === 'gap' && run.attackT <= 0) {
   run.attackPhase = 'telegraph';
   run.attackT = .5;
  }
 }

 function startTraining() {
  resetWorld();
  BIG = 0;
  setArena(false);
  roofG.visible = true;
  bankG.visible = false;
  streetG.visible = false;
  launcher.visible = false;
  applyNight();
  buildProps();

  drone.g.visible = true;
  drone.g.position.set(0, 2.22, -5.4);
  drone.g.rotation.set(0, 0, 0);
  sensorMat.emissiveIntensity = .8;
  drone.sensorLight.intensity = .45;

  run = {
   active: true,
   elapsed: 0,
   remaining: DURATION,
   difficulty: 0,
   attackPhase: 'wait',
   attackT: 1.25,
   burstTotal: 1,
   burstLeft: 0,
   burstIndex: 0,
   bolts: [],
   shotsFired: 0,
   deflected: 0,
   hits: 0,
   misses: 0,
   points: 0,
   wobble: 0,
   lastSecond: DURATION,
   errorShown: false,
   drawError: false,
   sword: makePlayerSword()
  };
  held = run.sword;
  held.held = 'p';
  held.own = 'p';
  held.fly = 0;
  holdD = holdD0 = 2.45;
  holdMax = 5;
  vHold = 1;
  vHoldT = 10;
  swordCd = 999;
  P.hp = 100;
  P.st = 100;
  $('rname').textContent = 'DRON DE PRÁCTICA';
  $('rnd').textContent = 'ENTRENAMIENTO · 60 S';
  state = 'play';
  big('DESVÍA LOS PULSOS', 1.1);
  say('Cruza la espada con cada disparo');
 }

 function updateTraining(sdt, dt) {
  if (!run || !run.active || MODE !== ID || state !== 'play') return;
  run.elapsed = Math.min(DURATION, run.elapsed + Math.max(0, sdt));
  run.remaining = Math.max(0, DURATION - run.elapsed);
  run.difficulty = clamp(run.elapsed / DURATION, 0, 1);
  const second = Math.ceil(run.remaining);
  if (second !== run.lastSecond) {
   run.lastSecond = second;
   $('rnd').textContent = 'ENTRENAMIENTO · ' + second + ' S';
  }
  updateDrone(sdt);
  equipSword(dt);
  updateBolts(sdt);
  if (run.remaining <= 0) {
   run.active = false;
   finish(1);
   return;
  }
  updateAttack(sdt);
 }

 function rankFor(r) {
  if (r.points >= 3600 && r.hits >= 24) return 'Órbita';
  if (r.points >= 2200 && r.hits >= 15) return 'Centinela';
  if (r.points >= 1000 && r.hits >= 7) return 'Vector';
  return 'Cadete';
 }

 function finishTraining() {
  const r = run || { points: 0, hits: 0, deflected: 0, misses: 0 };
  const rank = rankFor(r);
  return [
   'Rango: ' + rank,
   r.points + ' puntos · ' + r.hits + ' impactos al dron · ' +
    r.deflected + ' desvíos · ' + r.misses + ' fallos.'
  ];
 }

 function drawTraining(ctx, w, h) {
  if (!run || !run.active || MODE !== ID || state !== 'play') return;
  ctx.save();

  const compact = w < 650;
  const panelW = Math.min(w - 24, compact ? 380 : 460);
  const panelX = (w - panelW) * .5;
  const panelY = 70;
  const panelH = compact ? 68 : 72;
  ctx.fillStyle = 'rgba(3,8,17,.84)';
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = 'rgba(102,239,255,.48)';
  ctx.lineWidth = 2;
  ctx.strokeRect(panelX, panelY, panelW, panelH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 ' + (compact ? 18 : 21) + 'px system-ui';
  ctx.fillText('TIEMPO  ' + Math.ceil(run.remaining) + ' s   ·   ' + run.points + ' PTS', w * .5, panelY + 27);
  ctx.fillStyle = '#bfeeff';
  ctx.font = '700 ' + (compact ? 12 : 14) + 'px system-ui';
  ctx.fillText('Desvíos ' + run.deflected + '   ·   Impactos ' + run.hits + '   ·   Fallos ' + run.misses, w * .5, panelY + 52);

  if (run.attackPhase === 'telegraph') {
   const q = toScreen(drone.g.position);
   if (q[2] > -1 && q[2] < 1) {
    const k = clamp(1 - run.attackT / .5, 0, 1);
    ctx.strokeStyle = 'rgba(255,83,111,' + (.48 + k * .48) + ')';
    ctx.lineWidth = 3 + k * 4;
    ctx.beginPath();
    ctx.arc(q[0], q[1], 30 + k * 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    ctx.stroke();
    ctx.fillStyle = '#ffd8df';
    ctx.font = '800 12px system-ui';
    ctx.fillText('CARGANDO', q[0], q[1] - 43);
   }
  }

  const hintW = Math.min(w - 24, 720);
  const hintX = (w - hintW) * .5;
  const hintY = h - (compact ? 86 : 94);
  ctx.fillStyle = 'rgba(3,8,17,.82)';
  ctx.fillRect(hintX, hintY, hintW, compact ? 74 : 78);
  ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.strokeRect(hintX, hintY, hintW, compact ? 74 : 78);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eafcff';
  ctx.font = '700 ' + (compact ? 11 : 13) + 'px system-ui';
  ctx.fillText('✊ Mano cerrada o mouse: cruza la espada con el pulso rojo', w * .5, hintY + 25);
  ctx.fillStyle = '#b8c9d8';
  ctx.font = (compact ? 9 : 11) + 'px system-ui';
  ctx.fillText('🖐 «alto» / Espacio · ✌ «congela» / C · ✊ otra mano «imán» / M', w * .5, hintY + 52);
  ctx.restore();
 }

 function cleanup(nextMode) {
  if (nextMode === ID) return;
  if (run) run.active = false;
  drone.g.visible = false;
  vHold = 0;
  swordCd = 0;
  restoreBackground();
 }

 EXT.start.push(mode => {
  try { cleanup(mode); }
  catch (e) { console.error('dron cleanup', e); }
 });

 EXT.finish.push((win, mode) => {
  try {
   if (mode === ID && run) {
    run.active = false;
    vHold = 0;
    swordCd = 0;
   }
  } catch (e) { console.error('dron finish', e); }
 });

 EXT.modes[ID] = {
  fight: false,
  start() {
   try { startTraining(); }
   catch (e) {
    console.error('dron start', e);
    drone.g.visible = false;
    vHold = 0;
    swordCd = 0;
    restoreBackground();
    try { CIN.applyArenaMood(ID); } catch (_) {}
    state = 'menu';
    $('menu').hidden = false;
    say('No se pudo iniciar el entrenamiento');
   }
  },
  update(sdt, dt) {
   try { updateTraining(sdt, dt); }
   catch (e) {
    if (run && !run.errorShown) {
     run.errorShown = true;
     console.error('dron update', e);
     say('El entrenamiento se recuperó de un error');
    }
   }
  },
  finish() { return finishTraining(); }
 };

 EXT.draw.push((ctx, w, h) => {
  try { drawTraining(ctx, w, h); }
  catch (e) {
   try { ctx.restore(); } catch (_) {}
   if (run && !run.drawError) {
    run.drawError = true;
    console.error('dron draw', e);
   }
  }
 });

 if (!document.getElementById('m_' + ID)) {
  EXT.addMode(ID, '🎯 Entrenamiento con dron', 'Desvía los disparos de un dron con tu espada', true);
 }
})();
