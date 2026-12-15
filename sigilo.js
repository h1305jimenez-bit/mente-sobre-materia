(function () {
  'use strict';

  const ID = 'sigilo';
  const BASE_RANGE = 12;
  const LIGHT_RADIUS = 7;
  const CONE_HALF = Math.PI / 6;
  const CONE_DOT = Math.cos(CONE_HALF);
  const TMP = new V();
  const ACTION_EVENTS = {
    grab: 1, throw: 1, flick: 1, crush: 1, blast: 1, push: 1,
    wave: 1, bolt: 1, ice: 1, torn: 1, disarm: 1, fire: 1,
    ret: 1, block: 1, deflect: 1, handFire: 1, mag: 1,
    special: 1, lev: 1, levThrow: 1, megaThrow: 1, beam: 1, pull: 1
  };

  const coneGeo = new THREE.CircleGeometry(1, 28, -Math.PI / 2 - CONE_HALF, CONE_HALF * 2);
  const poolGeo = new THREE.CircleGeometry(LIGHT_RADIUS, 32);
  const decorG = new THREE.Group();
  const dynamicG = new THREE.Group();
  decorG.visible = false;
  dynamicG.visible = false;
  S.add(decorG, dynamicG);

  let decorBuilt = false;
  let active = false;
  let alarm = false;
  let guards = [];
  let covers = [];
  let lamps = [];
  let actionT = 0;
  let noiseT = 0;
  let winT = -1;
  let silentDown = 0;
  let loudDown = 0;
  let alarmFlashUntil = 0;
  let nightStyleActive = false;
  let savedBackground = null;
  let savedGradeBackground = '';
  let savedGradeOpacity = '';
  const actionP = new V();
  const noiseP = new V();

  function buildDecor() {
    if (decorBuilt) return;
    decorBuilt = true;

    const steel = mat('#151b24', { roughness: .62, metalness: .48 });
    const steel2 = mat('#27303b', { roughness: .56, metalness: .38 });
    const door = mat('#303844', { roughness: .48, metalness: .55 });
    const edge = mat('#080b10', { roughness: .7, metalness: .35 });

    // Bodega original y puesto de observación: la cámara nunca se desplaza.
    decorG.add(box(38, 8.5, .7, steel, 0, 4.25, -42));
    decorG.add(box(10.5, 5.8, .18, door, 0, 2.9, -41.6));
    for (let x = -4.7; x <= 4.7; x += 1.05) {
      decorG.add(box(.055, 5.4, .12, edge, x, 2.8, -41.47));
    }
    decorG.add(box(12, .3, .9, steel2, 0, 6.15, -41.4));
    const rail = mat('#3a4048', { roughness: .4, metalness: .7 });
    decorG.add(box(9, .07, .07, rail, 0, .72, -1.75));
    for (const x of [-4.4, -2.6, 2.6, 4.4]) {
      decorG.add(box(.07, .75, .07, rail, x, .36, -1.75));
    }
    decorG.add(box(9, .55, 2.4, steel2, 0, .275, -.55));
  }

  function clearDynamic() {
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      if (g && g.cone && g.cone.material) g.cone.material.dispose();
    }
    for (let i = 0; i < lamps.length; i++) {
      const L = lamps[i];
      if (L && L.pool && L.pool.material) L.pool.material.dispose();
    }
    while (dynamicG.children.length) dynamicG.remove(dynamicG.children[0]);
    guards = [];
    covers = [];
    lamps = [];
    actionT = 0;
    noiseT = 0;
    winT = -1;
    silentDown = 0;
    loudDown = 0;
    alarmFlashUntil = 0;
  }

  function applyNight() {
    // El mood de banco oculta el cielo crepuscular; luego se ajusta como patio nocturno.
    if (!nightStyleActive) {
      nightStyleActive = true;
      savedBackground = S.background;
      const grade0 = $('cinGrade');
      savedGradeBackground = grade0 ? grade0.style.background : '';
      savedGradeOpacity = grade0 ? grade0.style.opacity : '';
    }
    CIN.applyArenaMood('bank');
    document.body.classList.remove('mode-bank');
    document.body.classList.add('mode-streets');
    const grade = $('cinGrade');
    if (grade) {
      grade.style.opacity = '.34';
      grade.style.background = 'radial-gradient(circle at 50% 22%, rgba(92,145,210,.2), rgba(9,18,34,.3) 66%, rgba(2,5,12,.58) 100%)';
    }
    S.background = col('#040812');
    S.fog.color.copy(col('#07101c'));
    S.fog.near = 24;
    S.fog.far = 108;
    R.toneMappingExposure = .68;
    hemi.color.copy(col('#29466f'));
    hemi.groundColor.copy(col('#070b12'));
    hemi.intensity = .38;
    amb.intensity = .075;
    sun.color.copy(col('#7895c7'));
    sun.intensity = .42;
    sun.position.set(-13, 23, -18);
    sun.target.position.set(0, 0, -23);
    fill.color.copy(col('#315b8b'));
    fill.intensity = .2;
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -28;
    sc.right = sc.top = 28;
    sc.far = 110;
    sc.updateProjectionMatrix();
  }

  function restoreNightStyle() {
    if (!nightStyleActive) return;
    S.background = savedBackground;
    const grade = $('cinGrade');
    if (grade) {
      grade.style.background = savedGradeBackground;
      grade.style.opacity = savedGradeOpacity;
    }
    nightStyleActive = false;
  }

  function addContainer(x, z, rot, sx, sz) {
    const o = addObj('grande', x, undefined, z, { asleep: true });
    const sy = 1.75;
    o.m.scale.set(sx, sy, sz);
    o.m.rotation.y = rot;
    o.hx *= sx;
    o.hz *= sz;
    o.hh *= sy;
    o.p.y = o.hh;
    o.m.position.copy(o.p);
    o.mass = 220;
    o.r = Math.max(o.hx * 2, o.hh * 2, o.hz * 2) * .55;
    const co = Math.abs(Math.cos(rot)), si = Math.abs(Math.sin(rot));
    o.sigHX = co * o.hx + si * o.hz;
    o.sigHZ = si * o.hx + co * o.hz;
    o.sigCover = 1;
    covers.push(o);
    return o;
  }

  function addLamp(x, z, rot) {
    const o = addObj('poste', x, undefined, z, { asleep: true });
    o.m.rotation.y = rot;
    const intensity = liteChk && liteChk.checked ? .8 : 2.15;
    const light = new THREE.PointLight(col('#ffd38a'), intensity, LIGHT_RADIUS * 1.45, 1.85);
    light.position.set(0, 2.7, 1.3);
    light.castShadow = false;
    o.m.add(light);

    const pm = new THREE.MeshBasicMaterial({
      color: col('#ffc96e'), transparent: true, opacity: .13,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    const pool = new THREE.Mesh(poolGeo, pm);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x + Math.sin(rot) * 1.3, .022, z + Math.cos(rot) * 1.3);
    dynamicG.add(pool);

    const sprites = [];
    const bulbs = [];
    o.m.traverse(function (q) {
      if (q.isSprite && q !== o.glow) sprites.push(q);
      if (q.isMesh && q.material && q.material.isMeshBasicMaterial) bulbs.push(q);
    });
    const L = {
      o: o, light: light, pool: pool, sprites: sprites, bulbs: bulbs,
      on: true, radius: LIGHT_RADIUS,
      cx: pool.position.x, cz: pool.position.z
    };
    lamps.push(L);
    return L;
  }

  function addLooseProps() {
    const data = [
      ['caja', -2.2, -7.5], ['barril', 2.7, -8.2], ['cajon', 7.7, -11],
      ['bloque', -8.2, -15], ['barril', -2.3, -17.5], ['caja', 6.8, -20],
      ['tubo', 1.8, -23.5], ['cajon', -8.5, -25.5], ['barril', 8.5, -28],
      ['extintor', -1.5, -31], ['caja', 3.2, -34], ['bloque', -8.8, -36]
    ];
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      addObj(d[0], d[1], undefined, d[2], { asleep: true });
    }
  }

  function makeCone() {
    const material = new THREE.MeshBasicMaterial({
      color: col('#ffffff'), transparent: true, opacity: .08, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    const cone = new THREE.Mesh(coneGeo, material);
    cone.rotation.order = 'YXZ';
    cone.rotation.x = -Math.PI / 2;
    cone.position.y = .035;
    dynamicG.add(cone);
    return cone;
  }

  function spawnGuard(route, combat, reinforcement) {
    const p = route[0];
    const o = addObj('poli', p[0], undefined, p[1]);
    const cone = makeCone();
    const g = {
      o: o, route: route, wi: route.length > 1 ? 1 : 0,
      investigate: [p[0], p[1]], investigateT: 0,
      fx: 0, fz: 1, susp: combat ? 1 : 0,
      cone: cone, counted: false, reinforcement: !!reinforcement
    };
    cone.visible = !combat;
    o.sigGuard = g;
    o.cop = {
      t: combat ? .35 + Math.random() * .35 : 999,
      st: 'idle', down: 0, rate: combat ? .72 : 1,
      walk: combat ? null : route[g.wi], unarmed: combat ? 0 : 1,
      sigilo: 1
    };
    if (o.m.userData && o.m.userData.gun) o.m.userData.gun.visible = !!combat;
    if (route.length > 1) {
      const dx = route[g.wi][0] - p[0], dz = route[g.wi][1] - p[1];
      const d = Math.hypot(dx, dz) || 1;
      g.fx = dx / d;
      g.fz = dz / d;
    }
    guards.push(g);
    return g;
  }

  function buildYard() {
    buildDecor();
    decorG.visible = true;
    dynamicG.visible = true;

    addContainer(-7.2, -11.7, 0, 1.9, 4.3);
    addContainer(5.3, -14.2, Math.PI / 2, 1.9, 4.1);
    addContainer(-3.3, -22.6, Math.PI / 2, 1.85, 4.4);
    addContainer(7.1, -27.4, 0, 1.9, 4.2);
    addContainer(-6.5, -34, Math.PI / 2, 1.8, 4.0);
    addLooseProps();

    addLamp(-10.2, -7.5, Math.PI / 2);
    addLamp(10.2, -15.5, -Math.PI / 2);
    addLamp(-10.2, -24.5, Math.PI / 2);
    addLamp(10.2, -33, -Math.PI / 2);

    spawnGuard([[-9, -7], [9, -7]], false, false);
    spawnGuard([[9, -18], [1.5, -18], [1.5, -21], [9, -21]], false, false);
    spawnGuard([[-9, -18], [-8.5, -27], [-1, -29], [-9, -31]], false, false);
    spawnGuard([[9, -24], [10, -30], [9, -36]], false, false);
    spawnGuard([[0, -10], [-1, -16], [0, -25], [1, -34]], false, false);
  }

  function pointLightFactor(p) {
    let dark = false;
    for (let i = 0; i < lamps.length; i++) {
      const L = lamps[i];
      if (!L || !L.o) continue;
      const dx = p.x - L.cx, dz = p.z - L.cz;
      if (dx * dx + dz * dz > L.radius * L.radius) continue;
      if (L.on) return 1;
      dark = true;
    }
    return dark ? .4 : 1;
  }

  function pointIsLit(p) {
    for (let i = 0; i < lamps.length; i++) {
      const L = lamps[i];
      if (!L || !L.on || !L.o) continue;
      const dx = p.x - L.cx, dz = p.z - L.cz;
      if (dx * dx + dz * dz <= L.radius * L.radius) return true;
    }
    return false;
  }

  function blocked(x1, z1, x2, z2, ignore) {
    const dx = x2 - x1, dz = z2 - z1;
    for (let i = 0; i < covers.length; i++) {
      const o = covers[i];
      if (!o || o === ignore || !o.alive) continue;
      const minX = o.p.x - o.sigHX, maxX = o.p.x + o.sigHX;
      const minZ = o.p.z - o.sigHZ, maxZ = o.p.z + o.sigHZ;
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < .0001) {
        if (x1 < minX || x1 > maxX) continue;
      } else {
        let a = (minX - x1) / dx, b = (maxX - x1) / dx;
        if (a > b) { const q = a; a = b; b = q; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 > t1) continue;
      }
      if (Math.abs(dz) < .0001) {
        if (z1 < minZ || z1 > maxZ) continue;
      } else {
        let a = (minZ - z1) / dz, b = (maxZ - z1) / dz;
        if (a > b) { const q = a; a = b; b = q; }
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 > t1) continue;
      }
      if (t1 > .04 && t0 < .96) return true;
    }
    return false;
  }

  function guardActive(g) {
    if (!g || !g.o || !g.o.alive || !g.o.cop || g.o.cop.down) return false;
    return !(alarm && g.o.cop.unarmed);
  }

  function seesPoint(g, p, ignoreCover) {
    if (!guardActive(g)) return false;
    const o = g.o;
    const dx = p.x - o.p.x, dz = p.z - o.p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < .04) return true;
    const factor = Math.min(pointLightFactor(p), pointLightFactor(o.p));
    const range = BASE_RANGE * factor;
    if (d2 > range * range) return false;
    const d = Math.sqrt(d2);
    if ((dx * g.fx + dz * g.fz) / d < CONE_DOT) return false;
    return !blocked(o.p.x, o.p.z, p.x, p.z, ignoreCover);
  }

  function findWitness(p, except) {
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      if (g && g.o !== except && seesPoint(g, p, null)) return g;
    }
    return null;
  }

  function setInvestigate(g, p, duration) {
    if (!g || !guardActive(g) || alarm) return;
    g.investigate[0] = p.x;
    g.investigate[1] = p.z;
    g.investigateT = Math.max(g.investigateT, duration || 5);
  }

  function makeNoisePoint(p, radius, life) {
    noiseP.copy(p);
    noiseP.y = .08;
    noiseT = Math.max(noiseT, life || 1.5);
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      if (!guardActive(g) || alarm) continue;
      const dx = g.o.p.x - p.x, dz = g.o.p.z - p.z;
      if (dx * dx + dz * dz <= radius * radius) {
        g.susp = Math.max(g.susp, .16);
        setInvestigate(g, p, 6);
      }
    }
  }

  function recordAction(p, duration) {
    if (!p) return;
    actionP.copy(p);
    actionT = Math.max(actionT, duration || 1.4);
  }

  function turnOffLamp(L) {
    if (!L || !L.on) return;
    L.on = false;
    L.light.intensity = 0;
    L.pool.material.opacity = 0;
    for (let i = 0; i < L.sprites.length; i++) L.sprites[i].visible = false;
    for (let i = 0; i < L.bulbs.length; i++) L.bulbs[i].visible = false;
    L.light.getWorldPosition(TMP);
    burst(TMP.clone(), '#ffd08a', 8, 3);
    tone(180, .18, 'square', .025, 0, 70);
    makeNoisePoint(L.o.p, 10, 1.8);
    say('Luz apagada');
  }

  function updateLamps() {
    for (let i = 0; i < lamps.length; i++) {
      const L = lamps[i];
      if (!L || !L.on || !L.o) continue;
      const o = L.o;
      if (!o.alive || o.held || o.fly || o.v.lengthSq() > 5) turnOffLamp(L);
    }
  }

  function spawnReinforcements() {
    spawnGuard([[-10.5, -37]], true, true);
    spawnGuard([[10.5, -37]], true, true);
    if (wave) wave.total = guards.length;
    ring(new V(-10.5, .1, -37), '#ff3a3a', 2.2, .5);
    ring(new V(10.5, .1, -37), '#ff3a3a', 2.2, .5);
  }

  function triggerAlarm(source) {
    if (alarm) return;
    alarm = true;
    alarmFlashUntil = performance.now() + 1500;
    if (source) source.susp = 1;
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      if (!g || !g.o || !g.o.alive || !g.o.cop || g.o.cop.down) continue;
      const c = g.o.cop;
      c.walk = null;
      c.unarmed = 0;
      c.st = 'idle';
      c.t = .2 + Math.random() * .45;
      c.rate = .72;
      if (g.o.m.userData && g.o.m.userData.gun) g.o.m.userData.gun.visible = true;
      g.cone.visible = false;
    }
    spawnReinforcements();
    siren();
    tone(95, 1.1, 'sawtooth', .055, 0, 45);
    big('¡ALARMA!', 1.5);
    say('Llegan refuerzos');
  }

  function updateGuardMotion(g, sdt) {
    if (!guardActive(g)) {
      if (g && g.cone) g.cone.visible = false;
      return;
    }
    const o = g.o, c = o.cop;
    if (alarm) {
      g.cone.visible = false;
      c.walk = null;
      return;
    }

    c.unarmed = 1;
    c.st = 'idle';
    c.t = 999;
    if (o.m.userData && o.m.userData.gun) o.m.userData.gun.visible = false;
    if (g.investigateT > 0) g.investigateT = Math.max(0, g.investigateT - sdt);
    let target = g.investigateT > 0 ? g.investigate : g.route[g.wi];
    let dx = target[0] - o.p.x, dz = target[1] - o.p.z;
    let d = Math.hypot(dx, dz);
    if (d < .55) {
      if (g.investigateT > 0) g.investigateT = 0;
      else if (g.route.length > 1) g.wi = (g.wi + 1) % g.route.length;
      target = g.route[g.wi];
      dx = target[0] - o.p.x;
      dz = target[1] - o.p.z;
      d = Math.hypot(dx, dz);
    }
    if (d > .001) {
      g.fx = dx / d;
      g.fz = dz / d;
    }
    c.walk = target;
    g.cone.visible = true;
    g.cone.position.set(o.p.x, .035, o.p.z);
    g.cone.rotation.y = Math.atan2(g.fx, g.fz);
    const range = BASE_RANGE * pointLightFactor(o.p);
    g.cone.scale.set(range, range, 1);
  }

  function detectForGuard(g, sdt) {
    if (!guardActive(g) || alarm) return;
    let seen = 0;
    let seenP = null;
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (!o || !o.alive || o === g.o) continue;
      const anomaly = (o.held === 'p') || (o.fly && o.own === 'p') ||
        (o.cop && o.cop.down);
      if (!anomaly) continue;
      if (seesPoint(g, o.p, o.sigCover ? o : null)) {
        seen = o.cop && o.cop.down ? .95 : .75;
        seenP = o.p;
        break;
      }
    }
    if (actionT > 0 && pointIsLit(actionP) && seesPoint(g, actionP, null)) {
      if (seen < .68) seen = .68;
      seenP = actionP;
    }
    if (seen > 0) {
      g.susp = Math.min(1, g.susp + sdt * seen);
      if (seenP) setInvestigate(g, seenP, 3.5);
    } else {
      const floor = g.investigateT > 0 ? .12 : 0;
      g.susp = Math.max(floor, g.susp - sdt * (g.investigateT > 0 ? .035 : .13));
    }
    if (g.susp >= 1) triggerAlarm(g);

    const k = Math.max(0, Math.min(1, g.susp));
    let rr = 1, gg, bb;
    if (k < .5) {
      const q = k * 2;
      gg = 1 - .15 * q;
      bb = 1 - .9 * q;
    } else {
      const q = (k - .5) * 2;
      gg = .85 - .73 * q;
      bb = .1 - .02 * q;
    }
    g.cone.material.color.setRGB(rr, gg, bb);
    g.cone.material.opacity = .26 + k * .34;
  }

  function trackLandings() {
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (!o || !o.alive || o.cop || o.kind === 'frag') continue;
      if (o.fly && o.own === 'p') {
        o.sigWasAir = 1;
      } else if (o.sigWasAir) {
        o.sigWasAir = 0;
        makeNoisePoint(o.p, 10, 1.5);
      }
    }
  }

  function remainingGuards() {
    let n = 0;
    for (let i = 0; i < guards.length; i++) if (guardActive(guards[i])) n++;
    return n;
  }

  function startModeSigilo() {
    resetWorld();
    clearDynamic();
    BIG = 1;
    setArena(true);
    buildStreetStatic();
    roofG.visible = false;
    bankG.visible = false;
    streetG.visible = true;
    launcher.visible = false;
    applyNight();
    buildYard();
    alarm = false;
    wave = { total: guards.length, down: 0 };
    $('rname').textContent = 'GUARDIAS';
    $('rnd').textContent = 'INFILTRACIÓN';
    active = true;
    state = 'play';
    big('ENTRA SIN SER VISTO', 1.35);
    say('Neutraliza a los guardias');
  }

  function updateMode(sdt, dt) {
    try {
      if (!active || MODE !== ID || state !== 'play') return;
      if (actionT > 0) actionT = Math.max(0, actionT - sdt);
      if (noiseT > 0) noiseT = Math.max(0, noiseT - sdt);
      updateLamps();
      trackLandings();

      for (let i = 0; i < guards.length; i++) updateGuardMotion(guards[i], sdt);
      if (!alarm) {
        for (let i = 0; i < guards.length; i++) {
          detectForGuard(guards[i], sdt);
          if (alarm) break;
        }
      }

      const left = remainingGuards();
      if (left === 0) {
        if (winT < 0) {
          winT = .85;
          big(alarm ? 'ZONA ASEGURADA' : 'SIN RASTRO', .9);
        } else {
          winT -= sdt;
          if (winT <= 0) finish(1);
        }
      } else {
        winT = -1;
      }
    } catch (e) {
      console.error('sigilo update', e);
    }
  }

  function drawMeter(g, ctx) {
    if (!guardActive(g) || alarm) return;
    TMP.copy(g.o.p);
    TMP.y += 1.48;
    const q = toScreen(TMP);
    if (q[2] <= -1 || q[2] >= 1 || q[0] < -50 || q[0] > innerWidth + 50) return;
    const x = q[0] - 24, y = q[1] - 8, k = Math.max(0, Math.min(1, g.susp));
    ctx.fillStyle = 'rgba(0,0,0,.72)';
    ctx.fillRect(x - 2, y - 2, 52, 9);
    ctx.fillStyle = k < .5 ? 'rgb(238,230,150)' : k < .85 ? 'rgb(255,178,55)' : 'rgb(255,55,45)';
    ctx.fillRect(x, y, 48 * k, 5);
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, 48, 5);
    if (g.investigateT > 0) {
      ctx.fillStyle = '#ffd45a';
      ctx.font = '800 18px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('?', q[0], y - 5);
    }
  }

  function drawMode(ctx, w, h) {
    try {
      if (!active || MODE !== ID || state !== 'play') return;
      ctx.save();
      const left = remainingGuards();
      const panelW = Math.min(330, w - 36);
      const panelX = w < 700 ? 18 : w - panelW - 18;
      const panelY = w < 700 ? 90 : 56;
      ctx.fillStyle = 'rgba(4,8,15,.78)';
      ctx.fillRect(panelX, panelY, panelW, 66);
      ctx.strokeStyle = alarm ? 'rgba(255,55,45,.9)' : 'rgba(170,210,255,.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(panelX, panelY, panelW, 66);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px system-ui';
      ctx.fillText('OBJETIVO: NEUTRALIZA A TODOS', panelX + 13, panelY + 24);
      ctx.font = '700 14px system-ui';
      ctx.fillStyle = alarm ? '#ff5548' : '#b9d8ff';
      ctx.fillText('Guardias: ' + left + '  ·  ' + (alarm ? 'ALARMA ACTIVA' : 'SIN ALARMA'), panelX + 13, panelY + 48);

      const hintW = Math.min(620, w - 30), hintX = (w - hintW) / 2;
      const hintY = held ? h - 198 : h - 142;
      ctx.fillStyle = 'rgba(4,8,15,.76)';
      ctx.fillRect(hintX, hintY, hintW, 48);
      ctx.fillStyle = '#e9f3ff';
      ctx.textAlign = 'center';
      ctx.font = '600 12px system-ui';
      ctx.fillText('✊ mano / clic: agarra · mueve rápido o di «lanza» / 2', w / 2, hintY + 20);
      ctx.fillText('🖐 palma / Espacio: alto · ✌ / «congela» / C · ✊ otra mano / «imán» / M', w / 2, hintY + 38);

      for (let i = 0; i < guards.length; i++) drawMeter(guards[i], ctx);

      if (noiseT > 0) {
        const q = toScreen(noiseP);
        if (q[2] > -1 && q[2] < 1) {
          ctx.strokeStyle = 'rgba(255,215,110,' + Math.min(.8, noiseT) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(q[0], q[1], 12 + (1.6 - Math.min(1.6, noiseT)) * 18, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (alarm && performance.now() < alarmFlashUntil) {
        const pulse = .12 + Math.abs(Math.sin(performance.now() * .018)) * .12;
        ctx.fillStyle = 'rgba(255,20,12,' + pulse + ')';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    } catch (e) {
      try { ctx.restore(); } catch (_) {}
      console.error('sigilo draw', e);
    }
  }

  function onEvent(name) {
    try {
      if (!active || MODE !== ID || state !== 'play' || !ACTION_EVENTS[name]) return;
      let p = held && held.alive ? held.p : null;
      if (!p) p = aimPoint();
      recordAction(p, name === 'throw' || name === 'fire' ? 1.8 : 1.35);
    } catch (e) {
      console.error('sigilo event', e);
    }
  }

  function onCopDown(o) {
    try {
      if (!active || MODE !== ID || !o || !o.sigGuard) return;
      const g = o.sigGuard;
      if (g.counted) return;
      g.counted = true;
      g.cone.visible = false;
      if (o.held === 'p') {
        const witness = findWitness(o.p, o);
        if (witness) {
          witness.susp = 1;
          loudDown++;
          triggerAlarm(witness);
        } else {
          silentDown++;
          say('Neutralización silenciosa');
          tone(420, .12, 'sine', .02, 0, 260);
        }
      } else {
        loudDown++;
        makeNoisePoint(o.p, 10, 1.8);
        noise(.22, .14, 650);
      }
    } catch (e) {
      console.error('sigilo copDown', e);
    }
  }

  function finishMode(win) {
    active = false;
    if (!win) {
      return ['Misión fallida', 'Sin rango. Te neutralizaron antes de asegurar el patio. Usa sombras, ruido y cobertura.'];
    }
    if (!alarm) {
      return ['Rango: Fantasma', 'Infiltración completa: ' + silentDown + ' neutralizaciones silenciosas y ninguna alarma.'];
    }
    return ['Rango: Sombra', 'Aseguraste el patio pese a la alarma y sus refuerzos. Neutralizaciones ruidosas: ' + loudDown + '.'];
  }

  EXT.events.push(onEvent);
  EXT.copDown.push(onCopDown);
  EXT.draw.push(drawMode);
  EXT.start.push(function (mode) {
    if (mode === ID) return;
    active = false;
    decorG.visible = false;
    dynamicG.visible = false;
    clearDynamic();
    restoreNightStyle();
  });

  EXT.modes[ID] = {
    fight: true,
    start: startModeSigilo,
    update: updateMode,
    finish: finishMode
  };
  if (!document.getElementById('m_' + ID)) {
    EXT.addMode(ID, '🕶️ Infiltración', 'Neutraliza a los guardias sin que den la alarma.', true);
  }
})();
