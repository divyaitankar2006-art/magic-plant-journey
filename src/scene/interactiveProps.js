import * as THREE from 'three';
import { createSoilTexture, createGlowSpriteTexture } from './textures.js';

/**
 * Interactive 3D gardening props right inside the garden world:
 * - Soil mound & planting hole (smoothly digs open, holds seed, mounds over seed!)
 * - 3D Seed sitting on wooden saucer ready to plant
 * - 3D Small Shovel (scoops & tosses animated dirt crumbs)
 * - 3D Watering Can (tilts over plot & emits animated arc of water droplets + splash ripples)
 * - 3D Challenge Pick-Props (used in Level 1 Seed Hunt & Level 12 Needs Sorting!)
 */
export class InteractiveProps {
  constructor(scene, soilSurfaceY = 0.72) {
    this.scene = scene;
    this.soilY = soilSurfaceY;
    this.dirtParticles = [];
    this.waterDrops = [];
    this.highlightRings = [];

    this.state = {
      seedStage: 'idle', // idle | held | planted | covered
      holeDepth: 0, // 0 closed -> 1 open
      coverAmount: 0, // 0 open -> 1 covered mound
      shovelAction: null, // null | dig | cover
      shovelTimer: 0,
      seedFlyProgress: -1,
      wateringActive: false,
      wateringTimer: 0,
    };

    this._buildSoilMoundAndHole();
    this._buildSeedProp();
    this._buildShovel();
    this._buildWateringCan();
    this._buildWaterParticles();
    this._buildDirtParticles();
    this._buildChallengeTray();
    this._buildTargetBeacon();
    this._buildMarkerAndArrows();
  }

