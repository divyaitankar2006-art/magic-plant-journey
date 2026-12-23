import * as THREE from 'three';
import {
  createSoilPBR,
  createWoodPBR,
  createStonePBR,
  createSeedCoatTexture,
  createRoseFaceTexture,
  createGlowSpriteTexture,
  createTaperedTubeGeometry,
  fbm2D,
} from './textures.js';

/**
 * High-craft interactive 3D gardening tools & educational props:
 * - Seamless LatheGeometry vintage enamel & brass watering can with gooseneck spout & perforated rose head
 * - Sculpted forged-steel concave garden trowel with brass ferrule & turned hardwood handle
 * - Glazed terracotta saucer & realistic mottled kidney-bean seed (matching PlantSystem)
 * - Crumbling PBR loam mound with organic soil clods, pebbles, recessed planting hole & animated particles
 * - Realistic Level 1 Challenge Props: bean seed, striped sunflower seed, river-worn pebble, 4-hole sewn resin button
 */
export class InteractiveProps {
  constructor(scene, soilSurfaceY = 0.72) {
    this.scene = scene;
    this.soilY = soilSurfaceY;
    this.dirtParticles = [];
    this.waterDrops = [];
    this.highlightRings = [];

    this.state = {
      seedStage: 'idle',
      holeDepth: 0,
      coverAmount: 0,
      shovelAction: null,
      shovelTimer: 0,
      seedFlyProgress: -1,
      wateringActive: false,
      wateringTimer: 0,
    };

    this.beanPBR = createSeedCoatTexture('bean');
    this.sunflowerSeedPBR = createSeedCoatTexture('sunflower');
    this.woodPBR = createWoodPBR('#b37d4a', '#6b421f');
    this.stonePBR = createStonePBR('#8f8a82', '#62734e');
    this.soilDryPBR = createSoilPBR({ wet: false });
    this.soilWetPBR = createSoilPBR({ wet: true });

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
    // Carved cedar garden plant marker stake for Level 2
    this.markerFlag = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.woodPBR.map,
      bumpMap: this.woodPBR.bumpMap,
      bumpScale: 0.025,
      roughness: 0.76,
    });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.56, 8), woodMat);
    stick.position.y = 0.28;
    stick.castShadow = true;

    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.17, 0.028),
      new THREE.MeshStandardMaterial({ color: 0x3b8a47, roughness: 0.5 })
    );
    plaque.position.set(0.16, 0.47, 0);
    plaque.castShadow = true;

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.022, 0.036),
      woodMat
    );
    trim.position.set(0.16, 0.56, 0);

    const brassPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.85, roughness: 0.25 })
    );
    brassPin.position.set(0.02, 0.47, 0.022);

    this.markerFlag.add(stick, plaque, trim, brassPin);
    this.markerFlag.position.set(0.42, this.soilY, 0.16);
    this.markerFlag.visible = false;
    this.scene.add(this.markerFlag);

    // Sleek glowing 3D direction arrows (Roots DOWN, Shoot UP)
    this.directionArrows = new THREE.Group();
    const downMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.35 });
    const upMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.35, roughness: 0.35 });

    const makeArrow = (mat, flip) => {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.24, 12), mat);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 14), mat);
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
      map: this.soilDryPBR.map,
      bumpMap: this.soilDryPBR.bumpMap,
      bumpScale: 0.055,
      roughness: 0.96,
      metalness: 0.0,
    });

    // Organic sculpted soil rim around planting spot (slightly uneven via noise!)
    const rimGeo = new THREE.TorusGeometry(0.32, 0.125, 14, 30);
    const rp = rimGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const vx = rp.getX(i);
      const vy = rp.getY(i);
      const vz = rp.getZ(i);
      const n = fbm2D(vx * 5 + 3, vy * 5 + 9, 2);
      rp.setXYZ(i, vx * (0.94 + n * 0.14), vy * (0.94 + n * 0.14), vz * (0.85 + n * 0.25));
    }
    rimGeo.computeVertexNormals();
    this.soilRim = new THREE.Mesh(rimGeo, this.moundDryMat);
    this.soilRim.rotation.x = Math.PI / 2;
    this.soilRim.position.y = 0.02;
    this.soilRim.scale.set(1.0, 1.0, 0.65);
    this.soilRim.receiveShadow = true;
    this.soilRim.castShadow = true;
    this.soilRim.userData = { interactive: 'soil' };
    this.moundGroup.add(this.soilRim);

    // Scatter natural small soil clods & quartz pebbles around mound rim
    const pebMat = new THREE.MeshStandardMaterial({ map: this.stonePBR.map, bumpMap: this.stonePBR.bumpMap, bumpScale: 0.025, roughness: 0.86 });
    [
      [-0.42, 0.18, 0.042, false], [0.46, 0.12, 0.038, false],
      [-0.28, -0.36, 0.045, false], [0.34, -0.34, 0.035, true],
      [-0.56, -0.06, 0.03, true], [0.58, -0.14, 0.034, false],
      [0.12, 0.44, 0.032, false], [-0.18, 0.42, 0.028, true],
    ].forEach(([cx, cz, cr, isStone]) => {
      const clod = new THREE.Mesh(new THREE.SphereGeometry(cr, 8, 6), isStone ? pebMat : this.moundDryMat);
      clod.scale.set(1.2, 0.68, 0.95);
      clod.position.set(cx, 0.015, cz);
      clod.castShadow = true;
      clod.receiveShadow = true;
      this.moundGroup.add(clod);
    });

    // Dark recessed planting hole cavity
    this.holeMat = new THREE.MeshStandardMaterial({ color: 0x241309, roughness: 1.0 });
    this.holeDisk = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), this.holeMat);
    this.holeDisk.rotation.x = -Math.PI / 2;
    this.holeDisk.position.y = 0.015;
    this.holeDisk.userData = { interactive: 'soil' };
    this.moundGroup.add(this.holeDisk);

    // Rounded soil mound cover cap (rises smoothly over the seed once covered!)
    this.soilCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
      this.moundDryMat
    );
    this.soilCap.scale.set(1.1, 0.36, 1.05);
    this.soilCap.position.y = 0.0;
    this.soilCap.receiveShadow = true;
    this.soilCap.castShadow = true;
    this.soilCap.userData = { interactive: 'soil' };
    this.soilCap.visible = false;
    this.moundGroup.add(this.soilCap);

    // Delicate expanding splash ripple ring
    this.waterRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.23, 28),
      new THREE.MeshBasicMaterial({
        color: 0xa5e6ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.waterRipple.rotation.x = -Math.PI / 2;
    this.waterRipple.position.y = 0.04;
    this.moundGroup.add(this.waterRipple);

    const soilHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 0.35, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    soilHit.position.y = 0.08;
    soilHit.userData = { interactive: 'soil' };
    this.moundGroup.add(soilHit);

    this.scene.add(this.moundGroup);
  }

  _buildOrganicBeanSeedMesh(scale = 1.0) {
    const geo = new THREE.SphereGeometry(0.118 * scale, 22, 18);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const curveIndent = Math.sin((vy / scale) * 12) * 0.012 * scale;
      p.setXYZ(i, vx * 0.84 + curveIndent, vy * 1.24, vz * 0.68);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: this.beanPBR.map,
      bumpMap: this.beanPBR.bumpMap,
      bumpScale: 0.014,
      roughness: 0.38,
      metalness: 0.02,
    });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    return m;
  }

  _buildSeedProp() {
    this.seedStandPos = new THREE.Vector3(-0.98, this.soilY + 0.14, 0.65);

    // Smooth LatheGeometry glazed terracotta saucer with raised rim
    const dishProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.18, 0.0),
      new THREE.Vector2(0.24, 0.048),
      new THREE.Vector2(0.26, 0.068),
      new THREE.Vector2(0.238, 0.072),
      new THREE.Vector2(0.215, 0.052),
      new THREE.Vector2(0.16, 0.024),
      new THREE.Vector2(0.0, 0.022),
    ];
    this.seedDish = new THREE.Mesh(
      new THREE.LatheGeometry(dishProfile, 28),
      new THREE.MeshStandardMaterial({ color: 0xb86643, roughness: 0.48, metalness: 0.04 })
    );
    this.seedDish.position.set(this.seedStandPos.x, this.soilY + 0.005, this.seedStandPos.z);
    this.seedDish.castShadow = true;
    this.seedDish.receiveShadow = true;
    this.seedDish.userData = { interactive: 'seed' };
    this.scene.add(this.seedDish);

    // Detailed mottled kidney bean seed resting cleanly above saucer
    this.seedProp = new THREE.Group();
    const bean = this._buildOrganicBeanSeedMesh(1.0);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowSpriteTexture('rgba(255, 240, 165, 1)', 'rgba(255, 200, 60, 0)'),
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(0.55, 0.55, 1);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData = { interactive: 'seed' };
    this.seedProp.add(halo, bean, hit);
    this.seedProp.position.copy(this.seedStandPos);
    this.seedProp.rotation.z = -0.35;
    this.scene.add(this.seedProp);
  }

  /** Sculpted forged-steel concave garden trowel with brass ferrule & turned ash handle */
  _buildShovel() {
    this.shovelRestPos = new THREE.Vector3(-1.05, this.soilY + 0.14, -0.32);
    this.shovelGroup = new THREE.Group();

    const ashMat = new THREE.MeshStandardMaterial({
      map: this.woodPBR.map,
      bumpMap: this.woodPBR.bumpMap,
      bumpScale: 0.028,
      roughness: 0.45,
      metalness: 0.02,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6de,
      metalness: 0.85,
      roughness: 0.28,
      side: THREE.DoubleSide,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a442,
      metalness: 0.88,
      roughness: 0.24,
    });

    // Ergonomic turned wooden handle (LatheGeometry)
    const handleProfile = [
      new THREE.Vector2(0.0, 0.04),
      new THREE.Vector2(0.03, 0.04),
      new THREE.Vector2(0.034, 0.14),
      new THREE.Vector2(0.048, 0.28),
      new THREE.Vector2(0.052, 0.44),
      new THREE.Vector2(0.04, 0.56),
      new THREE.Vector2(0.0, 0.59),
    ];
    const handle = new THREE.Mesh(new THREE.LatheGeometry(handleProfile, 20), ashMat);
    handle.castShadow = true;

    // Brass hanging loop & cap at butt of handle
    const endLoop = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16), brassMat);
    endLoop.position.set(0, 0.6, 0);

    // Gleaming brass ferrule collar joining handle & steel tang
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.09, 16), brassMat);
    ferrule.position.y = 0.02;
    ferrule.castShadow = true;

    // Gently bent forged-steel tang neck
    const tangCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(0, -0.09, 0.01),
      new THREE.Vector3(0, -0.14, 0.045),
    ]);
    const neck = new THREE.Mesh(createTaperedTubeGeometry(tangCurve, 8, (t) => THREE.MathUtils.lerp(0.019, 0.015, t), 8), steelMat);
    neck.castShadow = true;

    // Sculpted concave pointed trowel scoop blade
    const bladeGeo = new THREE.PlaneGeometry(0.24, 0.38, 10, 14);
    bladeGeo.translate(0, -0.19, 0);
    const bp = bladeGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const y = bp.getY(i);
      const t = THREE.MathUtils.clamp(-y / 0.38, 0, 1); // 0=top shoulder, 1=tip
      // Broad shoulders tapering cleanly to a digging point
      const env = Math.pow(1 - Math.pow(t, 1.9), 0.55) * (0.65 + 0.38 * Math.sin(t * Math.PI * 0.65));
      const nx = x * env * 1.15;
      // Smooth concave dishing across width + slight scoop curve lengthwise
      const zDish = (nx * nx) * 3.8 + Math.sin(t * Math.PI) * 0.028;
      bp.setXYZ(i, nx, y, zDish);
    }
    bladeGeo.computeVertexNormals();
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.set(0, -0.12, 0.042);
    blade.rotation.x = 0.2;
    blade.castShadow = true;

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 1.05, 0.45),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.15;
    hit.userData = { interactive: 'shovel' };

    this.shovelGroup.add(handle, endLoop, ferrule, neck, blade, hit);
    this.shovelGroup.position.copy(this.shovelRestPos);
    this.shovelGroup.rotation.set(0.32, 0.28, -0.45);
    this.scene.add(this.shovelGroup);
  }

  /** Vintage seamless LatheGeometry enamel & brass garden watering can */
  _buildWateringCan() {
    this.canRestPos = new THREE.Vector3(1.12, this.soilY + 0.22, 0.52);
    this.canPourPos = new THREE.Vector3(0.68, this.soilY + 0.92, 0.18);
    this.canGroup = new THREE.Group();

    const enamelMat = new THREE.MeshPhysicalMaterial({
      color: 0x2c8c8a,
      roughness: 0.24,
      metalness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a442,
      metalness: 0.88,
      roughness: 0.22,
    });
    const roseFaceMat = new THREE.MeshStandardMaterial({
      map: createRoseFaceTexture(),
      metalness: 0.72,
      roughness: 0.34,
    });

    // Flared vintage body profile with subtle base skirt & rolled upper lip
    const bodyProfile = [
      new THREE.Vector2(0.0, -0.21),
      new THREE.Vector2(0.24, -0.21),
      new THREE.Vector2(0.25, -0.19),
      new THREE.Vector2(0.235, -0.16),
      new THREE.Vector2(0.215, 0.02),
      new THREE.Vector2(0.188, 0.19),
      new THREE.Vector2(0.205, 0.21),
      new THREE.Vector2(0.192, 0.22),
      new THREE.Vector2(0.175, 0.19),
      new THREE.Vector2(0.17, 0.12),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(bodyProfile, 30), enamelMat);
    body.castShadow = true;
    body.receiveShadow = true;

    // Brass decorative rolled lip & mid belly seam band
    const lipBand = new THREE.Mesh(new THREE.TorusGeometry(0.196, 0.015, 10, 28), brassMat);
    lipBand.rotation.x = Math.PI / 2;
    lipBand.position.y = 0.21;
    const midBand = new THREE.Mesh(new THREE.TorusGeometry(0.216, 0.01, 8, 28), brassMat);
    midBand.rotation.x = Math.PI / 2;
    midBand.position.y = 0.0;

    // Ergonomic curved rear brass handle
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.17, 0),
      new THREE.Vector3(0.36, 0.16, 0),
      new THREE.Vector3(0.41, -0.02, 0),
      new THREE.Vector3(0.23, -0.16, 0),
    ]);
    const handle = new THREE.Mesh(createTaperedTubeGeometry(handleCurve, 18, () => 0.019, 8), brassMat);
    handle.castShadow = true;

    // Arched brass top carry bail
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.20, 0.18),
      new THREE.Vector3(0.0, 0.38, 0.11),
      new THREE.Vector3(0.0, 0.42, 0),
      new THREE.Vector3(0.0, 0.38, -0.11),
      new THREE.Vector3(0.0, 0.20, -0.18),
    ]);
    const topArch = new THREE.Mesh(createTaperedTubeGeometry(archCurve, 20, () => 0.016, 8), brassMat);
    topArch.rotation.y = Math.PI / 2;
    topArch.castShadow = true;

    // Seamless curved gooseneck tapered spout pointing left (-x)
    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.19, -0.12, 0),
      new THREE.Vector3(-0.34, -0.02, 0),
      new THREE.Vector3(-0.44, 0.11, 0),
      new THREE.Vector3(-0.50, 0.20, 0),
    ]);
    const spout = new THREE.Mesh(createTaperedTubeGeometry(spoutCurve, 18, (t) => THREE.MathUtils.lerp(0.056, 0.026, t), 12), enamelMat);
    spout.castShadow = true;

    // Flared brass sprinkler rose head with perforated nozzle face
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.028, 0.075, 18), brassMat);
    rose.position.set(-0.525, 0.23, 0);
    rose.rotation.z = 0.72;
    rose.castShadow = true;

    const roseFace = new THREE.Mesh(new THREE.CircleGeometry(0.07, 18), roseFaceMat);
    roseFace.position.set(-0.552, 0.258, 0);
    roseFace.rotation.order = 'YXZ';
    roseFace.rotation.y = -Math.PI / 2;
    roseFace.rotation.x = -0.82;

    this.spoutTip = new THREE.Object3D();
    this.spoutTip.position.set(-0.56, 0.26, 0);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(-0.08, 0.1, 0);
    hit.userData = { interactive: 'wateringCan' };

    this.canGroup.add(body, lipBand, midBand, handle, topArch, spout, rose, roseFace, this.spoutTip, hit);
    this.canGroup.position.copy(this.canRestPos);
    this.canGroup.rotation.y = 0.32;
    this.scene.add(this.canGroup);
  }

  _buildWaterParticles() {
    const dropMat = new THREE.MeshPhysicalMaterial({
      color: 0x7fd8f7,
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.85,
      clearcoat: 1.0,
    });
    const dropGeo = new THREE.SphereGeometry(0.026, 8, 7);
    dropGeo.scale(0.82, 1.55, 0.82);

    for (let i = 0; i < 46; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      this.scene.add(m);
      this.waterDrops.push({ mesh: m, vel: new THREE.Vector3(), life: -1, maxLife: 0.65 });
    }
  }

  _buildDirtParticles() {
    const dirtGeo = new THREE.SphereGeometry(0.036, 7, 6);
    const dirtMat = new THREE.MeshStandardMaterial({
      map: this.soilDryPBR.map,
      roughness: 0.96,
    });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(dirtGeo, dirtMat);
      m.scale.set(1.2, 0.8, 0.9);
      m.visible = false;
      this.scene.add(m);
      this.dirtParticles.push({ mesh: m, vel: new THREE.Vector3(), life: -1, maxLife: 0.62 });
    }
  }

  _buildChallengeTray() {
    this.challengeGroup = new THREE.Group();
    this.challengeGroup.visible = false;
    this.challengeItems = [];
    this.scene.add(this.challengeGroup);
  }

  _buildTargetBeacon() {
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.34, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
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
      // Smooth ceramic display coaster pedestal
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.285, 0.055, 24),
        new THREE.MeshStandardMaterial({ color: 0xfaf6ec, roughness: 0.42 })
      );
      disc.castShadow = true;
      disc.receiveShadow = true;
      disc.userData = { challengeId: item.id };
      g.add(disc);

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
        g.position.set(ax, this.soilY + 0.035, az);
      } else {
        const startX = -((items.length - 1) * spacingX) / 2;
        g.position.set(startX + idx * spacingX, this.soilY + 0.035, 0.58);
      }
      g.userData = { id: item.id, obj, disc, baseY: this.soilY + 0.035, phase: idx * 1.1 };
      this.challengeGroup.add(g);
      this.challengeItems.push(g);
    });
    this.challengeGroup.visible = true;
  }

  _makeChallengeMesh(type) {
    const g = new THREE.Group();
    if (type === 'seed') {
      const bean = this._buildOrganicBeanSeedMesh(1.18);
      bean.rotation.z = -0.28;
      g.add(bean);
    } else if (type === 'seed_stripe') {
      // Realistic flattened teardrop striped sunflower seed hull
      const hullGeo = new THREE.SphereGeometry(0.14, 20, 16);
      const hp = hullGeo.attributes.position;
      for (let i = 0; i < hp.count; i++) {
        const x = hp.getX(i);
        const y = hp.getY(i);
        const z = hp.getZ(i);
        const t = THREE.MathUtils.clamp((y + 0.14) / 0.28, 0, 1); // 0=bottom rounded, 1=pointed tip
        const taper = THREE.MathUtils.lerp(1.05, 0.26, Math.pow(t, 1.4));
        hp.setXYZ(i, x * 0.65 * taper, y * 1.25, z * 0.36 * taper);
      }
      hullGeo.computeVertexNormals();
      const s = new THREE.Mesh(
        hullGeo,
        new THREE.MeshStandardMaterial({
          map: this.sunflowerSeedPBR.map,
          bumpMap: this.sunflowerSeedPBR.bumpMap,
          bumpScale: 0.015,
          roughness: 0.58,
        })
      );
      s.castShadow = true;
      g.add(s);
    } else if (type === 'pebble') {
      // Smooth river-worn mottled granite stone
      const geo = new THREE.SphereGeometry(0.15, 20, 16);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const n = fbm2D(vx * 8 + 4, vz * 8 + vy * 5, 3);
        const s = 0.8 + n * 0.36;
        p.setXYZ(i, vx * 1.2 * s, vy * 0.68 * s, vz * 0.96 * s);
      }
      geo.computeVertexNormals();
      const stone = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          map: this.stonePBR.map,
          bumpMap: this.stonePBR.bumpMap,
          bumpScale: 0.025,
          roughness: 0.72,
        })
      );
      stone.castShadow = true;
      g.add(stone);
    } else if (type === 'button') {
      // Sculpted glossy 4-hole red resin button with beveled lip & crossed thread stitches!
      const resinMat = new THREE.MeshPhysicalMaterial({
        color: 0xc92a2a,
        roughness: 0.2,
        clearcoat: 0.95,
        clearcoatRoughness: 0.14,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.042, 28), resinMat);
      base.rotation.x = Math.PI / 2;
      base.castShadow = true;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.02, 10, 28), resinMat);
      const holeMat = new THREE.MeshBasicMaterial({ color: 0x3b0c0c });
      for (const [hx, hy] of [[-0.04, -0.04], [0.04, -0.04], [-0.04, 0.04], [0.04, 0.04]]) {
        const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.05, 10), holeMat);
        hole.rotation.x = Math.PI / 2;
        hole.position.set(hx, hy, 0);
        g.add(hole);
      }
      // Subtle ivory crossed sewing thread
      const threadMat = new THREE.MeshStandardMaterial({ color: 0xf4ead5, roughness: 0.85 });
      for (const rot of [Math.PI / 4, -Math.PI / 4]) {
        const stitch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.115, 6), threadMat);
        stitch.rotation.z = rot;
        stitch.position.z = 0.025;
        g.add(stitch);
      }
      g.add(base, rim);
    } else if (type === 'candy') {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 14), new THREE.MeshPhysicalMaterial({ color: 0xec4899, roughness: 0.15, clearcoat: 1.0 }));
      const wrapMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.35, side: THREE.DoubleSide });
      const w1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 10), wrapMat);
      w1.position.x = 0.16; w1.rotation.z = -Math.PI / 2;
      const w2 = w1.clone(); w2.position.x = -0.16; w2.rotation.z = Math.PI / 2;
      g.add(c, w1, w2);
    } else if (type === 'water') {
      const dropProfile = [
        new THREE.Vector2(0.0, -0.13),
        new THREE.Vector2(0.085, -0.11),
        new THREE.Vector2(0.11, -0.02),
        new THREE.Vector2(0.075, 0.08),
        new THREE.Vector2(0.0, 0.18),
      ];
      const drop = new THREE.Mesh(
        new THREE.LatheGeometry(dropProfile, 22),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.9 })
      );
      g.add(drop);
    } else if (type === 'sun') {
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), new THREE.MeshBasicMaterial({ color: 0xffd43b }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: createGlowSpriteTexture('rgba(255, 240, 150, 1)', 'rgba(255, 195, 50, 0)'),
        transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      halo.scale.set(0.55, 0.55, 1);
      g.add(halo, sun);
    } else if (type === 'air') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.28, roughness: 0.3 });
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14 - i * 0.03, 0.02, 10, 20, Math.PI * 1.4), mat);
        ring.position.y = (i - 1) * 0.08;
        ring.rotation.y = i * 0.9;
        g.add(ring);
      }
    } else if (type === 'warmth') {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: 0xea580c, emissive: 0xc2410c, emissiveIntensity: 0.35, roughness: 0.25 }));
      bulb.position.y = -0.07;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.26, 14), new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, roughness: 0.12, transparent: true, opacity: 0.85 }));
      stem.position.y = 0.09;
      g.add(bulb, stem);
    } else if (type === 'toy') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.38 }));
      g.add(box);
    } else if (type === 'music') {
      const note = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.4, roughness: 0.3 }));
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 10), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.4, roughness: 0.3 }));
      bar.position.set(0.07, 0.12, 0);
      g.add(note, bar);
    } else {
      const def = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshStandardMaterial({ color: 0x60a5fa }));
      g.add(def);
    }
    return g;
  }

  markChallengeItem(id, status) {
    for (const item of this.challengeItems) {
      if (item.userData.id === id) {
        const col = status === 'correct' ? 0x4ade80 : status === 'wrong' ? 0xf87171 : 0xfaf6ec;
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
    const targetPBR = t > 0.35 ? this.soilWetPBR : this.soilDryPBR;
    if (this.moundDryMat.map !== targetPBR.map) {
      this.moundDryMat.map = targetPBR.map;
      this.moundDryMat.bumpMap = targetPBR.bumpMap;
      this.moundDryMat.needsUpdate = true;
    }
    const shade = THREE.MathUtils.lerp(1.0, 0.72, t);
    this.moundDryMat.color.setRGB(shade, shade * 0.94, shade * 0.88);
    this.moundDryMat.roughness = THREE.MathUtils.lerp(0.96, 0.5, t);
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
    this.beaconTarget = target;
  }

  update(dt, elapsed) {
    if (this.seedProp.visible && this.state.seedStage === 'idle') {
      this.seedProp.position.y = this.seedStandPos.y + Math.sin(elapsed * 3.1) * 0.04;
      this.seedProp.rotation.y += dt * 0.85;
    }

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

    if (this.state.wateringActive) {
      this.state.wateringTimer -= dt;
      this.canGroup.position.lerp(this.canPourPos, 1 - Math.exp(-dt * 5.2));
      this.canGroup.rotation.z = THREE.MathUtils.lerp(this.canGroup.rotation.z, 0.72, 1 - Math.exp(-dt * 6));
      this.canGroup.rotation.y = THREE.MathUtils.lerp(this.canGroup.rotation.y, 0.05, 1 - Math.exp(-dt * 5));

      const tipWorld = new THREE.Vector3();
      this.spoutTip.getWorldPosition(tipWorld);
      for (let k = 0; k < 2; k++) {
        const drop = this.waterDrops.find((d) => d.life <= 0);
        if (drop) {
          drop.life = drop.maxLife;
          drop.mesh.position.copy(tipWorld);
          drop.mesh.position.x += (Math.random() - 0.5) * 0.055;
          drop.mesh.position.z += (Math.random() - 0.5) * 0.055;
          drop.vel.set(-0.56 + (Math.random() - 0.5) * 0.26, -0.3 + (Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.22);
          drop.mesh.visible = true;
        }
      }
      const rip = (elapsed * 2.2) % 1;
      this.waterRipple.scale.setScalar(0.5 + rip * 2.1);
      this.waterRipple.material.opacity = (1 - rip) * 0.72;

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

    if (this.challengeGroup.visible) {
      for (const c of this.challengeItems) {
        c.userData.obj.position.y = 0.24 + Math.sin(elapsed * 2.6 + c.userData.phase) * 0.035;
        c.userData.obj.rotation.y += dt * 0.85;
      }
    }

    if (this.directionArrows.visible) {
      this.arrowDown.position.y = this.soilY - 0.34 - Math.abs(Math.sin(elapsed * 3.0)) * 0.1;
      this.arrowUp.position.y = this.soilY + 0.46 + Math.abs(Math.sin(elapsed * 3.0)) * 0.1;
    }

    if (this.beaconTarget) {
      const targetPos =
        this.beaconTarget === 'seed' ? this.seedStandPos :
        this.beaconTarget === 'shovel' ? this.shovelRestPos :
        this.beaconTarget === 'wateringCan' ? this.canRestPos :
        new THREE.Vector3(0, this.soilY, 0.08);
      this.beaconRing.position.set(targetPos.x, this.soilY + 0.08, targetPos.z);
      const pulse = 1 + Math.sin(elapsed * 5) * 0.16;
      this.beaconRing.scale.setScalar(pulse);
      this.beaconRing.material.opacity = 0.68 + Math.sin(elapsed * 5) * 0.2;
    } else {
      this.beaconRing.material.opacity = 0;
    }
  }
}
