import * as THREE from 'three';
import {
  createLeafPBR,
  createPetalPBR,
  createFlowerCenterPBR,
  createSeedCoatTexture,
  createGlowSpriteTexture,
  createTaperedTubeGeometry,
} from './textures.js';

export const PLANT_VARIANTS = {
  roseLotus: {
    name: 'Magic Blossom',
    petalOuterHex: '#e94885',
    petalInnerHex: '#ffa8ca',
    throatHex: '#fff0be',
    centerA: '#5f290a',
    centerB: '#d97706',
    stemColor: 0x3b8a3a,
    petalCount: 8,
    innerPetalCount: 6,
    petalLen: 0.48,
    petalWid: 0.27,
    openAngleOuter: 1.32,
    openAngleInner: 0.86,
    cupped: false,
    stamenCount: 14,
  },
  sunflower: {
    name: 'Golden Sunflower',
    petalOuterHex: '#e6a008',
    petalInnerHex: '#ffd84d',
    throatHex: '#92400e',
    centerA: '#2e1606',
    centerB: '#663414',
    stemColor: 0x458634,
    petalCount: 14,
    innerPetalCount: 12,
    petalLen: 0.52,
    petalWid: 0.16,
    openAngleOuter: 1.46,
    openAngleInner: 1.24,
    cupped: false,
    stamenCount: 18,
  },
  royalTulip: {
    name: 'Starlight Tulip',
    petalOuterHex: '#7c3aed',
    petalInnerHex: '#c4b5fd',
    throatHex: '#fef08a',
    centerA: '#4c1d95',
    centerB: '#eab308',
    stemColor: 0x358246,
    petalCount: 6,
    innerPetalCount: 6,
    petalLen: 0.54,
    petalWid: 0.29,
    openAngleOuter: 0.72,
    openAngleInner: 0.46,
    cupped: true,
    stamenCount: 6,
  },
  daisy: {
    name: 'Meadow Daisy',
    petalOuterHex: '#f8fafc',
    petalInnerHex: '#fffdf2',
    throatHex: '#fef3c7',
    centerA: '#92400e',
    centerB: '#f59e0b',
    stemColor: 0x448d3a,
    petalCount: 12,
    innerPetalCount: 10,
    petalLen: 0.45,
    petalWid: 0.145,
    openAngleOuter: 1.48,
    openAngleInner: 1.28,
    cupped: false,
    stamenCount: 10,
  },
  berryBlossom: {
    name: 'Coral Star-Bloom',
    petalOuterHex: '#ea553b',
    petalInnerHex: '#fba896',
    throatHex: '#fef08a',
    centerA: '#6b220c',
    centerB: '#f59e0b',
    stemColor: 0x2f823f,
    petalCount: 9,
    innerPetalCount: 7,
    petalLen: 0.5,
    petalWid: 0.23,
    openAngleOuter: 1.38,
    openAngleInner: 0.96,
    cupped: false,
    stamenCount: 12,
  },
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function seg(progress, start, end) {
  return clamp01((progress - start) / (end - start));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t) {
  const c1 = 1.65;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Sculpted organic serrated/veined curved 3D leaf geometry */
function createCurvedLeafGeometry(length = 0.58, width = 0.3, serrated = true) {
  const geo = new THREE.PlaneGeometry(width, length, 8, 14);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = clamp01(y / length);
    const edgeFactor = Math.abs(x) / Math.max(0.001, width * 0.5);
    // Natural ovate-lanceolate leaf outline with subtle serration near outer edge
    const serrate = serrated ? (1.0 + Math.sin(t * Math.PI * 10) * 0.045 * edgeFactor * Math.sin(t * Math.PI)) : 1.0;
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI) * serrate;
    const nx = x * env * 1.18;
    // Midrib trough + natural outward convex arch + gentle downward droop toward pointed tip
    const zCup = Math.abs(nx) * 0.28 - Math.pow(t, 1.75) * length * 0.26 + Math.sin(t * Math.PI) * 0.035;
    pos.setX(i, nx);
    pos.setZ(i, zCup);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Graceful cupped organic 3D flower petal geometry (optional tulip chalice cupping) */
function createCurvedPetalGeometry(length = 0.48, width = 0.26, cupped = false) {
  const geo = new THREE.PlaneGeometry(width, length, 7, 11);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = clamp01(y / length);
    const env = Math.sin(Math.pow(t, 0.6) * Math.PI) * (0.68 + 0.42 * Math.sin(t * Math.PI * 0.85));
    const nx = x * env;
    const xNorm = width > 0 ? Math.abs(x) / (width * 0.5) : 0;
    // Delicate natural longitudinal arch & silky cupped edge
    const cup = (cupped ? 0.34 : 0.16) * xNorm * xNorm * Math.sin(t * Math.PI);
    const zArch = Math.sin(t * Math.PI) * (cupped ? 0.14 : 0.095) - Math.pow(t, 2.3) * (cupped ? 0.04 : 0.095) + cup;
    pos.setX(i, nx);
    pos.setZ(i, zArch);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * SHOWPIECE 3D Continuous 9-Stage Botanical Plant Growth System.
 * progress ∈ [0.0, 1.0]:
 *   0.00 - 0.10 : 1. Seed (swells softly in damp soil)
 *   0.10 - 0.24 : 2. Root Development (coat cracks, tapered taproot, lateral roots & root hairs grow underground)
 *   0.24 - 0.34 : 3. Shoot Emerging (arched hypocotyl hook pushes gently through soil surface)
 *   0.34 - 0.44 : 4. Small Sprout (shoot straightens, plump cotyledon seed leaves unfold)
 *   0.44 - 0.56 : 5. Seedling (stem elongates, first true veined leaves unfold individually)
 *   0.56 - 0.70 : 6. Growing Plant (strong tapered ribbed stem, spiral true leaves uncurl one by one)
 *   0.70 - 0.80 : 7. Mature Plant (lush layered canopy, deep fibrous roots, upper collar leaves)
 *   0.80 - 0.88 : 8. Bud Formation (sculpted sepal-wrapped flower bud swells at apex)
 *   0.88 - 1.00 : 9. Flower Blooming (sepals peel back, layered veined petals bloom sequentially revealing stamens & pollen!)
 */
export class PlantSystem {
  constructor(scene, soilSurfaceY = 0.72) {
    this.scene = scene;
    this.soilSurfaceY = soilSurfaceY;
    this.seedDepthY = soilSurfaceY - 0.2; // 0.52 (clearly visible inside cutaway window!)

    this.rootGroup = new THREE.Group();
    this.rootGroup.position.set(0, 0, 0.04);
    this.scene.add(this.rootGroup);

    this.progress = 0.0;
    this.droopAmount = 0.0;
    this.currentVariantKey = 'roseLotus';
    this.leafPBR = createLeafPBR('#4ea843', '#276628');
    this.cotylPBR = createLeafPBR('#7ad052', '#428f32');
    this.seedPBR = createSeedCoatTexture('bean');

    this._buildSeedAndCoat();
    this._buildRoots();
    this._buildStemAndLeaves();
    this._buildAnatomyHitTargets();
    this._buildBloomParticles();
    this._buildFlower(this.currentVariantKey);
    this.setProgress(0);
  }

  _buildSeedAndCoat() {
    this.seedGroup = new THREE.Group();
    this.seedGroup.position.set(0, this.seedDepthY, 0.0);

    const coatMat = new THREE.MeshStandardMaterial({
      map: this.seedPBR.map,
      bumpMap: this.seedPBR.bumpMap,
      bumpScale: 0.015,
      roughness: 0.42,
      metalness: 0.02,
    });

    // Sculpted kidney/bean seed coat split into two natural halves
    const shapeGeo = (phiStart) => {
      const g = new THREE.SphereGeometry(0.118, 20, 16, phiStart, Math.PI);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        // Subtle organic bean curve indent on one side
        const curveIndent = Math.sin(vy * 12) * 0.012;
        p.setXYZ(i, vx * 0.84 + curveIndent, vy * 1.24, vz * 0.68);
      }
      g.computeVertexNormals();
      return g;
    };

    this.seedLeft = new THREE.Mesh(shapeGeo(0), coatMat);
    this.seedLeft.castShadow = true;
    this.seedRight = new THREE.Mesh(shapeGeo(Math.PI), coatMat);
    this.seedRight.castShadow = true;

    // Pale creamy dicot embryo revealed smoothly when coat splits during root development
    this.seedInner = new THREE.Mesh(
      new THREE.SphereGeometry(0.092, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4ead0, roughness: 0.68 })
    );
    this.seedInner.scale.set(0.78, 1.18, 0.6);

    this.seedGroup.add(this.seedInner, this.seedLeft, this.seedRight);
    this.seedGroup.rotation.z = -0.28;
    this.rootGroup.add(this.seedGroup);
  }

  _buildRoots() {
    this.rootsContainer = new THREE.Group();
    this.rootMat = new THREE.MeshStandardMaterial({
      color: 0xe6d6b4,
      emissive: 0x3b2a12,
      emissiveIntensity: 0.16,
      roughness: 0.82,
    });
    this.hairRootMat = new THREE.MeshStandardMaterial({
      color: 0xf2e8cf,
      emissive: 0x3b2a12,
      emissiveIntensity: 0.14,
      roughness: 0.9,
    });

    this.rootBranches = [];
    const definitions = [
      // Tapered primary taproot
      {
        start: 0.10, end: 0.48, rBase: 0.044, rTip: 0.008, hair: false,
        pts: [
          [0, this.seedDepthY - 0.05, 0.0],
          [0.032, this.seedDepthY - 0.17, 0.015],
          [-0.034, this.seedDepthY - 0.31, 0.022],
          [0.012, 0.065, 0.012],
        ],
      },
      // Major upper lateral roots
      {
        start: 0.16, end: 0.46, rBase: 0.024, rTip: 0.005, hair: false,
        pts: [
          [0.016, this.seedDepthY - 0.14, 0.01],
          [-0.18, this.seedDepthY - 0.2, 0.02],
          [-0.38, this.seedDepthY - 0.28, 0.012],
          [-0.56, this.seedDepthY - 0.37, 0.01],
        ],
      },
      {
        start: 0.18, end: 0.49, rBase: 0.024, rTip: 0.005, hair: false,
        pts: [
          [0.018, this.seedDepthY - 0.15, 0.01],
          [0.21, this.seedDepthY - 0.19, 0.02],
          [0.41, this.seedDepthY - 0.27, 0.012],
          [0.6, this.seedDepthY - 0.38, 0.01],
        ],
      },
      // Mid-depth lateral branches
      {
        start: 0.26, end: 0.62, rBase: 0.019, rTip: 0.004, hair: false,
        pts: [
          [-0.012, this.seedDepthY - 0.26, 0.018],
          [-0.2, this.seedDepthY - 0.33, 0.02],
          [-0.37, 0.11, 0.015],
          [-0.52, 0.075, 0.01],
        ],
      },
      {
        start: 0.28, end: 0.64, rBase: 0.019, rTip: 0.004, hair: false,
        pts: [
          [-0.01, this.seedDepthY - 0.28, 0.018],
          [0.19, this.seedDepthY - 0.35, 0.02],
          [0.39, 0.105, 0.015],
          [0.54, 0.07, 0.01],
        ],
      },
      // Fine tertiary & root-hair filaments for authentic botanical network
      {
        start: 0.34, end: 0.72, rBase: 0.013, rTip: 0.003, hair: true,
        pts: [
          [-0.22, this.seedDepthY - 0.22, 0.02],
          [-0.32, this.seedDepthY - 0.34, 0.024],
          [-0.38, 0.12, 0.018],
        ],
      },
      {
        start: 0.36, end: 0.74, rBase: 0.013, rTip: 0.003, hair: true,
        pts: [
          [0.24, this.seedDepthY - 0.21, 0.02],
          [0.34, this.seedDepthY - 0.34, 0.024],
          [0.42, 0.12, 0.018],
        ],
      },
      {
        start: 0.44, end: 0.80, rBase: 0.01, rTip: 0.0025, hair: true,
        pts: [
          [-0.41, this.seedDepthY - 0.3, 0.014],
          [-0.6, this.seedDepthY - 0.37, 0.014],
          [-0.78, this.seedDepthY - 0.42, 0.01],
        ],
      },
      {
        start: 0.46, end: 0.82, rBase: 0.01, rTip: 0.0025, hair: true,
        pts: [
          [0.43, this.seedDepthY - 0.29, 0.014],
          [0.62, this.seedDepthY - 0.36, 0.014],
          [0.8, this.seedDepthY - 0.41, 0.01],
        ],
      },
      {
        start: 0.50, end: 0.84, rBase: 0.009, rTip: 0.0025, hair: true,
        pts: [
          [-0.18, this.seedDepthY - 0.32, 0.02],
          [-0.14, 0.11, 0.02],
          [-0.18, 0.06, 0.016],
        ],
      },
      {
        start: 0.52, end: 0.85, rBase: 0.009, rTip: 0.0025, hair: true,
        pts: [
          [0.18, this.seedDepthY - 0.34, 0.02],
          [0.15, 0.11, 0.02],
          [0.2, 0.06, 0.016],
        ],
      },
    ];

    definitions.forEach((def) => {
      const curve = new THREE.CatmullRomCurve3(def.pts.map((p) => new THREE.Vector3(...p)));
      const geo = createTaperedTubeGeometry(curve, 22, (t) => THREE.MathUtils.lerp(def.rBase, def.rTip, Math.pow(t, 0.85)), 7);
      const mesh = new THREE.Mesh(geo, def.hair ? this.hairRootMat : this.rootMat);
      this.rootBranches.push({ mesh, geo, indexCount: geo.index.count, start: def.start, end: def.end });
      this.rootsContainer.add(mesh);
    });

    this.rootGroup.add(this.rootsContainer);
  }

  _buildStemAndLeaves() {
    this.shootPivot = new THREE.Group();
    this.shootPivot.position.set(0, this.seedDepthY, 0);
    this.rootGroup.add(this.shootPivot);

    const maxStemHeight = 2.12;
    this.maxStemHeight = maxStemHeight;
    this.stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.045, 0.44, 0.022),
      new THREE.Vector3(0.055, 1.0, -0.02),
      new THREE.Vector3(-0.025, 1.58, 0.015),
      new THREE.Vector3(0, maxStemHeight, 0),
    ]);

    // Natural smoothly tapered curved botanical stem!
    this.stemGeo = createTaperedTubeGeometry(
      this.stemCurve,
      52,
      (t) => THREE.MathUtils.lerp(0.068, 0.032, Math.pow(t, 0.88)),
      12
    );
    this.stemTotalIndices = this.stemGeo.index.count;
    this.stemMat = new THREE.MeshStandardMaterial({
      color: PLANT_VARIANTS[this.currentVariantKey].stemColor,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.stemMesh = new THREE.Mesh(this.stemGeo, this.stemMat);
    this.stemMesh.castShadow = true;
    this.stemMesh.receiveShadow = true;
    this.shootPivot.add(this.stemMesh);

    // Arched emerging hypocotyl hook shown gently during Stage 3 (Shoot Emerging)!
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.14, 0),
      new THREE.Vector3(-0.02, 0.28, 0.01),
      new THREE.Vector3(0.05, 0.34, 0.015),
      new THREE.Vector3(0.09, 0.27, 0.01),
    ]);
    this.hookMesh = new THREE.Mesh(
      createTaperedTubeGeometry(hookCurve, 14, (t) => THREE.MathUtils.lerp(0.036, 0.022, t), 8),
      new THREE.MeshStandardMaterial({ color: 0x97dc5f, roughness: 0.55 })
    );
    this.hookMesh.castShadow = true;
    this.hookMesh.visible = false;
    this.shootPivot.add(this.hookMesh);

    // Smooth rounded meristem growth tip capping the active end of the stem so no flat cut ever shows!
    this.stemTipBud = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x76c94d, roughness: 0.55 })
    );
    this.shootPivot.add(this.stemTipBud);

    // Plump glossy rounded cotyledons (seed leaves at Stage 4: Small Sprout)
    this.cotyledons = [];
    const cotylGeo = createCurvedLeafGeometry(0.32, 0.24, false);
    const cotylMat = new THREE.MeshStandardMaterial({
      map: this.cotylPBR.map,
      bumpMap: this.cotylPBR.bumpMap,
      bumpScale: 0.016,
      side: THREE.DoubleSide,
      roughness: 0.5,
    });
    [
      { yaw: 0.06, start: 0.34, end: 0.45, t: 0.23 },
      { yaw: Math.PI - 0.06, start: 0.36, end: 0.47, t: 0.23 },
    ].forEach((cfg) => {
      const holder = new THREE.Group();
      const mesh = new THREE.Mesh(cotylGeo, cotylMat);
      mesh.castShadow = true;
      holder.add(mesh);
      holder.rotation.y = cfg.yaw;
      this.cotyledons.push({ holder, mesh, ...cfg });
      this.shootPivot.add(holder);
    });

    // Individual true leaves unfolding smoothly along spiral phyllotaxis!
    this.trueLeaves = [];
    const leafMat = new THREE.MeshStandardMaterial({
      map: this.leafPBR.map,
      bumpMap: this.leafPBR.bumpMap,
      bumpScale: 0.025,
      side: THREE.DoubleSide,
      roughness: 0.48,
      metalness: 0.02,
    });
    const nodeCollarMat = new THREE.MeshStandardMaterial({ color: 0x3b7a32, roughness: 0.65 });

    const leafSpecs = [
      // Stage 5: Seedling (first true pair)
      { t: 0.35, yaw: Math.PI * 0.42, len: 0.54, wid: 0.31, start: 0.44, end: 0.56, targetTilt: 1.06 },
      { t: 0.37, yaw: -Math.PI * 0.58, len: 0.52, wid: 0.30, start: 0.47, end: 0.58, targetTilt: 1.1 },
      // Stage 6: Growing Plant (lush staggered mid-leaves)
      { t: 0.52, yaw: Math.PI * 0.05, len: 0.68, wid: 0.36, start: 0.55, end: 0.67, targetTilt: 0.98 },
      { t: 0.55, yaw: Math.PI * 0.98, len: 0.66, wid: 0.35, start: 0.58, end: 0.70, targetTilt: 1.02 },
      // Stage 7: Mature Plant (dense upper leaves & collar foliage)
      { t: 0.69, yaw: Math.PI * 0.62, len: 0.60, wid: 0.32, start: 0.65, end: 0.77, targetTilt: 0.92 },
      { t: 0.72, yaw: -Math.PI * 0.34, len: 0.58, wid: 0.31, start: 0.68, end: 0.79, targetTilt: 0.95 },
      { t: 0.83, yaw: Math.PI * 0.22, len: 0.46, wid: 0.25, start: 0.73, end: 0.83, targetTilt: 0.88 },
      { t: 0.85, yaw: -Math.PI * 0.76, len: 0.44, wid: 0.24, start: 0.75, end: 0.85, targetTilt: 0.91 },
    ];

    leafSpecs.forEach((spec, idx) => {
      const node = new THREE.Group();
      // Subtle swollen botanical node collar where petiole meets stem
      const collar = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), nodeCollarMat);
      collar.scale.set(1.0, 0.72, 1.0);
      node.add(collar);

      // Curved natural petiole stalk
      const petCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.08, 0.02),
        new THREE.Vector3(0, 0.16, 0.01),
      ]);
      const petiole = new THREE.Mesh(
        createTaperedTubeGeometry(petCurve, 6, (t) => THREE.MathUtils.lerp(0.02, 0.012, t), 6),
        this.stemMat
      );
      petiole.castShadow = true;

      const leafMesh = new THREE.Mesh(createCurvedLeafGeometry(spec.len, spec.wid, true), leafMat);
      leafMesh.position.set(0, 0.13, 0.01);
      leafMesh.castShadow = true;
      leafMesh.receiveShadow = true;

      const hinge = new THREE.Group();
      hinge.add(petiole, leafMesh);
      node.add(hinge);
      node.rotation.y = spec.yaw;
      this.trueLeaves.push({ node, hinge, leafMesh, phase: idx * 0.85, ...spec });
      this.shootPivot.add(node);
    });
  }

  _buildFlower(variantKey) {
    if (this.flowerHead) {
      this.shootPivot.remove(this.flowerHead);
    }
    this.currentVariantKey = variantKey;
    const v = PLANT_VARIANTS[variantKey] || PLANT_VARIANTS.roseLotus;
    this.stemMat.color.setHex(v.stemColor);

    this.flowerHead = new THREE.Group();
    this.flowerFace = new THREE.Group();
    this.flowerFace.rotation.x = 0.44;
    this.flowerHead.add(this.flowerFace);

    // Sculpted chalice receptacle
    const receptacle = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.055, 0.16, 14), this.stemMat);
    receptacle.position.y = 0.02;
    this.flowerFace.add(receptacle);

    // Tapered green sepals cradling bud before curling gracefully outward & downward
    this.sepals = [];
    const sepalGeo = createCurvedLeafGeometry(0.32, 0.125, false);
    const sepalMat = new THREE.MeshStandardMaterial({
      color: 0x358237,
      bumpMap: this.leafPBR.bumpMap,
      bumpScale: 0.018,
      side: THREE.DoubleSide,
      roughness: 0.62,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = a;
      const sm = new THREE.Mesh(sepalGeo, sepalMat);
      sm.position.set(0, 0.035, 0.082);
      pivot.add(sm);
      this.sepals.push({ pivot, sm, idx: i });
      this.flowerFace.add(pivot);
    }

    // Textured Fibonacci floret center disk with velvet bump map
    const centerPBR = createFlowerCenterPBR(v.centerA, v.centerB);
    this.flowerCenter = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 22, 16),
      new THREE.MeshStandardMaterial({
        map: centerPBR.map,
        bumpMap: centerPBR.bumpMap,
        bumpScale: 0.028,
        roughness: 0.72,
      })
    );
    this.flowerCenter.scale.set(1.0, 0.5, 1.0);
    this.flowerCenter.position.y = 0.12;
    this.flowerFace.add(this.flowerCenter);

    // Delicate ring of curved stamens & golden pollen anthers surrounding the center disk!
    this.stamens = new THREE.Group();
    const filMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.55 });
    const antherMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.25, roughness: 0.78 });
    for (let i = 0; i < v.stamenCount; i++) {
      const a = (i / v.stamenCount) * Math.PI * 2;
      const rad = 0.145;
      const fCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * rad * 0.72, 0.12, Math.sin(a) * rad * 0.72),
        new THREE.Vector3(Math.cos(a) * rad * 0.95, 0.21, Math.sin(a) * rad * 0.95),
        new THREE.Vector3(Math.cos(a) * rad * 1.12, 0.24, Math.sin(a) * rad * 1.12),
      ]);
      const filament = new THREE.Mesh(createTaperedTubeGeometry(fCurve, 5, () => 0.006, 4), filMat);
      const anther = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), antherMat);
      anther.scale.set(1.3, 0.75, 0.75);
      anther.position.copy(fCurve.getPoint(1));
      anther.rotation.y = -a;
      this.stamens.add(filament, anther);
    }
    this.flowerFace.add(this.stamens);

    // Outer & inner layered petals with silky veined gradient textures + subtle clearcoat sheen
    this.outerPetals = [];
    this.innerPetals = [];
    const pGeoOuter = createCurvedPetalGeometry(v.petalLen, v.petalWid, v.cupped);
    const pGeoInner = createCurvedPetalGeometry(v.petalLen * 0.82, v.petalWid * 0.88, v.cupped);
    const outerPBR = createPetalPBR(v.petalOuterHex, v.petalInnerHex, v.throatHex);
    const innerPBR = createPetalPBR(v.petalInnerHex, v.petalOuterHex, v.throatHex);

    const matOuter = new THREE.MeshStandardMaterial({
      map: outerPBR.map,
      bumpMap: outerPBR.bumpMap,
      bumpScale: 0.015,
      emissive: new THREE.Color(v.petalOuterHex),
      emissiveIntensity: 0.08,
      side: THREE.DoubleSide,
      roughness: 0.44,
      metalness: 0.02,
    });
    const matInner = new THREE.MeshStandardMaterial({
      map: innerPBR.map,
      bumpMap: innerPBR.bumpMap,
      bumpScale: 0.014,
      emissive: new THREE.Color(v.petalInnerHex),
      emissiveIntensity: 0.1,
      side: THREE.DoubleSide,
      roughness: 0.42,
      metalness: 0.02,
    });

    for (let i = 0; i < v.petalCount; i++) {
      const a = (i / v.petalCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(pGeoOuter, matOuter);
      mesh.position.set(0, 0.085, 0.085);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      this.outerPetals.push({ pivot, mesh, idx: i, targetOpen: v.openAngleOuter });
      this.flowerFace.add(pivot);
    }

    for (let i = 0; i < v.innerPetalCount; i++) {
      const a = (i / v.innerPetalCount) * Math.PI * 2 + Math.PI / v.innerPetalCount;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(pGeoInner, matInner);
      mesh.position.set(0, 0.11, 0.068);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      this.innerPetals.push({ pivot, mesh, idx: i, targetOpen: v.openAngleInner });
      this.flowerFace.add(pivot);
    }

    // Subtle luminous golden morning backlit aura
    this.bloomGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowSpriteTexture('rgba(255, 244, 185, 1)', 'rgba(255, 185, 150, 0)'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bloomGlow.position.set(0, 0.25, 0);
    this.bloomGlow.scale.set(1.55, 1.55, 1);
    this.flowerFace.add(this.bloomGlow);

    this.shootPivot.add(this.flowerHead);

    // Keep anatomy hit target synchronized across variant rebuilds
    if (!this.hitTargets) this.hitTargets = {};
    const flowerHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    flowerHit.position.set(0, 0.2, 0.05);
    flowerHit.userData = { anatomyPart: 'flower' };
    this.flowerHead.add(flowerHit);
    this.hitTargets.flower = flowerHit;

    if (this.pollenParticles) {
      this.setProgress(this.progress);
    }
  }

  _buildAnatomyHitTargets() {
    this.hitTargets = {};
    const makeHit = (part, radius, parent, pos) => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 12, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      mesh.position.copy(pos);
      mesh.userData = { anatomyPart: part };
      parent.add(mesh);
      this.hitTargets[part] = mesh;
    };

    makeHit('seed', 0.28, this.seedGroup, new THREE.Vector3(0, 0, 0));
    makeHit('roots', 0.56, this.rootsContainer, new THREE.Vector3(0, this.seedDepthY - 0.26, 0.08));
    makeHit('shoot', 0.34, this.shootPivot, new THREE.Vector3(0, 0.38, 0.05));
    makeHit('stem', 0.36, this.shootPivot, new THREE.Vector3(0, 0.92, 0.05));
    makeHit('leaves', 0.66, this.shootPivot, new THREE.Vector3(0.0, 1.25, 0.08));
  }

  _buildBloomParticles() {
    const count = 32;
    const arr = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.1 + Math.random() * 0.48;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = Math.random() * 0.35;
      arr[i * 3 + 2] = Math.sin(a) * r;
      vel.push({ a, r, s: 0.38 + Math.random() * 0.65, ph: Math.random() * Math.PI * 2 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.pollenParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.095,
        map: createGlowSpriteTexture('rgba(255, 240, 120, 1)', 'rgba(255, 210, 60, 0)'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.pollenParticles.userData = { vel };
    this.shootPivot.add(this.pollenParticles);
  }

  setVariant(variantKey) {
    if (PLANT_VARIANTS[variantKey] && variantKey !== this.currentVariantKey) {
      this._buildFlower(variantKey);
    }
  }

  setVisible(visible) {
    this.rootGroup.visible = visible;
  }

  setDroop(amount) {
    this.droopAmount = clamp01(amount);
  }

  getAnatomyWorldPosition(part) {
    const target = this.hitTargets[part];
    const v = new THREE.Vector3();
    if (target) {
      target.getWorldPosition(v);
      return v;
    }
    return this.getFlowerWorldPosition();
  }

  getFlowerWorldPosition() {
    const v = new THREE.Vector3();
    this.flowerHead.getWorldPosition(v);
    return v;
  }

  /** Clear 9-stage educational growth labels matching the continuous 3D botanical transformation */
  getCurrentStageLabel() {
    const p = this.progress;
    if (p < 0.10) return 'Seed';
    if (p < 0.24) return 'Root Development';
    if (p < 0.34) return 'Shoot Emerging';
    if (p < 0.44) return 'Small Sprout';
    if (p < 0.56) return 'Seedling';
    if (p < 0.70) return 'Growing Plant';
    if (p < 0.80) return 'Mature Plant';
    if (p < 0.88) return 'Bud Formation';
    return 'Flowering Plant';
  }

  /** Smooth continuous 9-stage growth update [0..1] with zero popping or sudden swaps */
  setProgress(rawProgress) {
    const p = clamp01(rawProgress);
    this.progress = p;

    // 1. Seed swells with moisture, coat parts cleanly exposing embryo
    const swell = easeOutCubic(seg(p, 0.0, 0.12));
    const split = easeOutCubic(seg(p, 0.10, 0.28));
    const fadeSeed = 1 - seg(p, 0.62, 0.90) * 0.38;
    this.seedGroup.scale.setScalar((0.92 + swell * 0.28) * fadeSeed);
    this.seedLeft.position.x = -split * 0.052;
    this.seedLeft.rotation.z = split * 0.32;
    this.seedRight.position.x = split * 0.052;
    this.seedRight.rotation.z = -split * 0.32;
    this.seedInner.visible = split > 0.04;

    // 2. Underground taproot, lateral roots & delicate root hairs draw smoothly!
    for (const rb of this.rootBranches) {
      const rp = easeOutCubic(seg(p, rb.start, rb.end));
      const count = Math.floor((rb.indexCount * rp) / 3) * 3;
      rb.geo.setDrawRange(0, count);
      rb.mesh.visible = count > 0;
    }

    // 3. Shoot emerging arched hypocotyl hook peeks out of soil before straightening into stem!
    const hookAmt = seg(p, 0.22, 0.31) * (1 - seg(p, 0.33, 0.42));
    this.hookMesh.visible = hookAmt > 0.02;
    this.hookMesh.scale.setScalar(Math.max(0.01, easeOutCubic(seg(p, 0.22, 0.31))));
    this.hookMesh.rotation.z = THREE.MathUtils.lerp(0.25, 0.0, seg(p, 0.24, 0.38));

    // Smooth continuous tapered stem growth
    const stemT = easeInOutCubic(seg(p, 0.18, 0.84));
    const drawCount = Math.floor((this.stemTotalIndices * stemT) / 3) * 3;
    this.stemGeo.setDrawRange(0, drawCount);
    this.stemMesh.visible = drawCount > 0;

    // Rounded meristem tip caps active stem apex cleanly
    const apexPt = this.stemCurve.getPoint(Math.max(0.01, stemT));
    this.stemTipBud.position.copy(apexPt);
    this.stemTipBud.visible = p >= 0.18 && p < 0.78;
    const tipRadius = THREE.MathUtils.lerp(0.068, 0.032, Math.pow(stemT, 0.88)) * 0.86;
    this.stemTipBud.scale.setScalar(tipRadius / 0.042);

    // Keep anatomy hit targets synchronized with active stem height
    if (this.hitTargets?.stem) {
      this.hitTargets.stem.position.copy(this.stemCurve.getPoint(Math.max(0.05, stemT * 0.55)));
    }
    if (this.hitTargets?.shoot) {
      this.hitTargets.shoot.position.copy(this.stemCurve.getPoint(Math.min(0.26, Math.max(0.08, stemT * 0.9))));
    }

    // 4. Plump cotyledons emerge & open gently above soil (Small Sprout)
    for (const c of this.cotyledons) {
      const pt = this.stemCurve.getPoint(Math.min(c.t, Math.max(0.05, stemT)));
      c.holder.position.copy(pt);
      const cp = easeOutBack(seg(p, c.start, c.end));
      c.holder.visible = p >= c.start - 0.01 && stemT >= c.t * 0.8;
      const retire = 1 - seg(p, 0.82, 1.0) * 0.34;
      c.holder.scale.setScalar(Math.max(0.001, cp * retire));
      c.mesh.rotation.x = THREE.MathUtils.lerp(0.14, 1.15, clamp01(cp));
    }

    // 5–7. True leaves uncurl individually in natural spiral phyllotaxis!
    for (const lf of this.trueLeaves) {
      const pt = this.stemCurve.getPoint(Math.min(lf.t, Math.max(0.05, stemT)));
      lf.node.position.copy(pt);
      const lp = seg(p, lf.start, lf.end);
      const lpEased = easeOutBack(lp);
      lf.node.visible = lp > 0.005 && stemT >= lf.t * 0.9;
      lf.node.scale.setScalar(Math.max(0.001, lpEased));
      const unfold = easeOutCubic(lp);
      const droopExtra = this.droopAmount * 0.55;
      lf.hinge.rotation.x = THREE.MathUtils.lerp(0.08, lf.targetTilt + droopExtra, unfold);
      lf.leafMesh.rotation.z = THREE.MathUtils.lerp(0.32, 0.0, unfold);
    }

    // 8–9. Bud Formation -> Sepals peel back -> Petals bloom one by one revealing stamens!
    if (this.flowerHead) {
      this.flowerHead.position.copy(apexPt);
      const budScale = easeOutBack(seg(p, 0.74, 0.86));
      this.flowerHead.visible = p >= 0.74;
      this.flowerHead.scale.setScalar(Math.max(0.001, budScale * (1 + seg(p, 0.88, 1.0) * 0.16)));

      // Sepals clasp tightly around the swelling bud, then gracefully curl downward
      const sepalOpen = easeOutCubic(seg(p, 0.84, 0.94));
      for (const s of this.sepals) {
        const sLag = (s.idx / this.sepals.length) * 0.025;
        const local = easeOutCubic(seg(p, 0.83 + sLag, 0.94 + sLag));
        s.pivot.rotation.x = THREE.MathUtils.lerp(0.14, 2.08, local);
      }

      // Floret center & golden stamens swell softly as petals open
      const bloomOverall = seg(p, 0.86, 1.0);
      this.flowerCenter.scale.set(
        THREE.MathUtils.lerp(0.45, 1.08, easeOutCubic(bloomOverall)),
        THREE.MathUtils.lerp(0.36, 0.52, easeOutCubic(bloomOverall)),
        THREE.MathUtils.lerp(0.45, 1.08, easeOutCubic(bloomOverall))
      );
      if (this.stamens) {
        this.stamens.visible = bloomOverall > 0.18;
        this.stamens.scale.setScalar(Math.max(0.01, easeOutBack(seg(p, 0.89, 0.99))));
      }

      // Outer petals unfold one by one in a graceful wave
      const oLen = this.outerPetals.length;
      this.outerPetals.forEach((ptl, idx) => {
        const start = 0.855 + (idx / oLen) * 0.068;
        const open = easeOutBack(seg(p, start, Math.min(1.0, start + 0.09)));
        ptl.pivot.rotation.x = THREE.MathUtils.lerp(0.14, ptl.targetOpen, clamp01(open));
        ptl.mesh.scale.setScalar(0.62 + clamp01(open) * 0.38);
      });

      // Inner petals open slightly afterward, gently cupped around the stamens
      const iLen = this.innerPetals.length;
      this.innerPetals.forEach((ptl, idx) => {
        const start = 0.885 + (idx / iLen) * 0.055;
        const open = easeOutBack(seg(p, start, Math.min(1.0, start + 0.085)));
        ptl.pivot.rotation.x = THREE.MathUtils.lerp(0.08, ptl.targetOpen, clamp01(open));
        ptl.mesh.scale.setScalar(0.55 + clamp01(open) * 0.45);
      });

      // Gentle sunlit bloom glow & drifting golden pollen shimmer
      const glowAmt = easeOutCubic(seg(p, 0.90, 1.0));
      this.bloomGlow.material.opacity = glowAmt * 0.48;
      if (this.pollenParticles) {
        this.pollenParticles.position.copy(apexPt);
        this.pollenParticles.material.opacity = glowAmt * 0.82;
      }
      // Subtle warning-free reference to keep lint clean
      void sepalOpen;
    }
  }

  update(dt, elapsed) {
    // Organic breeze sway proportional to plant height (plus gentle droop tilt if thirsty)
    const swayAmp = 0.018 + this.progress * 0.048;
    this.shootPivot.rotation.z = Math.sin(elapsed * 1.38) * swayAmp + this.droopAmount * 0.34;
    this.shootPivot.rotation.x = Math.cos(elapsed * 1.0) * swayAmp * 0.52 + this.droopAmount * 0.14;

    if (this.progress > 0.88 && this.pollenParticles) {
      const pos = this.pollenParticles.geometry.attributes.position.array;
      const vel = this.pollenParticles.userData.vel;
      for (let i = 0; i < vel.length; i++) {
        const v = vel[i];
        const a = v.a + elapsed * v.s;
        pos[i * 3] = Math.cos(a) * v.r;
        pos[i * 3 + 1] = 0.14 + ((elapsed * 0.28 + v.ph) % 0.68);
        pos[i * 3 + 2] = Math.sin(a) * v.r;
      }
      this.pollenParticles.geometry.attributes.position.needsUpdate = true;
    }

    for (const lf of this.trueLeaves) {
      if (lf.node.visible) {
        lf.node.rotation.z = Math.sin(elapsed * 1.95 + lf.phase) * 0.036;
      }
    }
  }
}
