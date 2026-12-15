/* Realistic human replacements for Poderes mentales (Three.js r128). */
(function () {
  'use strict';

  window.upgradeHumans = function (CIN, deps) {
    if (!CIN || !CIN.models) throw new Error('upgradeHumans: CIN.models is required');
    if (CIN.models.__realisticHumans) return CIN;

    var THREE = deps.THREE;
    var col = deps.col;
    var glowSprite = deps.glowSprite;
    var oldMakeRival = CIN.models.makeRival;
    var geometry = Object.create(null);
    var materials = Object.create(null);
    var cast = 0;

    function colorValue(value) {
      return col ? col(value) : new THREE.Color(value).convertSRGBToLinear();
    }

    function standard(key, color, options) {
      if (materials[key]) return materials[key];
      var settings = { color: colorValue(color), roughness: 0.86, metalness: 0 };
      if (options) Object.assign(settings, options);
      materials[key] = new THREE.MeshStandardMaterial(settings);
      return materials[key];
    }

    /* One decoded fabric image and one set of geometries are shared by every actor. */
    var fabricMap = new THREE.TextureLoader().load('./assets/tejido.webp');
    fabricMap.wrapS = fabricMap.wrapT = THREE.RepeatWrapping;
    fabricMap.repeat.set(5, 5);
    fabricMap.encoding = THREE.sRGBEncoding;
    fabricMap.anisotropy = 4;

    function fabric(color) {
      return standard('fabric:' + color, color, {
        map: fabricMap,
        roughness: 0.92,
        metalness: 0
      });
    }

    function accent(color) {
      return standard('accent:' + color, color, {
        roughness: 0.42,
        metalness: 0.12,
        emissive: colorValue(color),
        emissiveIntensity: 0.28
      });
    }

    var skinTones = ['#7b4f38', '#9a6848', '#b47b58', '#c58d68', '#d2a17c'];
    var skinMats = skinTones.map(function (tone) {
      return standard('skin:' + tone, tone, { roughness: 0.62, metalness: 0 });
    });
    var navy = fabric('#1d2a3b');
    var navyDark = fabric('#121b29');
    var robberCloth = fabric('#17191d');
    var vestPolice = fabric('#111823');
    var vestRobber = fabric('#202227');
    var bootMat = standard('boots', '#111214', { roughness: 0.78, metalness: 0.04 });
    var polymer = standard('polymer', '#15171a', { roughness: 0.56, metalness: 0.08 });
    var gunMetal = standard('gunMetal', '#34383d', { roughness: 0.3, metalness: 0.72 });
    var brass = standard('brass', '#b49a5a', { roughness: 0.32, metalness: 0.72 });
    var eyeDark = standard('eyes', '#171411', { roughness: 0.52, metalness: 0 });

    geometry.sphere = new THREE.SphereGeometry(1, 18, 14);
    geometry.joint = new THREE.SphereGeometry(1, 14, 10);
    geometry.limb = new THREE.CylinderGeometry(0.82, 1, 1, 16, 2, false);
    geometry.limbReverse = new THREE.CylinderGeometry(1, 0.82, 1, 16, 2, false);
    geometry.cylinder = new THREE.CylinderGeometry(1, 1, 1, 18, 1, false);
    geometry.disc = new THREE.CylinderGeometry(1, 1, 1, 24, 1, false);
    geometry.box = new THREE.BoxGeometry(1, 1, 1);
    geometry.torus = new THREE.TorusGeometry(1, 0.18, 6, 14, Math.PI * 1.55);
    geometry.badge = (function () {
      var shape = new THREE.Shape();
      shape.moveTo(0, 0.06);
      shape.lineTo(0.045, 0.032);
      shape.lineTo(0.034, -0.035);
      shape.lineTo(0, -0.06);
      shape.lineTo(-0.034, -0.035);
      shape.lineTo(-0.045, 0.032);
      shape.closePath();
      return new THREE.ShapeGeometry(shape, 1);
    }());

    function lathe(points, segments) {
      return new THREE.LatheGeometry(points.map(function (p) {
        return new THREE.Vector2(p[0], p[1]);
      }), segments || 24);
    }

    geometry.torso = lathe([
      [0, 0], [0.18, 0.015], [0.205, 0.12], [0.225, 0.34],
      [0.255, 0.48], [0.23, 0.55], [0.12, 0.575], [0, 0.58]
    ]);
    geometry.vest = lathe([
      [0, 0], [0.19, 0.01], [0.215, 0.13], [0.238, 0.36],
      [0.22, 0.49], [0.11, 0.505], [0, 0.51]
    ]);
    geometry.pelvis = lathe([
      [0, 0], [0.18, 0.015], [0.195, 0.09], [0.18, 0.19], [0, 0.205]
    ]);
    geometry.boot = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0.08, Math.PI - 0.08);
    geometry.hair = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);

    // Una sola pieza con pliegues que se abre desde la cintura.
    function coatGeometry() {
      var rows = 10;
      var cols = 52;
      var positions = [];
      var uvs = [];
      var indices = [];
      for (var y = 0; y <= rows; y++) {
        var v = y / rows;
        for (var x = 0; x <= cols; x++) {
          var u = x / cols;
          var opening = 0.05 + 0.93 * v;
          var angle = opening + u * (2 * Math.PI - 2 * opening);
          var fold = Math.sin(u * 14 * Math.PI + v * 1.7) * (0.008 + v * 0.024);
          var px = Math.sin(angle) * (0.196 + 0.22 * v + fold);
          var pz = Math.cos(angle) * (0.149 + 0.24 * v + fold) - 0.27 * v * v;
          var hem = 0.77 - 0.13 * Math.cos(angle) + 0.035 * Math.cos(4 * angle);
          positions.push(px, -v * hem, pz);
          uvs.push(u, 1 - v);
        }
      }
      for (var iy = 0; iy < rows; iy++) {
        for (var ix = 0; ix < cols; ix++) {
          var a = iy * (cols + 1) + ix;
          indices.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
        }
      }
      var result = new THREE.BufferGeometry();
      result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      result.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      result.setIndex(indices);
      result.computeVertexNormals();
      return result;
    }

    geometry.coat = coatGeometry();

    function addMesh(parent, geo, material, position, scale, rotation, shadow) {
      var object = new THREE.Mesh(geo, material);
      if (position) object.position.set(position[0], position[1], position[2]);
      if (scale) object.scale.set(scale[0], scale[1], scale[2]);
      if (rotation) object.rotation.set(rotation[0], rotation[1], rotation[2]);
      object.castShadow = shadow !== false;
      object.receiveShadow = shadow !== false;
      parent.add(object);
      return object;
    }

    function addTaper(parent, material, position, radius, length, reverse) {
      return addMesh(parent, reverse ? geometry.limbReverse : geometry.limb, material,
        position, [radius, length, radius]);
    }

    function addJoint(parent, material, position, scale) {
      return addMesh(parent, geometry.joint, material, position, scale);
    }

    function addHand(parent, material, y, side, glowMaterial) {
      var palm = addMesh(parent, geometry.sphere, glowMaterial || material,
        [0, y, 0.006], [0.044, 0.068, 0.033]);
      var thumb = addTaper(parent, glowMaterial || material,
        [side * 0.043, y + 0.005, 0.018], 0.016, 0.068, false);
      thumb.rotation.z = side * -0.72;
      return palm;
    }

    function addShoe(parent, material, y) {
      addMesh(parent, geometry.boot, material, [0, y + 0.062, 0.055], [0.083, 0.062, 0.15]);
      addMesh(parent, geometry.disc, material, [0, y + 0.018, 0.06], [0.079, 0.018, 0.16]);
    }

    function addLeg(parent, x, hipY, cloth, material, heavy) {
      var leg = new THREE.Group();
      leg.position.set(x, hipY, 0);
      parent.add(leg);
      addTaper(leg, cloth, [0, -0.205, 0], heavy ? 0.082 : 0.075, 0.41, false);
      addJoint(leg, cloth, [0, -0.41, 0.004], [heavy ? 0.073 : 0.066, 0.07, 0.068]);
      var knee = leg.userData.knee = new THREE.Group();
      knee.position.y = -0.41;
      leg.add(knee);
      addTaper(knee, cloth, [0, -0.195, 0.006], heavy ? 0.071 : 0.064, 0.39, true);
      addJoint(knee, material, [0, -0.395, 0.012], [0.064, 0.06, 0.064]);
      addShoe(knee, material, -0.50);
      return leg;
    }

    function addArm(parent, x, shoulderY, upperMat, lowerMat, skin, side, bracerMat) {
      var arm = new THREE.Group();
      arm.position.set(x, shoulderY, 0);
      parent.add(arm);
      addJoint(arm, upperMat, [0, 0, 0], [0.071, 0.065, 0.07]);
      addTaper(arm, upperMat, [0, -0.155, 0], 0.061, 0.30, false);
      addJoint(arm, lowerMat, [0, -0.305, 0.004], [0.054, 0.058, 0.054]);
      var elbow = arm.userData.elbow = new THREE.Group();
      elbow.position.y = -0.305;
      arm.add(elbow);
      addTaper(elbow, lowerMat, [0, -0.13, 0.008], 0.051, 0.255, true);
      if (bracerMat) addMesh(elbow, geometry.cylinder, bracerMat, [0, -0.15, 0.008], [0.058, 0.14, 0.058]);
      arm.userData.palm = addHand(elbow, skin, -0.28, -side);
      return arm;
    }

    var portraitFactory = typeof window.createPortraitHeads === 'function'
      ? window.createPortraitHeads(THREE) : null;

    function addPortraitHead(parent, skin, tile, hairColor, eyeColor) {
      var head = new THREE.Group();
      head.position.set(0, 1.69, -0.018);
      parent.add(head);
      addMesh(head, geometry.sphere, skin, [0, 0, -0.018], [0.092, 0.132, 0.105]);
      if (portraitFactory) head.add(portraitFactory(tile % 4));
      if (hairColor) {
        var hm = fabric(hairColor);
        var hair = addMesh(head, geometry.hair, hm, [0, 0.035, -0.016], [0.099, 0.13, 0.111]);
        hair.rotation.x = -0.10;
      }
      if (eyeColor) {
        var em = new THREE.MeshBasicMaterial({ color: colorValue(eyeColor) });
        [-0.036, 0.036].forEach(function (x) {
          var eye = addMesh(head, geometry.sphere, em, [x, 0.018, 0.101], [0.012, 0.007, 0.006], null, false);
          var glow = glowSprite(eyeColor, 0.18, 0.52);
          eye.add(glow);
        });
      }
      return head;
    }

    function addMaskedHead(parent, skin) {
      var head = new THREE.Group();
      head.position.set(0, 1.69, -0.018);
      parent.add(head);
      addMesh(head, geometry.sphere, robberCloth, [0, 0, -0.018], [0.096, 0.136, 0.109]);
      /* A raised skin oval reads as the balaclava's eye opening without a costly boolean cut. */
      addMesh(head, geometry.sphere, skin, [0, 0.025, 0.093], [0.072, 0.031, 0.012]);
      [-0.033, 0.033].forEach(function (x) {
        addMesh(head, geometry.sphere, eyeDark, [x, 0.026, 0.106], [0.012, 0.007, 0.005]);
      });
      addMesh(head, geometry.cylinder, robberCloth, [0, 0.115, -0.018], [0.101, 0.052, 0.111]);
      return head;
    }

    function addPeakedCap(parent) {
      addMesh(parent, geometry.cylinder, navyDark, [0, 0.105, -0.018], [0.112, 0.072, 0.105]);
      addMesh(parent, geometry.disc, polymer, [0, 0.064, 0.067], [0.122, 0.012, 0.105]);
      addMesh(parent, geometry.badge, brass, [0, 0.105, 0.096], [0.46, 0.46, 0.46]);
    }

    function addVestAndGear(root, vestMat, robber) {
      addMesh(root, geometry.vest, vestMat, [0, 1.025, 0.005], [1.03, 0.90, 0.68]);
      addMesh(root, geometry.cylinder, polymer, [0, 0.975, 0], [0.205, 0.035, 0.145]);
      [-0.14, 0.14].forEach(function (x) {
        addMesh(root, geometry.box, polymer, [x, 0.94, 0.132], [0.075, 0.095, 0.045]);
      });
      [-0.105, 0, 0.105].forEach(function (x) {
        addMesh(root, geometry.box, robber ? polymer : vestMat, [x, 1.18, 0.15], [0.078, 0.125, 0.042]);
      });
      if (!robber) {
        addMesh(root, geometry.badge, brass, [-0.115, 1.36, 0.153], [0.52, 0.52, 0.52]);
        addMesh(root, geometry.box, polymer, [0.205, 1.38, 0.045], [0.052, 0.12, 0.055]);
        addMesh(root, geometry.cylinder, polymer, [0.205, 1.50, 0.043], [0.009, 0.11, 0.009]);
      }
    }

    function addPistol(arm) {
      var gun = new THREE.Group();
      gun.position.set(0, -0.605, 0.016);
      arm.add(gun);
      addMesh(gun, geometry.box, gunMetal, [0, -0.095, 0.006], [0.052, 0.205, 0.058]);
      addMesh(gun, geometry.box, polymer, [0, -0.018, -0.035], [0.046, 0.105, 0.066], [-0.26, 0, 0]);
      addMesh(gun, geometry.cylinder, gunMetal, [0, -0.196, 0.006], [0.017, 0.018, 0.017]);
      addMesh(gun, geometry.torus, polymer, [0, -0.055, 0.002], [0.031, 0.041, 0.031], [0, 0, Math.PI]);
      addMesh(gun, geometry.box, polymer, [0, -0.02, 0.002], [0.012, 0.055, 0.012]);
      return gun;
    }

    function copGroup(options) {
      var robber = !!(options && options.rob);
      var index = cast++;
      var skin = skinMats[index % skinMats.length];
      var group = new THREE.Group();
      var root = new THREE.Group();
      var stature = [0.96, 1, 1.04, 0.98, 1.02][index % 5];
      root.position.y = -0.90;
      root.scale.setScalar(stature);
      group.add(root);

      var uniform = robber ? robberCloth : navy;
      var trouser = robber ? fabric('#202226') : navyDark;
      var vest = robber ? vestRobber : vestPolice;
      addMesh(root, geometry.pelvis, trouser, [0, 0.82, 0], [1, 1, 0.67]);
      addMesh(root, geometry.torso, uniform, [0, 1.00, 0], [1, 0.95, 0.66]);
      addVestAndGear(root, vest, robber);
      addMesh(root, geometry.cylinder, skin, [0, 1.555, -0.012], [0.052, 0.11, 0.052]);

      addLeg(root, -0.105, 0.91, trouser, bootMat, true);
      addLeg(root, 0.105, 0.91, trouser, bootMat, true);
      var rolled = !robber && index % 3 === 1;
      var leftArm = addArm(root, -0.255, 1.46, uniform, rolled ? skin : uniform, skin, -1, null);
      var rightArm = addArm(root, 0.255, 1.46, uniform, rolled ? skin : uniform, skin, 1, null);
      leftArm.rotation.z = 0.035;

      var head = robber ? addMaskedHead(root, skin)
        : addPortraitHead(root, skin, index, index % 4 === 2 ? '#4d4035' : '#252321', null);
      if (!robber && index % 3 !== 1) addPeakedCap(head);

      var gun = addPistol(rightArm);
      var glint = glowSprite('#ff3030', 0.9, 0);
      glint.position.set(0, -0.81, 0.022);
      rightArm.add(glint);

      group.userData.arm = rightArm;
      group.userData.gun = gun;
      group.userData.glint = glint;
      group.userData.head = head;
      group.userData.leftArm = leftArm;
      return group;
    }

    function rivalSuit(color) {
      return fabric(color || '#282a30');
    }

    function addRivalCoat(root, suitColor) {
      var coat = new THREE.Group();
      coat.position.set(0, 1.04, 0);
      root.add(coat);
      var coatMaterial = standard('coat:' + suitColor, suitColor, {
        map: fabricMap,
        roughness: 0.94,
        metalness: 0,
        side: THREE.DoubleSide
      });
      addMesh(coat, geometry.coat, coatMaterial);
      return coat;
    }

    function makeAura(color, opacity, radius, shield) {
      var material = new THREE.MeshBasicMaterial({
        color: colorValue(color),
        transparent: true,
        opacity: opacity,
        depthWrite: false,
        side: shield ? THREE.DoubleSide : THREE.BackSide,
        blending: THREE.AdditiveBlending
      });
      var mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, shield ? 28 : 22, shield ? 20 : 16), material);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      return mesh;
    }

    function makeRival(d, legacyFabricFactory) {
      /* The legacy factory owns the private scene reference. Reuse only its already-added
         group, then replace every visible child and every gameplay-facing field. */
      var legacy = oldMakeRival(d, legacyFabricFactory || function (c) { return fabric(c); });
      var group = legacy.g;
      while (group.children.length) group.remove(group.children[0]);
      group.userData = {};

      var color = d.n === 'NYRA' ? '#436380' : d.suit || '#282a30';
      var suit = rivalSuit(color);
      var dark = fabric('#181b21');
      var skin = skinMats[(cast++ + (d.n || '').length) % skinMats.length];
      var trim = accent(d.c);
      var root = new THREE.Group();
      group.add(root);

      var lL = addLeg(root, -0.105, 0.91, dark, bootMat, false);
      var lR = addLeg(root, 0.105, 0.91, dark, bootMat, false);
      addMesh(root, geometry.pelvis, dark, [0, 0.82, 0], [1, 1, 0.67]);
      var spine = new THREE.Group();
      spine.position.y = 1;
      root.add(spine);
      var upper = new THREE.Group();
      upper.position.y = -1;
      spine.add(upper);
      addMesh(upper, geometry.torso, suit, [0, 1.00, 0], [0.94, 0.97, 0.67]);
      addMesh(upper, geometry.cylinder, dark, [0, 1.05, 0], [0.206, 0.067, 0.151]);
      addMesh(upper, geometry.box, trim, [0, 1.05, 0.151], [0.085, 0.034, 0.01]);
      addMesh(upper, geometry.cylinder, skin, [0, 1.565, -0.012], [0.052, 0.11, 0.052]);
      addMesh(upper, geometry.cylinder, dark, [0, 1.55, 0], [0.102, 0.09, 0.098]);

      var aL = addArm(upper, -0.235, 1.47, suit, suit, skin, -1, dark);
      var aR = addArm(upper, 0.235, 1.47, suit, suit, skin, 1, dark);
      [aL, aR].forEach(function (arm, i) {
        var side = i ? 1 : -1;
        var elbow = arm.userData.elbow;
        addMesh(upper, geometry.box, dark, [side * 0.063, 1.38, 0.146],
          [0.047, 0.365, 0.022], [0.02, side * 0.21, -side * 0.36]);
        addMesh(elbow, geometry.cylinder, trim, [0, -0.21, 0.008], [0.059, 0.012, 0.059]);
        var handGlow = glowSprite(d.c, 0.25, 0.28);
        handGlow.position.set(0, -0.29, 0.025);
        elbow.add(handGlow);
      });
      var tile = d.n === 'NYRA' ? 2 : ((d.n || '').length + cast) % 4;
      var hair = d.n === 'EL GRIS' ? '#777b82' : d.n === 'NYRA' ? '#182333' : '#28211e';
      var head = addPortraitHead(upper, skin, tile, hair, d.c);
      if (d.n === 'NYRA') {
        addJoint(head, fabric(hair), [0, 0.111, -0.102], [0.082, 0.076, 0.081]);
        addJoint(head, fabric(hair), [0, -0.012, -0.093], [0.104, 0.138, 0.062]);
      }
      var coat = addRivalCoat(root, color);

      var aura = makeAura(d.c, 0.12, 1, false);
      aura.scale.set(0.76, 1.12, 0.66);
      aura.position.y = 0.92;
      group.add(aura);
      var shield = makeAura('#7abbd0', 0, 1.18, true);
      shield.position.y = 0.91;
      group.add(shield);

      var orb = new THREE.Group();
      orb.position.set(0.32, 1.22, 0.54);
      addMesh(orb, geometry.sphere,
        new THREE.MeshBasicMaterial({ color: colorValue('#f4f0e8') }),
        [0, 0, 0], [0.10, 0.10, 0.10], null, false);
      orb.add(glowSprite(d.c, 1.45, 0.88));
      orb.add(glowSprite('#f4f0e8', 0.52, 0.78));
      orb.visible = false;
      group.add(orb);

      return {
        g: group,
        aL: aL,
        aR: aR,
        lL: lL,
        lR: lR,
        aura: aura,
        shield: shield,
        orb: orb,
        spine: spine,
        coat: coat,
        head: head,
        arms: [aL, aR],
        legs: [lL, lR]
      };
    }

    CIN.models.copGroup = copGroup;
    CIN.models.makeRival = makeRival;
    CIN.models.__realisticHumans = true;
    return CIN;
  };
}());