  _buildMarkerAndArrows() {
    // Cute wooden planting marker flag for Level 2
    this.markerFlag = new THREE.Group();
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.025, 0.58, 8),
      new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.75 })
    );
    stick.position.y = 0.29;
    const pennant = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.18, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x2ecc71, roughness: 0.45 })
    );
    pennant.position.set(0.16, 0.48, 0);
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    star.position.set(0.16, 0.48, 0.03);
    this.markerFlag.add(stick, pennant, star);
    this.markerFlag.position.set(0.42, this.soilY, 0.16);
    this.markerFlag.visible = false;
    this.scene.add(this.markerFlag);

    // 3D glowing direction arrows for Level 6 (Roots grow DOWN, Shoot grows UP!)
    this.directionArrows = new THREE.Group();
    const downMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.92 });
    const upMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.92 });

    const makeArrow = (mat, flip) => {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 8), mat);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 10), mat);
      tip.position.y = 0.18;
      g.add(shaft, tip);
      if (flip) g.rotation.z = Math.PI;
      return g;
    };

    this.arrowDown = makeArrow(downMat, true);
    this.arrowDown.position.set(-0.62, this.soilY - 0.34, 0.18);
    this.arrowUp = makeArrow(upMat, false);
    this.arrowUp.position.set(0.56, this.soilY + 0.46, 0.18);
    this.directionArrows.add(this.arrowDown, this.arrowUp);
    this.directionArrows.visible = false;
    this.scene.add(this.directionArrows);
  }

  setMarkerVisible(visible) {
    this.markerFlag.visible = Boolean(visible);
    if (visible) this.spawnDirtBurst(8);
  }

  setDirectionArrowsVisible(visible) {
    this.directionArrows.visible = Boolean(visible);
  }

  _buildSoilMoundAndHole() {
    this.moundGroup = new THREE.Group();
    this.moundGroup.position.set(0, this.soilY, 0.08);

    this.moundDryMat = new THREE.MeshStandardMaterial({
      map: createSoilTexture({ wet: false }),
      roughness: 0.96,
    });
    this.moundWetTex = createSoilTexture({ wet: true });
    this.moundDryTex = this.moundDryMat.map;

    // Soft raised mound donut around center planting spot
    this.soilRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.12, 10, 22),
      this.moundDryMat
    );
    this.soilRim.rotation.x = Math.PI / 2;
    this.soilRim.position.y = 0.02;
    this.soilRim.scale.set(1.0, 1.0, 0.65);
    this.soilRim.receiveShadow = true;
    this.soilRim.castShadow = true;
    this.soilRim.userData = { interactive: 'soil' };
    this.moundGroup.add(this.soilRim);

    // Dark recessed center hole
    this.holeMat = new THREE.MeshStandardMaterial({ color: 0x2c170b, roughness: 1.0 });
    this.holeDisk = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20), this.holeMat);
    this.holeDisk.rotation.x = -Math.PI / 2;
    this.holeDisk.position.y = 0.015;
    this.holeDisk.userData = { interactive: 'soil' };
    this.moundGroup.add(this.holeDisk);

    // Rounded soil cover cap (rises smoothly over the seed once covered!)
    this.soilCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      this.moundDryMat
    );
    this.soilCap.scale.set(1.1, 0.36, 1.05);
    this.soilCap.position.y = 0.0;
    this.soilCap.receiveShadow = true;
    this.soilCap.castShadow = true;
    this.soilCap.userData = { interactive: 'soil' };
    this.soilCap.visible = false;
    this.moundGroup.add(this.soilCap);

    // Wet water puddle ripple ring
    this.waterRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 24),
      new THREE.MeshBasicMaterial({
        color: 0x93e5ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.waterRipple.rotation.x = -Math.PI / 2;
    this.waterRipple.position.y = 0.04;
    this.moundGroup.add(this.waterRipple);

    // Generous hit sphere for soil tapping
    const soilHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 0.35, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    soilHit.position.y = 0.08;
    soilHit.userData = { interactive: 'soil' };
    this.moundGroup.add(soilHit);

    this.scene.add(this.moundGroup);
  }

  _buildSeedProp() {
    // Little wooden tray dish holding the magical 3D seed on the left edge of the bed
    this.seedStandPos = new THREE.Vector3(-0.98, this.soilY + 0.14, 0.65);
    this.seedDish = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.06, 16),
      new THREE.MeshStandardMaterial({ color: 0xe6c89c, roughness: 0.7 })
    );
    this.seedDish.position.set(this.seedStandPos.x, this.soilY + 0.03, this.seedStandPos.z);
    this.seedDish.castShadow = true;
    this.seedDish.receiveShadow = true;
    this.seedDish.userData = { interactive: 'seed' };
    this.scene.add(this.seedDish);

    // Detailed teardrop magical 3D seed
    this.seedProp = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xc27d38, roughness: 0.42, emissive: 0x472606, emissiveIntensity: 0.2 })
    );
    body.scale.set(0.85, 1.32, 0.72);
    body.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.015, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0x7a4319, roughness: 0.6 })
    );
    stripe.scale.set(0.85, 1.2, 0.8);
    stripe.rotation.y = Math.PI / 2;

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowSpriteTexture('rgba(255, 240, 150, 1)', 'rgba(255, 200, 60, 0)'),
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(0.62, 0.62, 1);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData = { interactive: 'seed' };
    this.seedProp.add(halo, body, stripe, hit);
    this.seedProp.position.copy(this.seedStandPos);
    this.seedProp.rotation.z = -0.35;
    this.scene.add(this.seedProp);
  }

  _buildShovel() {
    this.shovelRestPos = new THREE.Vector3(-1.05, this.soilY + 0.14, -0.32);
    this.shovelGroup = new THREE.Group();

    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.042, 0.62, 10),
      new THREE.MeshStandardMaterial({ color: 0xd49b5a, roughness: 0.68 })
    );
    handle.position.y = 0.25;
    handle.castShadow = true;

    const grip = new THREE.Mesh(
      new THREE.TorusGeometry(0.065, 0.022, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.45 })
    );
    grip.position.y = 0.59;
    grip.castShadow = true;

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.65, roughness: 0.3 })
    );
    neck.position.y = -0.06;

    // Curved scoop blade
    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.09, 0.32, 12, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28, side: THREE.DoubleSide })
    );
    blade.position.set(0, -0.24, 0.04);
    blade.rotation.x = 0.2;
    blade.castShadow = true;

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 1.05, 0.45),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.15;
    hit.userData = { interactive: 'shovel' };

    this.shovelGroup.add(handle, grip, neck, blade, hit);
    this.shovelGroup.position.copy(this.shovelRestPos);
    this.shovelGroup.rotation.set(0.32, 0.28, -0.45);
    this.scene.add(this.shovelGroup);
  }

  _buildWateringCan() {
    this.canRestPos = new THREE.Vector3(1.12, this.soilY + 0.24, 0.52);
    this.canPourPos = new THREE.Vector3(0.68, this.soilY + 0.92, 0.18);
    this.canGroup = new THREE.Group();

    const enamelMat = new THREE.MeshStandardMaterial({ color: 0x2ec4b6, roughness: 0.28, metalness: 0.22 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.35, metalness: 0.45 });

    // Body cylinder
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.42, 18), enamelMat);
    body.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 8, 20), trimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.21;

    // Back handle
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.026, 8, 18, Math.PI * 1.15),
      trimMat
    );
    handle.position.set(0.22, 0.04, 0);
    handle.rotation.z = -Math.PI * 0.58;
    handle.castShadow = true;

    // Top carry arch
    const topArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.022, 8, 16, Math.PI),
      trimMat
    );
    topArch.position.y = 0.2;
    topArch.castShadow = true;

    // Tapered spout pointing left (-x)
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.058, 0.38, 10), enamelMat);
    spout.position.set(-0.3, 0.08, 0);
    spout.rotation.z = 0.95;
    spout.castShadow = true;

    // Sprinkler rose head
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.035, 0.07, 12), trimMat);
    rose.position.set(-0.46, 0.19, 0);
    rose.rotation.z = 0.95;
    rose.castShadow = true;

    this.spoutTip = new THREE.Object3D();
    this.spoutTip.position.set(-0.5, 0.21, 0);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(-0.08, 0.1, 0);
    hit.userData = { interactive: 'wateringCan' };

    this.canGroup.add(body, rim, handle, topArch, spout, rose, this.spoutTip, hit);
    this.canGroup.position.copy(this.canRestPos);
    this.canGroup.rotation.y = 0.32;
    this.scene.add(this.canGroup);
  }

  _buildWaterParticles() {
    const dropMat = new THREE.MeshStandardMaterial({
      color: 0x56ccf2,
      emissive: 0x25a9e0,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.88,
      roughness: 0.1,
    });
    const dropGeo = new THREE.SphereGeometry(0.032, 7, 6);
    dropGeo.scale(0.85, 1.45, 0.85);

    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      this.scene.add(m);
      this.waterDrops.push({ mesh: m, vel: new THREE.Vector3(), life: -1, maxLife: 0.65 });
    }
  }

  _buildDirtParticles() {
    const dirtGeo = new THREE.DodecahedronGeometry(0.042, 0);
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x6b4022, roughness: 0.95 });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(dirtGeo, dirtMat);
      m.visible = false;
      this.scene.add(m);
      this.dirtParticles.push({ mesh: m, vel: new THREE.Vector3(), life: -1, maxLife: 0.6 });
    }
  }

  _buildChallengeTray() {
    // 3D pickable props displayed on the soil bed rim for Level 1 (seed pick) and Level 12 (needs sorting)
    this.challengeGroup = new THREE.Group();
    this.challengeGroup.visible = false;
    this.challengeItems = [];
    this.scene.add(this.challengeGroup);
  }

  _buildTargetBeacon() {
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffe066,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.set(0, this.soilY + 0.07, 0.08);
    this.scene.add(this.beaconRing);
  }

  showChallengeItems(items = []) {
    // Clear existing
    while (this.challengeGroup.children.length > 0) {
      this.challengeGroup.remove(this.challengeGroup.children[0]);
    }
    this.challengeItems = [];
    if (!items.length) {
      this.challengeGroup.visible = false;
      return;
    }

    const arc6 = [
      [-1.06, -0.22],
      [1.06, -0.22],
      [-1.0, 0.44],
      [-0.35, 0.66],
      [0.35, 0.66],
      [1.0, 0.44],
    ];
    const spacingX = 0.94;

    items.forEach((item, idx) => {
      const g = new THREE.Group();
      // Pedestal disc
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.28, 0.06, 18),
        new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.5 })
      );
      disc.castShadow = true;
      disc.receiveShadow = true;
      disc.userData = { challengeId: item.id };
      g.add(disc);

      // Unique 3D object per id!
      const obj = this._makeChallengeMesh(item.meshType || item.id);
      obj.position.y = 0.24;
      obj.traverse((ch) => {
        if (ch.isMesh) ch.userData = { challengeId: item.id };
      });
      g.add(obj);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.22;
      hit.userData = { challengeId: item.id };
      g.add(hit);

      if (items.length === 6) {
        const [ax, az] = arc6[idx];
        g.position.set(ax, this.soilY + 0.04, az);
      } else {
        const startX = -((items.length - 1) * spacingX) / 2;
        g.position.set(startX + idx * spacingX, this.soilY + 0.04, 0.58);
      }
      g.userData = { id: item.id, obj, disc, baseY: this.soilY + 0.04, phase: idx * 1.1 };
      this.challengeGroup.add(g);
      this.challengeItems.push(g);
    });
    this.challengeGroup.visible = true;
  }

  _makeChallengeMesh(type) {
    const g = new THREE.Group();
    if (type === 'seed') {
      const s = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xc27d38, roughness: 0.42 })
      );
      s.scale.set(0.82, 1.28, 0.72);
      s.rotation.z = -0.3;
      g.add(s);
    } else if (type === 'seed_stripe') {
      const s = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.5 })
      );
      s.scale.set(1.0, 1.0, 0.62);
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.24, 0.145),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 })
      );
      stripe.position.y = -0.01;
      g.add(s, stripe);
    } else if (type === 'pebble') {
      const p = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.15, 0),
        new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 })
      );
      p.scale.set(1.2, 0.75, 1.0);
      g.add(p);
    } else if (type === 'button') {
      const b = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 0.06, 16),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
      );
      b.rotation.x = Math.PI / 2;
      g.add(b);
    } else if (type === 'candy') {
      const c = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.2 })
      );
      g.add(c);
      const wrap1 = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.14, 6),
        new THREE.MeshStandardMaterial({ color: 0xf9a8d4 })
      );
      wrap1.position.x = 0.16;
      wrap1.rotation.z = -Math.PI / 2;
      const wrap2 = wrap1.clone();
      wrap2.position.x = -0.16;
      wrap2.rotation.z = Math.PI / 2;
      g.add(wrap1, wrap2);
    } else if (type === 'water') {
      const drop = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.24, 12),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, emissive: 0x0284c7, emissiveIntensity: 0.3 })
      );
      drop.position.y = 0.08;
      const base = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15 })
      );
      base.position.y = -0.02;
      g.add(drop, base);
    } else if (type === 'sun') {
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 14, 12),
        new THREE.MeshBasicMaterial({ color: 0xffd43b })
      );
      g.add(sun);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 5), new THREE.MeshBasicMaterial({ color: 0xffbe0b }));
        r.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0);
        r.rotation.z = a - Math.PI / 2;
        g.add(r);
      }
    } else if (type === 'air') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x7dd3fc, emissiveIntensity: 0.35, roughness: 0.3 });
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14 - i * 0.03, 0.022, 8, 16, Math.PI * 1.4), mat);
        ring.position.y = (i - 1) * 0.08;
        ring.rotation.y = i * 0.9;
        g.add(ring);
      }
    } else if (type === 'warmth') {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.4 })
      );
      bulb.position.y = -0.06;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7 })
      );
      stem.position.y = 0.1;
      g.add(bulb, stem);
    } else if (type === 'toy') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.22, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.4 })
      );
      g.add(box);
    } else if (type === 'music') {
      const note = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b })
      );
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
      bar.position.set(0.07, 0.12, 0);
      g.add(note, bar);
    } else {
      const def = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14),
        new THREE.MeshStandardMaterial({ color: 0x60a5fa })
      );
      g.add(def);
    }
    return g;
  }

  markChallengeItem(id, status) {
    for (const item of this.challengeItems) {
      if (item.userData.id === id) {
        const col = status === 'correct' ? 0x4ade80 : status === 'wrong' ? 0xf87171 : 0xfff8e7;
        item.userData.disc.material.color.setHex(col);
      }
    }
  }

  spawnDirtBurst(count = 14) {
    let spawned = 0;
    for (const p of this.dirtParticles) {
      if (p.life <= 0 && spawned < count) {
        p.life = p.maxLife;
        p.mesh.position.set((Math.random() - 0.5) * 0.28, this.soilY + 0.1, 0.08 + (Math.random() - 0.5) * 0.25);
        p.vel.set((Math.random() - 0.5) * 1.4, 1.4 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4);
        p.mesh.visible = true;
        spawned++;
      }
    }
  }

  setToolsVisibility({ seed = false, shovel = false, wateringCan = false, mound = true } = {}) {
    this.seedDish.visible = seed;
    this.seedProp.visible = seed && this.state.seedStage !== 'covered';
    this.shovelGroup.visible = shovel;
    this.canGroup.visible = wateringCan;
    this.moundGroup.visible = mound;
  }

  resetPlantingState() {
    this.state.seedStage = 'idle';
    this.state.holeDepth = 0;
    this.state.coverAmount = 0;
    this.state.shovelAction = null;
    this.state.seedFlyProgress = -1;
    this.state.wateringActive = false;
    this.state.wateringTimer = 0;

    this.seedProp.position.copy(this.seedStandPos);
    this.seedProp.scale.setScalar(1);
    this.soilCap.visible = false;
    this.soilCap.scale.set(1.1, 0.05, 1.05);
    this.holeDisk.visible = false;
    this.soilRim.scale.set(1.0, 1.0, 0.45);
    this.markerFlag.visible = false;
    this.directionArrows.visible = false;
    this.waterDrops.forEach((d) => { d.life = 0; d.mesh.visible = false; });
    this.dirtParticles.forEach((p) => { p.life = 0; p.mesh.visible = false; });
    this.waterRipple.material.opacity = 0;
    this.canGroup.position.copy(this.canRestPos);
    this.canGroup.rotation.set(0, 0.32, 0);
    this.shovelGroup.position.copy(this.shovelRestPos);
    this.shovelGroup.rotation.set(0.32, 0.28, -0.45);
    this.setSoilWetness(0);
  }

  setSoilWetness(amount) {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    if (t > 0.35 && this.moundDryMat.map !== this.moundWetTex) {
      this.moundDryMat.map = this.moundWetTex;
      this.moundDryMat.needsUpdate = true;
    } else if (t <= 0.35 && this.moundDryMat.map !== this.moundDryTex) {
      this.moundDryMat.map = this.moundDryTex;
      this.moundDryMat.needsUpdate = true;
    }
    const shade = THREE.MathUtils.lerp(1.0, 0.72, t);
    this.moundDryMat.color.setRGB(shade, shade * 0.94, shade * 0.88);
    this.moundDryMat.roughness = THREE.MathUtils.lerp(0.96, 0.56, t);
  }

  triggerDig() {
    this.state.shovelAction = 'dig';
    this.state.shovelTimer = 0;
    this.holeDisk.visible = true;
    this.spawnDirtBurst(14);
  }

  triggerPlantSeed() {
    this.state.seedStage = 'planted';
    this.state.seedFlyProgress = 0;
  }

  triggerCoverSeed() {
    this.state.shovelAction = 'cover';
    this.state.shovelTimer = 0;
    this.soilCap.visible = true;
    this.spawnDirtBurst(12);
  }

  triggerWaterPour(duration = 2.6) {
    this.state.wateringActive = true;
    this.state.wateringTimer = duration;
  }

  setBeacon(target = null) {
    // target: 'seed' | 'soil' | 'shovel' | 'wateringCan' | null
    this.beaconTarget = target;
  }

  update(dt, elapsed) {
    // Gentle bobbing for clickable idle seed
    if (this.seedProp.visible && this.state.seedStage === 'idle') {
      this.seedProp.position.y = this.seedStandPos.y + Math.sin(elapsed * 3.1) * 0.045;
      this.seedProp.rotation.y += dt * 0.9;
    }

    // Seed arcing into the soil hole!
    if (this.state.seedFlyProgress >= 0 && this.state.seedFlyProgress < 1) {
      this.state.seedFlyProgress = Math.min(1, this.state.seedFlyProgress + dt * 1.65);
      const t = this.state.seedFlyProgress;
      const start = this.seedStandPos;
      const end = new THREE.Vector3(0, this.soilY + 0.04, 0.08);
      this.seedProp.position.lerpVectors(start, end, t);
      this.seedProp.position.y += Math.sin(t * Math.PI) * 0.85;
      this.seedProp.rotation.x += dt * 5;
      if (t >= 1) {
        this.seedProp.scale.setScalar(0.95);
        this.spawnDirtBurst(6);
      }
    }

    // Shovel dig & cover smooth scoop animation
    if (this.state.shovelAction) {
      this.state.shovelTimer += dt;
      const p = Math.min(1, this.state.shovelTimer / 1.05);
      if (this.state.shovelAction === 'dig') {
        const arc = Math.sin(p * Math.PI);
        this.shovelGroup.position.lerpVectors(
          this.shovelRestPos,
          new THREE.Vector3(0.18, this.soilY + 0.34, 0.14),
          arc
        );
        this.shovelGroup.rotation.z = THREE.MathUtils.lerp(-0.45, -1.05, arc);
        this.soilRim.scale.z = THREE.MathUtils.lerp(0.45, 0.95, p);
        this.state.holeDepth = Math.max(this.state.holeDepth, p);
      } else if (this.state.shovelAction === 'cover') {
        const arc = Math.sin(p * Math.PI);
        this.shovelGroup.position.lerpVectors(
          this.shovelRestPos,
          new THREE.Vector3(0.24, this.soilY + 0.42, 0.12),
          arc
        );
        this.shovelGroup.rotation.z = THREE.MathUtils.lerp(-0.45, -0.82, arc);
        this.soilCap.scale.y = THREE.MathUtils.lerp(0.05, 0.44, p);
        this.state.coverAmount = Math.max(this.state.coverAmount, p);
        if (p > 0.42) {
          this.seedProp.visible = false;
          this.state.seedStage = 'covered';
          this.holeDisk.visible = false;
        }
      }
      if (p >= 1) {
        this.state.shovelAction = null;
        this.shovelGroup.position.copy(this.shovelRestPos);
        this.shovelGroup.rotation.set(0.32, 0.28, -0.45);
      }
    }

    // Watering can smooth pour animation + live flowing water stream!
    if (this.state.wateringActive) {
      this.state.wateringTimer -= dt;
      this.canGroup.position.lerp(this.canPourPos, 1 - Math.exp(-dt * 5.2));
      this.canGroup.rotation.z = THREE.MathUtils.lerp(this.canGroup.rotation.z, 0.72, 1 - Math.exp(-dt * 6));
      this.canGroup.rotation.y = THREE.MathUtils.lerp(this.canGroup.rotation.y, 0.05, 1 - Math.exp(-dt * 5));

      // Emit stream of animated 3D water droplets from spout!
      const tipWorld = new THREE.Vector3();
      this.spoutTip.getWorldPosition(tipWorld);
      for (let k = 0; k < 2; k++) {
        const drop = this.waterDrops.find((d) => d.life <= 0);
        if (drop) {
          drop.life = drop.maxLife;
          drop.mesh.position.copy(tipWorld);
          drop.mesh.position.x += (Math.random() - 0.5) * 0.06;
          drop.mesh.position.z += (Math.random() - 0.5) * 0.06;
          drop.vel.set(-0.62 + (Math.random() - 0.5) * 0.28, -0.35 + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.25);
          drop.mesh.visible = true;
        }
      }
      // Expanding splash ripple on soil surface
      const rip = (elapsed * 2.2) % 1;
      this.waterRipple.scale.setScalar(0.5 + rip * 2.1);
      this.waterRipple.material.opacity = (1 - rip) * 0.75;

      if (this.state.wateringTimer <= 0) {
        this.state.wateringActive = false;
        this.waterRipple.material.opacity = 0;
      }
    } else if (this.canGroup.visible) {
      this.canGroup.position.lerp(this.canRestPos, 1 - Math.exp(-dt * 4.5));
      this.canGroup.rotation.z = THREE.MathUtils.lerp(this.canGroup.rotation.z, 0, 1 - Math.exp(-dt * 5));
      this.canGroup.rotation.y = THREE.MathUtils.lerp(this.canGroup.rotation.y, 0.32, 1 - Math.exp(-dt * 4));
      this.waterRipple.material.opacity = Math.max(0, this.waterRipple.material.opacity - dt * 2);
    }

    // Update water drops physics
    for (const d of this.waterDrops) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.vel.y -= 4.2 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y <= this.soilY + 0.02 || d.life <= 0) {
        d.life = 0;
        d.mesh.visible = false;
      }
    }

    // Update dirt particles physics
    for (const p of this.dirtParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= 5.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.z += dt * 5;
      if (p.mesh.position.y < this.soilY - 0.1 || p.life <= 0) {
        p.life = 0;
        p.mesh.visible = false;
      }
    }

    // Challenge items gentle hover
    if (this.challengeGroup.visible) {
      for (const c of this.challengeItems) {
        c.userData.obj.position.y = 0.24 + Math.sin(elapsed * 2.8 + c.userData.phase) * 0.04;
        c.userData.obj.rotation.y += dt * 0.9;
      }
    }

    // Floating bobbing on 3D directional arrows (Level 6)
    if (this.directionArrows.visible) {
      this.arrowDown.position.y = this.soilY - 0.34 - Math.abs(Math.sin(elapsed * 3.0)) * 0.1;
      this.arrowUp.position.y = this.soilY + 0.46 + Math.abs(Math.sin(elapsed * 3.0)) * 0.1;
    }

    // Pulsing guide ring underneath active objective prop
    if (this.beaconTarget) {
      const targetPos =
        this.beaconTarget === 'seed' ? this.seedStandPos :
        this.beaconTarget === 'shovel' ? this.shovelRestPos :
        this.beaconTarget === 'wateringCan' ? this.canRestPos :
        new THREE.Vector3(0, this.soilY, 0.08);
      this.beaconRing.position.set(targetPos.x, this.soilY + 0.08, targetPos.z);
      const pulse = 1 + Math.sin(elapsed * 5) * 0.18;
      this.beaconRing.scale.setScalar(pulse);
      this.beaconRing.material.opacity = 0.72 + Math.sin(elapsed * 5) * 0.2;
    } else {
      this.beaconRing.material.opacity = 0;
    }
  }
}
