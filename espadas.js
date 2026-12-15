/* Modo externo: duelo direccional de espadas de energía. */
(() => {
 'use strict';

 if (window.__ESPADAS_EXT__) return;
 window.__ESPADAS_EXT__ = 1;

 const ID = 'espadas';
 const PLAYER_COLOR = '#66efff';
 const RIVAL_COLOR = '#ff4f91';
 const RIVAL_NAME = 'MAESTRA VEYRA';
 const ROUND_CFG = [
  { hp: 62, wind: .72, cadence: 1.45, feintRead: .08, boltChance: .16, damage: 12, hit: 22 },
  { hp: 78, wind: .58, cadence: 1.22, feintRead: .30, boltChance: .23, damage: 14, hit: 21 },
  { hp: 94, wind: .46, cadence: 1.02, feintRead: .55, boltChance: .30, damage: 16, hit: 20 }
 ];
 const DIR_OPPOSITE = { lr: 'rl', rl: 'lr', ud: 'du', du: 'ud' };
 const DIR_GLYPH = { lr: '→', rl: '←', ud: '↓', du: '↑' };
 const SIDE_NAME = { left: 'IZQUIERDA', right: 'DERECHA', top: 'ARRIBA', bottom: 'ABAJO' };
 const SIDES = ['left', 'right', 'top', 'bottom'];
 const T0 = new THREE.Vector3();
 const T1 = new THREE.Vector3();
 const T2 = new THREE.Vector3();
 const OUTER_GEO = new THREE.BoxGeometry(.078, .03, .88);
 const CORE_GEO = new THREE.BoxGeometry(.026, .014, .86);
 let duel = null;

 const POSE = {
  idle:   [.36, 1.12, .17, -1.04, -.20, .18],
  down:   [.42, .70, .08, -.25, -.20, 1.10],
  left:   [-.31, 1.23, .22, -1.48, 0, -.08],
  right:  [.31, 1.23, .22, -1.48, 0, .08],
  top:    [0, 1.62, .20, -.10, 1.52, 0],
  bottom: [0, .88, .22, -.10, 1.52, 0],
  slashLeft:   [.48, 1.13, .28, -.92, -.72, -.62],
  slashRight:  [-.48, 1.13, .28, -.92, .72, .62],
  slashTop:    [0, .80, .30, .52, 1.52, 0],
  slashBottom: [0, 1.68, .30, -.62, 1.52, 0]
 };

 function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
 function damp(a, b, rate, dt) { return a + (b - a) * (1 - Math.exp(-rate * dt)); }

 function addEnergyBlade(group, colorHex) {
  const auraMat = new THREE.MeshBasicMaterial({
   color: col(colorHex), transparent: true, opacity: .28,
   blending: THREE.AdditiveBlending, depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
   color: col('#ffffff'), transparent: true, opacity: .92,
   blending: THREE.AdditiveBlending, depthWrite: false
  });
  const aura = new THREE.Mesh(OUTER_GEO, auraMat);
  const core = new THREE.Mesh(CORE_GEO, coreMat);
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
  const o = addObj('espada', 0, 1.25, -2.25);
  o.m.scale.setScalar(1.2);
  o.duelSword = 1;
  o.energyBlade = addEnergyBlade(o.m, PLAYER_COLOR);
  o.r = .66;
  return o;
 }

 function makeRivalSword() {
  const g = swordGroup();
  g.scale.setScalar(1.15);
  const energy = addEnergyBlade(g, RIVAL_COLOR);
  rv.g.add(g);
  return { g, energy };
 }

 function buildProps() {
  const props = [
   ['caja', -2.7, -2.9], ['caja', 2.8, -3.0],
   ['barril', -3.7, -4.8], ['bloque', 3.8, -4.9],
   ['cajon', -4.5, -7.0], ['extintor', 4.5, -7.2]
  ];
  for (const p of props) addObj(p[0], p[1], undefined, p[2], { asleep: true });
 }

 function spawnRound(index) {
  if (rv && rv.g) S.remove(rv.g);
  const cfg = ROUND_CFG[index];
  round = index;
  riv = {
   n: RIVAL_NAME, c: RIVAL_COLOR, suit: '#202735', hp: cfg.hp, hpMax: cfg.hp,
   agg: 1, dodge: 0, sc: 1.08, p: new V(0, 0, -3.75), state: 'idle',
   t: 999, tx: 0, stun: 999, shield: 0, carry: null, yank: 0
  };
  rv = makeRival(riv);
  rv.g.scale.setScalar(riv.sc);
  const blade = makeRivalSword();
  duel.rivalSword = blade.g;
  duel.rivalEnergy = blade.energy;
  duel.cfg = cfg;
  duel.phase = 'intro';
  duel.phaseT = 1.05;
  duel.attackPhase = 'idle';
  duel.attackT = 1.25;
  duel.attackSide = 'left';
  duel.attackKind = 'slash';
  duel.windTotal = cfg.wind;
  duel.guardBreak = 0;
  duel.guardHold = 0;
  duel.guardDir = null;
  duel.feintT = 0;
  duel.feintDir = null;
  duel.swingCooldown = 0;
  duel.swingArmed = true;
  duel.lastSpeed = 0;
  duel.slashT = 0;
  duel.charge = 0;
  duel.lastX = H.x;
  duel.lastY = H.y;
  P.hp = index ? Math.min(100, P.hp + 30) : 100;
  P.st = 100;
  $('rname').textContent = RIVAL_NAME;
  $('rnd').textContent = 'RONDA ' + (index + 1) + ' DE 3';
  big('RONDA ' + (index + 1), .9);
  tone(520 + index * 90, .18, 'triangle', .035);
  tone(760 + index * 100, .25, 'triangle', .03, .12);
 }

 function startDuel() {
  resetWorld();
  BIG = 0;
  setArena(false);
  RZ = -3.75;
  roofG.visible = true;
  bankG.visible = false;
  streetG.visible = false;
  launcher.visible = false;
  CIN.applyArenaMood('duel');
  R.toneMappingExposure = .86;
  hemi.intensity = .58;
  amb.intensity = .10;
  sun.intensity = 1.55;
  fill.color.copy(col('#789dff'));
  fill.intensity = .68;
  buildProps();
  duel = {
   active: true, playerSword: makePlayerSword(), playerEnergy: null,
   rivalSword: null, rivalEnergy: null, phase: 'intro', phaseT: 1,
   attackPhase: 'idle', attackT: 1, attackSide: 'left', attackKind: 'slash',
   guardBreak: 0, guardHold: 0, guardDir: null, feintT: 0, feintDir: null,
   swingCooldown: 0, swingArmed: true, lastSpeed: 0,
   lastX: H.x, lastY: H.y, errorShown: false
  };
  duel.playerEnergy = duel.playerSword.energyBlade;
  held = duel.playerSword;
  held.held = 'p';
  held.own = 'p';
  held.fly = 0;
  holdD = holdD0 = 2.45;
  holdMax = 5;
  vHold = 1;
  vHoldT = 10;
  swordCd = 999;
  spawnRound(0);
  state = 'play';
  say('Amaga y cambia de dirección');
 }

 function maintainRival() {
  if (!riv || !rv) return;
  RZ = -3.75;
  riv.yank = 0;
  riv.shield = 0;
  riv.stun = 999;
  riv.state = 'idle';
  riv.t = 999;
  riv.p.x = Math.sin(time * .72 + round * 1.7) * .12;
  if (!duel || duel.phase !== 'roundEnd') riv.p.y = 0;
  riv.p.z = -3.75;
  rv.g.position.copy(riv.p);
  rv.g.lookAt(cam.position.x, 0, cam.position.z);
  if (rv.shield && rv.shield.material) rv.shield.material.opacity = 0;
  if (rv.orb) rv.orb.visible = false;
 }

 function syncPlayerSword(dt) {
  const sword = duel && duel.playerSword;
  if (!sword || !sword.alive) return;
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
  swordCd = 999;
  const x = H.ok ? H.x : innerWidth * .5;
  const y = H.ok ? H.y : innerHeight * .56;
  T0.copy(camRayPoint(x, y, 2.45));
  sword.p.lerp(T0, Math.min(1, dt * 28));
  sword.m.position.copy(sword.p);
  {
   // Hoja hacia arriba, inclinada con el movimiento de la mano (se ve completa desde la cámara).
   const lean = clamp(H.vx / 1500, -1, 1), dip = clamp(H.vy / 1500, -1, 1);
   T1.copy(sword.p);
   T1.x += .45 * lean + (sword.p.x - cam.position.x) * .25;
   T1.y += 1 - Math.abs(dip) * .35;
   T1.z -= .55 + Math.max(0, dip) * .6;
   sword.m.lookAt(T1);
  }
  setBladeEnergy(duel.playerEnergy, .18 + Math.min(1, Math.hypot(H.vx, H.vy) / 1500) * .35);
  // Reutiliza la lógica central de desvío después de asegurar que la espada siga equipada.
  equipLogic(0);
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

 function rivalPoint(out) {
  out.copy(riv.p);
  out.y += 1.18 * (riv.sc || 1);
  return out;
 }

 function playerSwordTip(out) {
  out.set(0, 0, .79);
  if (duel && duel.playerSword && duel.playerSword.m) {
   duel.playerSword.m.updateMatrixWorld(true);
   duel.playerSword.m.localToWorld(out);
  }
  return out;
 }

 function rivalSwordTip(out) {
  out.set(0, 0, .82);
  if (duel && duel.rivalSword) {
   duel.rivalSword.updateMatrixWorld(true);
   duel.rivalSword.localToWorld(out);
  }
  return out;
 }

 function beginRoundEnd() {
  if (!duel || duel.phase === 'roundEnd') return;
  state = 'play';
  duel.phase = 'roundEnd';
  duel.phaseT = 1.55;
  duel.attackPhase = 'idle';
  duel.guardBreak = 0;
  duel.charge = 0;
  if (riv) {
   riv.hp = 0;
   riv.stun = 999;
   riv.state = 'idle';
  }
  big(round === 2 ? '¡DUELO GANADO!' : '¡RONDA GANADA!', 1.25);
  tone(620, .18, 'triangle', .045);
  tone(920, .35, 'triangle', .04, .14);
  burst(rivalPoint(T0), RIVAL_COLOR, 28, 8);
  slowFor(.35, .45);
 }

 function safeRivalHit(damage, point, label) {
  if (!riv || !rv || !duel || duel.phase === 'roundEnd') return;
  const dmg = Math.max(1, damage || 1);
  if (riv.hp <= dmg) {
   const safe = Math.max(0, riv.hp - .05);
   if (safe > 0 && state === 'play') hitRival(safe, point);
   riv.hp = 0;
   beginRoundEnd();
  } else {
   hitRival(dmg, point);
   riv.stun = 999;
  }
  duel.attackPhase = 'recover';
  duel.recoverT = .42;
  duel.attackT = Math.max(duel.attackT, .65);
  if (label) say(label);
 }

 function staggerRival(text) {
  if (!duel || !riv || duel.phase === 'roundEnd') return;
  duel.guardBreak = Math.max(duel.guardBreak, 1.2);
  duel.attackPhase = 'recover';
  duel.recoverT = .46;
  duel.attackT = .8;
  duel.guardHold = 0;
  riv.stun = 999;
  burst(rivalPoint(T0), '#bfeaff', 14, 5);
  ring(T0, '#7ad0ff', 2.2, .35);
  tone(170, .26, 'sawtooth', .045, 0, 70);
  say(text || '¡Guardia rota!');
 }

 function interceptPlayerHits(sdt) {
  if (!riv || duel.phase === 'roundEnd') return;
  const step = Math.max(.012, sdt || 0);
  rivalPoint(T0);
  for (let i = shots.length - 1; i >= 0; i--) {
   const s = shots[i];
   if (s.owner !== 'p' || s.frozen) continue;
   if (!pointSegmentNear(s.p, s.v, step, T0, .82 * (riv.sc || 1))) continue;
   T1.copy(s.p);
   S.remove(s.m);
   shots.splice(i, 1);
   safeRivalHit(Math.max(9, s.dmg || 0), T1, s.src === 'riv' ? '¡Energia devuelta!' : '¡Impacto!');
   return;
  }
  for (const o of objs) {
   if (!o.alive || o === duel.playerSword || !o.fly || o.own !== 'p' || o.kind === 'frag') continue;
   if (!pointSegmentNear(o.p, o.v, step, T0, o.r + .72)) continue;
   T1.copy(o.p);
   o.fly = 0;
   o.own = null;
   o.v.multiplyScalar(-.18);
   o.spin.multiplyScalar(.25);
   staggerRival('¡Objeto al blanco: guardia rota!');
   safeRivalHit(7 + Math.min(5, o.mass * .12), T1);
   return;
  }
 }

 function motionDir(vx, vy) {
  if (Math.abs(vx) > Math.abs(vy)) return vx >= 0 ? 'lr' : 'rl';
  return vy >= 0 ? 'ud' : 'du';
 }

 function swingNearRival() {
  if (!riv) return false;
  const q = toScreen(rivalPoint(T0));
  if (q[2] > 1) return false;
  const reach = Math.max(150, Math.min(330, Math.min(innerWidth, innerHeight) * .42));
  return Math.hypot(H.x - q[0], H.y - q[1]) < reach;
 }

 function clash(dir, readFeint) {
  duel.guardDir = dir;
  duel.guardHold = .46;
  rivalSwordTip(T0);
  burst(T0, '#fff4cf', 18, 6);
  ring(T0, '#ffffff', 1.7, .24);
  tone(1220, .10, 'square', .05, 0, 780);
  tone(2050, .08, 'triangle', .035, .035);
  noise(.12, .18, 3000);
  slowFor(.52, .11);
  say(readFeint ? '¡Leyó el amague!' : '¡Bloqueado! Amaga y cambia');
  ev('block');
 }

 function performSwing(dir) {
  if (!swingNearRival()) {
   say('Corta cerca del rival');
   duel.feintT = 0;
   return;
  }
  const feinted = duel.feintT > 0 && duel.feintDir && DIR_OPPOSITE[duel.feintDir] === dir;
  const readFeint = feinted && Math.random() < duel.cfg.feintRead;
  if (duel.guardBreak > 0 || (feinted && !readFeint)) {
   rivalPoint(T0);
   T0.x += dir === 'lr' ? .22 : dir === 'rl' ? -.22 : 0;
   T0.y += dir === 'ud' ? -.18 : dir === 'du' ? .25 : 0;
   safeRivalHit(duel.cfg.hit, T0.clone(), duel.guardBreak > 0 ? '¡Guardia abierta!' : '¡Amague limpio!');
   burst(T0, PLAYER_COLOR, 13, 6);
   tone(1750, .11, 'triangle', .045, 0, 620);
   ev('swordHit');
  } else clash(dir, readFeint);
  duel.feintT = 0;
  duel.feintDir = null;
 }

 function updateSwingInput(dt) {
  if (!H.ok || duel.phase !== 'fight') {
   duel.lastX = H.x;
   duel.lastY = H.y;
   return;
  }
  const d = Math.max(.008, dt);
  const k = Math.min(1, dt * 16);
  duel.svx = (duel.svx || 0) + ((H.x - duel.lastX) / d - (duel.svx || 0)) * k;
  duel.svy = (duel.svy || 0) + ((H.y - duel.lastY) / d - (duel.svy || 0)) * k;
  const vx = duel.svx, vy = duel.svy;
  const speed = Math.hypot(vx, vy);
  const threshold = useCam ? 650 : 780;
  const feintMin = useCam ? 150 : 190;
  duel.lastX = H.x;
  duel.lastY = H.y;
  duel.swingCooldown = Math.max(0, duel.swingCooldown - dt);
  duel.feintT = Math.max(0, duel.feintT - dt);
  if (!duel.feintT) duel.feintDir = null;
  if (speed < 190 && duel.swingCooldown <= 0) duel.swingArmed = true;
  const dir = motionDir(vx, vy);
  if (speed >= threshold && duel.swingArmed && duel.swingCooldown <= 0) {
   duel.swingArmed = false;
   duel.swingCooldown = .30;
   performSwing(dir);
  } else if (speed >= feintMin && speed < threshold * .82 && duel.swingArmed &&
             (duel.lastSpeed < feintMin || duel.feintDir !== dir) &&
             !(duel.feintT > 0 && DIR_OPPOSITE[duel.feintDir] === dir)) {
   duel.feintDir = dir;
   duel.feintT = .62;
   duel.guardDir = dir;
   duel.guardHold = Math.max(duel.guardHold, .42);
  }
  else if (speed >= feintMin * .7 && speed < threshold * .82 && duel.feintDir === dir) duel.feintT = .62;
  duel.lastSpeed = speed;
 }

 function playerGuardSide() {
  const dx = (H.x - innerWidth * .5) / Math.max(1, innerWidth * .5);
  const dy = (H.y - innerHeight * .5) / Math.max(1, innerHeight * .5);
  if (Math.hypot(dx, dy) < .17) return 'center';
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'top' : 'bottom';
 }

 function blockRivalSlash() {
  playerSwordTip(T0);
  burst(T0, '#fff4cf', 20, 6);
  ring(T0, PLAYER_COLOR, 2, .28);
  tone(1050, .12, 'square', .055, 0, 620);
  tone(2300, .07, 'triangle', .035, .04);
  noise(.13, .20, 3200);
  slowFor(.45, .14);
  say('¡Choque perfecto!');
  ev('block');
 }

 function fireRivalBolt() {
  rivalSwordTip(T0);
  T1.copy(cam.position);
  T1.x += (Math.random() - .5) * .18;
  T1.y -= .06;
  const s = shoot(T0, T1, 'r', 9 + round * 2, RIVAL_COLOR, .105, 7.6 + round * 1.35);
  s.src = 'riv';
  burst(T0, RIVAL_COLOR, 10, 4);
  tone(320, .32, 'sawtooth', .035, 0, 105);
  say('¡Desvía el pulso!');
 }

 function beginRivalAttack() {
  duel.attackKind = Math.random() < duel.cfg.boltChance ? 'bolt' : 'slash';
  duel.attackSide = SIDES[Math.random() * SIDES.length | 0];
  duel.attackPhase = 'wind';
  duel.windTotal = duel.attackKind === 'bolt' ? Math.max(.42, duel.cfg.wind * .78) : duel.cfg.wind;
  duel.windT = duel.windTotal;
  duel.charge = 0;
  tone(185, duel.windTotal, 'sine', .028, 0, 420);
 }

 function resolveRivalAttack() {
  if (duel.attackKind === 'bolt') fireRivalBolt();
  else if (playerGuardSide() === duel.attackSide) blockRivalSlash();
  else {
   hitPlayer(duel.cfg.damage, playerSwordTip(T0));
   say('Golpe recibido');
  }
  duel.attackPhase = 'recover';
  duel.recoverT = .36;
  duel.slashT = .24;
  duel.charge = 0;
  duel.attackT = duel.cfg.cadence * (.84 + Math.random() * .34);
 }

 function updateRivalAttack(sdt) {
  if (duel.phase !== 'fight') return;
  duel.guardBreak = Math.max(0, duel.guardBreak - sdt);
  duel.guardHold = Math.max(0, duel.guardHold - sdt);
  duel.slashT = Math.max(0, duel.slashT - sdt);
  if (duel.attackPhase === 'idle') {
   duel.attackT -= sdt;
   if (duel.attackT <= 0) beginRivalAttack();
  } else if (duel.attackPhase === 'wind') {
   duel.windT -= sdt;
   duel.charge = clamp(1 - duel.windT / duel.windTotal, 0, 1);
   if (duel.windT <= 0) resolveRivalAttack();
  } else if (duel.attackPhase === 'recover') {
   duel.recoverT -= sdt;
   if (duel.recoverT <= 0) duel.attackPhase = 'idle';
  }
 }

 function attackPoseName() {
  const side = duel.attackSide;
  if (duel.slashT > 0) return 'slash' + side.charAt(0).toUpperCase() + side.slice(1);
  if (duel.attackPhase === 'wind' && duel.attackKind === 'slash') return side;
  return 'idle';
 }

 function updateRivalPose(dt) {
  if (!duel.rivalSword || !rv) return;
  let key = 'idle';
  if (duel.phase === 'roundEnd') key = 'down';
  else if (duel.guardHold > 0 && duel.guardDir) {
   key = duel.guardDir === 'lr' ? 'right' : duel.guardDir === 'rl' ? 'left' : duel.guardDir === 'ud' ? 'bottom' : 'top';
  } else key = attackPoseName();
  const p = POSE[key] || POSE.idle;
  const g = duel.rivalSword;
  T0.set(p[0], p[1], p[2]);
  g.position.lerp(T0, Math.min(1, dt * 13));
  g.rotation.x = damp(g.rotation.x, p[3], 14, dt);
  g.rotation.y = damp(g.rotation.y, p[4], 14, dt);
  g.rotation.z = damp(g.rotation.z, p[5], 14, dt);
  const armLift = duel.attackPhase === 'wind' || duel.guardHold > 0 ? -.95 : -.28;
  rv.aR.rotation.x = damp(rv.aR.rotation.x, armLift, 10, dt);
  rv.aR.rotation.z = damp(rv.aR.rotation.z, p[0] * .8, 10, dt);
  rv.aL.rotation.x = damp(rv.aL.rotation.x, duel.guardBreak > 0 ? -.9 : -.18, 9, dt);
  setBladeEnergy(duel.rivalEnergy, duel.charge + (duel.guardBreak > 0 ? .2 : 0));
 }

 function updateRoundPhase(dt) {
  if (duel.phase === 'intro') {
   duel.phaseT -= dt;
   if (duel.phaseT <= 0) {
    duel.phase = 'fight';
    duel.attackT = 1.0;
    big('¡EN GUARDIA!', .65);
   }
  } else if (duel.phase === 'roundEnd') {
   duel.phaseT -= dt;
   if (rv && rv.g) {
    rv.g.rotation.x = damp(rv.g.rotation.x, Math.PI * .48, 3.2, dt);
    if (riv) riv.p.y = damp(riv.p.y, -.38, 2.5, dt);
   }
   if (duel.phaseT <= 0) {
    if (round >= 2) finish(1);
    else spawnRound(round + 1);
   }
  }
 }

 function absorbBuiltInKO() {
  if (!duel || duel.phase === 'roundEnd' || state !== 'ko') return;
  state = 'play';
  beginRoundEnd();
 }

 function updateDuel(sdt, dt) {
  if (!duel || MODE !== ID) return;
  absorbBuiltInKO();
  if (state !== 'play') return;
  maintainRival();
  syncPlayerSword(dt);
  interceptPlayerHits(sdt);
  if (duel.phase !== 'roundEnd' && riv && riv.hp <= 0) beginRoundEnd();
  updateRoundPhase(dt);
  if (duel.phase === 'fight') {
   updateSwingInput(dt);
   updateRivalAttack(sdt);
  }
  updateRivalPose(dt);
 }

 function drawAttackArc(ctx, w, h) {
  if (duel.attackPhase !== 'wind' || duel.attackKind !== 'slash') return;
  const side = duel.attackSide;
  const cx = w * .5, cy = h * .49;
  const radius = Math.min(w, h) * .23;
  let a0 = 0, a1 = 0;
  if (side === 'left') { a0 = Math.PI * .65; a1 = Math.PI * 1.35; }
  else if (side === 'right') { a0 = -Math.PI * .35; a1 = Math.PI * .35; }
  else if (side === 'top') { a0 = Math.PI * 1.15; a1 = Math.PI * 1.85; }
  else { a0 = Math.PI * .15; a1 = Math.PI * .85; }
  const pulse = .42 + duel.charge * .46;
  ctx.strokeStyle = 'rgba(255,79,145,' + pulse + ')';
  ctx.lineWidth = 14 + duel.charge * 12;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, a0, a1);
  ctx.stroke();
  ctx.fillStyle = '#ffd9e8';
  ctx.font = '900 ' + Math.max(15, Math.min(22, w / 35)) + 'px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('BLOQUEA: ' + SIDE_NAME[side], cx, cy - radius - 22);
 }

 function drawDuel(ctx, w, h) {
  if (!duel || MODE !== ID || state !== 'play') return;
  ctx.save();
  drawAttackArc(ctx, w, h);
  if (duel.guardHold > 0 && riv) {
   const q = toScreen(rivalPoint(T0));
   if (q[2] < 1) {
    ctx.fillStyle = 'rgba(8,12,18,.78)';
    ctx.fillRect(q[0] - 64, q[1] - 112, 128, 26);
    ctx.fillStyle = '#fff1c7';
    ctx.font = '800 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('GUARDIA ' + (DIR_GLYPH[duel.guardDir] || ''), q[0], q[1] - 94);
   }
  }
  if (duel.guardBreak > 0) {
   ctx.fillStyle = '#8eeaff';
   ctx.font = '900 18px system-ui';
   ctx.textAlign = 'center';
   ctx.fillText('GUARDIA ROTA  ' + duel.guardBreak.toFixed(1) + ' s', w * .5, 105);
  }
  const compact = w < 650;
  const panelW = Math.min(w - 20, 760);
  const px = (w - panelW) * .5;
  const panelH = compact ? 88 : 96;
  const py = h - panelH - 10;
  ctx.fillStyle = 'rgba(5,9,15,.88)';
  ctx.fillRect(px, py, panelW, panelH);
  ctx.strokeStyle = 'rgba(102,239,255,.42)';
  ctx.strokeRect(px, py, panelW, panelH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#dffcff';
  ctx.font = '700 ' + (compact ? 12 : 14) + 'px system-ui';
  const mainHint = duel.attackPhase === 'wind' && duel.attackKind === 'bolt'
   ? 'PULSO EN CAMINO: pon la espada frente al centro'
   : 'Mano cerrada / mouse: mueve rápido para cortar · Amaga y cambia de dirección';
  ctx.fillText(mainHint, w * .5, py + 30);
  ctx.fillStyle = '#aebfce';
  ctx.font = (compact ? 10 : 12) + 'px system-ui';
  ctx.fillText('Otra mano (palma/dedos): poderes · voz «empuja» / tecla 4 · objeto: «levanta» + «lanza» / 1 + 2', w * .5, py + 61);
  ctx.restore();
 }

 function cleanup(nextMode) {
  if (!duel || nextMode === ID) return;
  duel.active = false;
  swordCd = 0;
  vHold = 0;
 }

 EXT.start.push(mode => {
  try { cleanup(mode); } catch (e) { console.error(e); }
 });

 EXT.finish.push((win, mode) => {
  try {
   if (mode === ID) {
    swordCd = 0;
    vHold = 0;
    if (duel) duel.active = false;
   }
  } catch (e) { console.error(e); }
 });

 EXT.events.push(name => {
  try {
   if (MODE !== ID || !duel || state !== 'play') return;
   if (name === 'wave' || name === 'push') staggerRival('¡Empujón: guardia rota!');
   if (name === 'throw' && levs.length) levThrow();
  } catch (e) { console.error(e); }
 });

 EXT.modes[ID] = {
  fight: true,
  start() {
   try { startDuel(); }
   catch (e) {
    console.error(e);
    swordCd = 0;
    vHold = 0;
    state = 'menu';
    $('menu').hidden = false;
    say('No se pudo iniciar el duelo');
   }
  },
  update(sdt, dt) {
   try { updateDuel(sdt, dt); }
   catch (e) {
    if (duel && !duel.errorShown) {
     duel.errorShown = true;
     console.error(e);
     say('El duelo se recuperó de un error');
    }
   }
  },
  finish(win) {
   if (win) return ['¡Tres rondas ganadas!', 'Rompiste la guardia de Veyra, usaste amagues y devolviste su energía.'];
   return ['Veyra ganó el duelo', 'Llegaste a la ronda ' + (round + 1) + '. Amaga antes del corte y bloquea en el lado marcado.'];
  }
 };

 EXT.draw.push((ctx, w, h) => {
  try { drawDuel(ctx, w, h); }
  catch (e) {
   if (duel && !duel.drawError) {
    duel.drawError = true;
    console.error(e);
   }
  }
 });

 EXT.addMode(ID, '⚔️ Duelo de espadas', 'Choca espadas de energía contra un maestro rival', true);
})();
