import * as THREE from 'three';
import { createLeafTexture, createFlowerCenterTexture, createGlowSpriteTexture } from './textures.js';

export const PLANT_VARIANTS = {
  roseLotus: {
    name: 'Magic Blossom',
    petalOuter: 0xff5e97,
    petalInner: 0xffa6c9,
    centerA: '#6b330e',
    centerB: '#ffb703',
    stemColor: 0x3ea642,
    petalCount: 8,
    innerPetalCount: 6,
    petalLen: 0.46,
    petalWid: 0.25,
  },
  sunflower: {
    name: 'Golden Sunflower',
    petalOuter: 0xffbe0b,
    petalInner: 0xffe066,
    centerA: '#3d1e07',
    centerB: '#7a4319',
    stemColor: 0x4b9e39,
    petalCount: 12,
    innerPetalCount: 10,
    petalLen: 0.48,
    petalWid: 0.16,
  },
  royalTulip: {
    name: 'Starlight Tulip',
    petalOuter: 0x9b5de5,
    petalInner: 0xd8b4fe,
    centerA: '#5b21b6',
    centerB: '#ffd166',
    stemColor: 0x38a350,
    petalCount: 6,
    innerPetalCount: 6,
    petalLen: 0.5,
    petalWid: 0.27,
  },
  daisy: {
    name: 'Meadow Daisy',
    petalOuter: 0xffffff,
    petalInner: 0xfff5d6,
    centerA: '#b45309',
    centerB: '#facc15',
    stemColor: 0x4db848,
    petalCount: 10,
    innerPetalCount: 8,
    petalLen: 0.44,
    petalWid: 0.15,
  },
  berryBlossom: {
    name: 'Coral Star-Bloom',
    petalOuter: 0xff6b4a,
    petalInner: 0xffb4a2,
    centerA: '#78290f',
    centerB: '#ffde59',
    stemColor: 0x2f9e44,
    petalCount: 9,
    innerPetalCount: 7,
    petalLen: 0.48,
    petalWid: 0.22,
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

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Builds a curved 3D leaf geometry with natural arch so leaves look lush and sculpted */
function createCurvedLeafGeometry(length = 0.56, width = 0.28) {
  const geo = new THREE.PlaneGeometry(width, length, 6, 10);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = clamp01(y / length); // clamp prevents Math.pow(-eps, frac) => NaN!
    // Tapered organic leaf silhouette
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const nx = x * env * 1.15;
    // Slight midrib cup + gentle downward droop toward tip
    const zCup = Math.abs(nx) * 0.24 - Math.pow(t, 1.8) * length * 0.24;
    pos.setX(i, nx);
    pos.setZ(i, zCup);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Builds a graceful curved 3D flower petal geometry */
function createCurvedPetalGeometry(length = 0.46, width = 0.24) {
  const geo = new THREE.PlaneGeometry(width, length, 5, 8);
  geo.translate(0, length / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = clamp01(y / length); // clamp prevents Math.pow(-eps, frac) => NaN!
    const env = Math.sin(Math.pow(t, 0.62) * Math.PI) * (0.72 + 0.35 * t);
    const nx = x * env;
    const z = Math.sin(t * Math.PI) * 0.08 - Math.pow(t, 2.2) * 0.09 + Math.abs(nx) * 0.14;
    pos.setX(i, nx);
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * THE SHOWPIECE 3D Continuous Plant Growth Animation System.
 * progress ∈ [0.0, 1.0]:
 *   0.00 - 0.12 : Seed inside soil (swells with water)
 *   0.12 - 0.28 : Germination (seed coat opens slightly, taproot + lateral roots grow underground, tiny hook forms)
 *   0.28 - 0.42 : Sprout (shoot pushes through soil surface, cotyledon seed leaves unfold!)
 *   0.42 - 0.58 : Seedling (stem elongates, first true leaves unfold individually!)
 *   0.58 - 0.78 : Mature Plant (strong tall stem, lush layered leaves, deep root network)
 *   0.78 - 0.88 : Flower Bud forms & swells inside sepals
 *   0.88 - 1.00 : Flowering Plant blooms petal by petal with golden pollen shimmer!
 */
export class PlantSystem {
  constructor(scene, soilSurfaceY = 0.72) {
    this.scene = scene;
    this.soilSurfaceY = soilSurfaceY;
    this.seedDepthY = soilSurfaceY - 0.2; // 0.52 (visible right inside cutaway window!)

    this.rootGroup = new THREE.Group();
    this.rootGroup.position.set(0, 0, 0.035); // slightly proud of cutaway wall
    this.scene.add(this.rootGroup);

    this.progress = 0.0;
    this.droopAmount = 0.0; // used in Detective Level 13!
    this.currentVariantKey = 'roseLotus';
    this.leafTex = createLeafTexture('#5bd04e', '#2d8a32');
    this.cotylTex = createLeafTexture('#8de85c', '#4dad3d');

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

    const coatMat = new THREE.MeshStandardMaterial({ color: 0xb97a3d, roughness: 0.55 });
    const halfGeoL = new THREE.SphereGeometry(0.115, 14, 12, 0, Math.PI);
    halfGeoL.scale(0.85, 1.25, 0.7);
    this.seedLeft = new THREE.Mesh(halfGeoL, coatMat);
    this.seedLeft.castShadow = true;

    const halfGeoR = new THREE.SphereGeometry(0.115, 14, 12, Math.PI, Math.PI);
    halfGeoR.scale(0.85, 1.25, 0.7);
    this.seedRight = new THREE.Mesh(halfGeoR, coatMat);
    this.seedRight.castShadow = true;

    // Soft pale inner embryo visible as coat splits during germination
    this.seedInner = new THREE.Mesh(
      new THREE.SphereGeometry(0.088, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd0, roughness: 0.7 })
    );
    this.seedInner.scale.set(0.8, 1.2, 0.65);

    this.seedGroup.add(this.seedInner, this.seedLeft, this.seedRight);
    this.seedGroup.rotation.z = -0.3;
    this.rootGroup.add(this.seedGroup);
  }

  _buildRoots() {
    this.rootsContainer = new THREE.Group();
    this.rootMat = new THREE.MeshStandardMaterial({
      color: 0xf0e1be,
      emissive: 0x3b2c12,
      emissiveIntensity: 0.14,
      roughness: 0.78,
    });

    this.rootBranches = [];
    const definitions = [
      // Main taproot
      {
        start: 0.12,
        end: 0.55,
        radius: 0.036,
        pts: [
          [0, this.seedDepthY - 0.06, 0.0],
          [0.03, this.seedDepthY - 0.19, 0.015],
          [-0.03, this.seedDepthY - 0.34, 0.02],
          [0.01, 0.07, 0.01],
        ],
      },
      // Lateral roots branching gracefully left & right in cutaway view
      {
        start: 0.19,
        end: 0.52,
        radius: 0.021,
        pts: [
          [0.015, this.seedDepthY - 0.15, 0.01],
          [-0.18, this.seedDepthY - 0.21, 0.02],
          [-0.36, this.seedDepthY - 0.29, 0.01],
          [-0.49, this.seedDepthY - 0.37, 0.01],
        ],
      },
      {
        start: 0.22,
        end: 0.56,
        radius: 0.022,
        pts: [
          [0.02, this.seedDepthY - 0.16, 0.01],
          [0.2, this.seedDepthY - 0.2, 0.02],
          [0.39, this.seedDepthY - 0.28, 0.01],
          [0.54, this.seedDepthY - 0.38, 0.01],
        ],
      },
      {
        start: 0.34,
        end: 0.68,
        radius: 0.018,
        pts: [
          [-0.01, this.seedDepthY - 0.27, 0.018],
          [-0.19, this.seedDepthY - 0.33, 0.02],
          [-0.34, 0.11, 0.015],
          [-0.45, 0.08, 0.01],
        ],
      },
      {
        start: 0.38,
        end: 0.72,
        radius: 0.018,
        pts: [
          [-0.01, this.seedDepthY - 0.29, 0.018],
          [0.18, this.seedDepthY - 0.36, 0.02],
          [0.36, 0.11, 0.015],
          [0.48, 0.07, 0.01],
        ],
      },
      {
        start: 0.45,
        end: 0.78,
        radius: 0.014,
        pts: [
          [-0.22, this.seedDepthY - 0.23, 0.02],
          [-0.3, this.seedDepthY - 0.34, 0.025],
          [-0.34, 0.14, 0.02],
        ],
      },
      {
        start: 0.48,
        end: 0.80,
        radius: 0.014,
        pts: [
          [0.24, this.seedDepthY - 0.23, 0.02],
          [0.32, this.seedDepthY - 0.35, 0.025],
          [0.39, 0.13, 0.02],
        ],
      },
      // Tiny secondary hair roots
      {
        start: 0.56,
        end: 0.84,
        radius: 0.011,
        pts: [
          [-0.4, this.seedDepthY - 0.32, 0.015],
          [-0.58, this.seedDepthY - 0.38, 0.015],
          [-0.72, this.seedDepthY - 0.42, 0.01],
        ],
      },
      {
        start: 0.58,
        end: 0.86,
        radius: 0.011,
        pts: [
          [0.42, this.seedDepthY - 0.32, 0.015],
          [0.62, this.seedDepthY - 0.37, 0.015],
          [0.75, this.seedDepthY - 0.41, 0.01],
        ],
      },
    ];

    definitions.forEach((def) => {
      const curve = new THREE.CatmullRomCurve3(def.pts.map((p) => new THREE.Vector3(...p)));
      const geo = new THREE.TubeGeometry(curve, 22, def.radius, 7, false);
      const mesh = new THREE.Mesh(geo, this.rootMat);
      this.rootBranches.push({ mesh, geo, indexCount: geo.index.count, start: def.start, end: def.end });
      this.rootsContainer.add(mesh);
    });

    this.rootGroup.add(this.rootsContainer);
  }

  _buildStemAndLeaves() {
    this.shootPivot = new THREE.Group();
    this.shootPivot.position.set(0, this.seedDepthY, 0);
    this.rootGroup.add(this.shootPivot);

    // Main curved stem that gradually draws upward smoothly using setDrawRange (no popping!)
    const maxStemHeight = 2.08;
    this.maxStemHeight = maxStemHeight;
    this.stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.04, 0.42, 0.02),
      new THREE.Vector3(0.05, 0.98, -0.02),
      new THREE.Vector3(-0.02, 1.56, 0.015),
      new THREE.Vector3(0, maxStemHeight, 0),
    ]);
    this.stemGeo = new THREE.TubeGeometry(this.stemCurve, 44, 0.058, 10, false);
    this.stemTotalIndices = this.stemGeo.index.count;
    this.stemMat = new THREE.MeshStandardMaterial({
      color: PLANT_VARIANTS[this.currentVariantKey].stemColor,
      roughness: 0.65,
    });
    this.stemMesh = new THREE.Mesh(this.stemGeo, this.stemMat);
    this.stemMesh.castShadow = true;
    this.stemMesh.receiveShadow = true;
    this.shootPivot.add(this.stemMesh);

    // Plump rounded cotyledons (first seed leaves at Sprout stage!)
    this.cotyledons = [];
    const cotylGeo = createCurvedLeafGeometry(0.32, 0.24);
    const cotylMat = new THREE.MeshStandardMaterial({
      map: this.cotylTex,
      side: THREE.DoubleSide,
      roughness: 0.6,
    });
    [
      { yaw: 0.05, start: 0.34, end: 0.46, t: 0.24 },
      { yaw: Math.PI - 0.05, start: 0.36, end: 0.48, t: 0.24 },
    ].forEach((cfg) => {
      const holder = new THREE.Group();
      const mesh = new THREE.Mesh(cotylGeo, cotylMat);
      mesh.castShadow = true;
      holder.add(mesh);
      holder.rotation.y = cfg.yaw;
      this.cotyledons.push({ holder, mesh, ...cfg });
      this.shootPivot.add(holder);
    });

    // True leaves unfolding INDIVIDUALLY along the stem in spiral phyllotaxis!
    this.trueLeaves = [];
    const leafMat = new THREE.MeshStandardMaterial({
      map: this.leafTex,
      side: THREE.DoubleSide,
      roughness: 0.56,
    });
    const leafSpecs = [
      // First true pair (Seedling)
      { t: 0.36, yaw: Math.PI * 0.42, len: 0.52, wid: 0.30, start: 0.44, end: 0.58, targetTilt: 1.05 },
      { t: 0.38, yaw: -Math.PI * 0.58, len: 0.50, wid: 0.29, start: 0.47, end: 0.60, targetTilt: 1.08 },
      // Second pair (growing taller)
      { t: 0.54, yaw: Math.PI * 0.05, len: 0.64, wid: 0.34, start: 0.56, end: 0.70, targetTilt: 0.96 },
      { t: 0.56, yaw: Math.PI * 0.98, len: 0.62, wid: 0.33, start: 0.59, end: 0.73, targetTilt: 1.02 },
      // Third lush pair (Mature plant!)
      { t: 0.71, yaw: Math.PI * 0.62, len: 0.58, wid: 0.31, start: 0.66, end: 0.79, targetTilt: 0.92 },
      { t: 0.73, yaw: -Math.PI * 0.34, len: 0.56, wid: 0.30, start: 0.69, end: 0.81, targetTilt: 0.94 },
      // Upper collar leaves below flower bud
      { t: 0.84, yaw: Math.PI * 0.22, len: 0.44, wid: 0.23, start: 0.73, end: 0.84, targetTilt: 0.88 },
      { t: 0.85, yaw: -Math.PI * 0.76, len: 0.42, wid: 0.22, start: 0.75, end: 0.86, targetTilt: 0.90 },
    ];

    leafSpecs.forEach((spec, idx) => {
      const node = new THREE.Group();
      const petiole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.022, 0.14, 6),
        this.stemMat
      );
      petiole.position.y = 0.07;
      const leafMesh = new THREE.Mesh(createCurvedLeafGeometry(spec.len, spec.wid), leafMat);
      leafMesh.position.y = 0.11;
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
    // Gentle upward face tilted slightly toward viewer so flower beauty shines!
    this.flowerFace = new THREE.Group();
    this.flowerFace.rotation.x = 0.42;
    this.flowerHead.add(this.flowerFace);

    // Receptacle & green sepals protecting the bud
    const receptacle = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      this.stemMat
    );
    receptacle.scale.set(1.1, 0.85, 1.1);
    this.flowerFace.add(receptacle);

    this.sepals = [];
    const sepalGeo = createCurvedLeafGeometry(0.28, 0.11);
    const sepalMat = new THREE.MeshStandardMaterial({ color: 0x3b9c3e, side: THREE.DoubleSide, roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = a;
      const sm = new THREE.Mesh(sepalGeo, sepalMat);
      sm.position.set(0, 0.02, 0.07);
      pivot.add(sm);
      this.sepals.push({ pivot, sm, idx: i });
      this.flowerFace.add(pivot);
    }

    // Swelling golden center dome (pollen/stamen disk)
    this.flowerCenter = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 18, 14),
      new THREE.MeshStandardMaterial({
        map: createFlowerCenterTexture(v.centerA, v.centerB),
        roughness: 0.65,
      })
    );
    this.flowerCenter.scale.set(1.0, 0.52, 1.0);
    this.flowerCenter.position.y = 0.12;
    this.flowerFace.add(this.flowerCenter);

    // Outer & inner layered petals unfolding one by one!
    this.outerPetals = [];
    this.innerPetals = [];
    const pGeoOuter = createCurvedPetalGeometry(v.petalLen, v.petalWid);
    const pGeoInner = createCurvedPetalGeometry(v.petalLen * 0.78, v.petalWid * 0.86);
    const matOuter = new THREE.MeshStandardMaterial({
      color: v.petalOuter,
      emissive: v.petalOuter,
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide,
      roughness: 0.45,
    });
    const matInner = new THREE.MeshStandardMaterial({
      color: v.petalInner,
      emissive: v.petalInner,
      emissiveIntensity: 0.18,
      side: THREE.DoubleSide,
      roughness: 0.42,
    });

    for (let i = 0; i < v.petalCount; i++) {
      const a = (i / v.petalCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(pGeoOuter, matOuter);
      mesh.position.set(0, 0.08, 0.075);
      mesh.castShadow = true;
      pivot.add(mesh);
      this.outerPetals.push({ pivot, mesh, idx: i });
      this.flowerFace.add(pivot);
    }

    for (let i = 0; i < v.innerPetalCount; i++) {
      const a = (i / v.innerPetalCount) * Math.PI * 2 + Math.PI / v.innerPetalCount;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      pivot.rotation.y = a;
      const mesh = new THREE.Mesh(pGeoInner, matInner);
      mesh.position.set(0, 0.105, 0.058);
      mesh.castShadow = true;
      pivot.add(mesh);
      this.innerPetals.push({ pivot, mesh, idx: i });
      this.flowerFace.add(pivot);
    }

    // Soft bloom aura sprite
    this.bloomGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowSpriteTexture('rgba(255, 240, 175, 1)', 'rgba(255, 160, 200, 0)'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.bloomGlow.position.set(0, 0.25, 0);
    this.bloomGlow.scale.set(1.65, 1.65, 1);
    this.flowerFace.add(this.bloomGlow);

    this.shootPivot.add(this.flowerHead);
    // Keep the clickable 'flower' hit target attached whenever the variant rebuilds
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
    // Invisible generous touch-friendly hit spheres for 3D Anatomy clicking levels!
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
    const count = 34;
    const arr = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.08 + Math.random() * 0.45;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = Math.random() * 0.3;
      arr[i * 3 + 2] = Math.sin(a) * r;
      vel.push({ a, r, s: 0.4 + Math.random() * 0.7, ph: Math.random() * Math.PI * 2 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.pollenParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.12,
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

  getCurrentStageLabel() {
    const p = this.progress;
    if (p < 0.12) return 'Seed';
    if (p < 0.28) return 'Germination';
    if (p < 0.42) return 'Sprout';
    if (p < 0.58) return 'Seedling';
    if (p < 0.78) return 'Mature Plant';
    if (p < 0.88) return 'Flower Bud';
    return 'Flowering Plant';
  }

  /** Sets continuous plant growth state [0..1] smoothly with zero sudden model swaps */
  setProgress(rawProgress) {
    const p = clamp01(rawProgress);
    this.progress = p;

    // 1. Seed hydration swelling + gentle coat split during germination
    const swell = easeOutCubic(seg(p, 0.0, 0.14));
    const split = easeOutCubic(seg(p, 0.12, 0.30));
    const fadeSeed = 1 - seg(p, 0.65, 0.90) * 0.4;
    this.seedGroup.scale.setScalar((0.92 + swell * 0.28) * fadeSeed);
    this.seedLeft.position.x = -split * 0.048;
    this.seedLeft.rotation.z = split * 0.28;
    this.seedRight.position.x = split * 0.048;
    this.seedRight.rotation.z = -split * 0.28;
    this.seedInner.visible = split > 0.05;

    // 2. Underground roots draw smoothly outward & downward!
    for (const rb of this.rootBranches) {
      const rp = easeOutCubic(seg(p, rb.start, rb.end));
      const count = Math.floor((rb.indexCount * rp) / 3) * 3;
      rb.geo.setDrawRange(0, count);
      rb.mesh.visible = count > 0;
    }

    // 3. Stem rises continuously upward through soil surface!
    const stemT = easeOutCubic(seg(p, 0.18, 0.85));
    // First 0.12 of curve stays underground between seed (0.52) and surface (0.72)
    const drawCount = Math.floor((this.stemTotalIndices * stemT) / 3) * 3;
    this.stemGeo.setDrawRange(0, drawCount);
    this.stemMesh.visible = drawCount > 0;

    // Keep anatomy hit targets aligned with actual stem height
    if (this.hitTargets?.stem) {
      const midPt = this.stemCurve.getPoint(Math.max(0.05, stemT * 0.55));
      this.hitTargets.stem.position.copy(midPt);
    }
    if (this.hitTargets?.shoot) {
      const shootPt = this.stemCurve.getPoint(Math.min(0.28, Math.max(0.08, stemT * 0.9)));
      this.hitTargets.shoot.position.copy(shootPt);
    }

    // 4. Cotyledons emerge right above soil and unfold softly
    for (const c of this.cotyledons) {
      const pt = this.stemCurve.getPoint(Math.min(c.t, stemT));
      c.holder.position.copy(pt);
      const cp = easeOutBack(seg(p, c.start, c.end));
      c.holder.visible = p >= c.start - 0.01 && stemT >= c.t * 0.85;
      const shrinkBack = 1 - seg(p, 0.82, 1.0) * 0.3;
      c.holder.scale.setScalar(Math.max(0.001, cp * shrinkBack));
      // Unfold from vertical clasped bud (0.15) outward (1.12)
      c.mesh.rotation.x = THREE.MathUtils.lerp(0.18, 1.15, clamp01(cp));
    }

    // 5. True leaves uncurl individually in staggered spiral phyllotaxis!
    for (const lf of this.trueLeaves) {
      const pt = this.stemCurve.getPoint(Math.min(lf.t, Math.max(0.05, stemT)));
      lf.node.position.copy(pt);
      const lp = seg(p, lf.start, lf.end);
      const lpEased = easeOutBack(lp);
      lf.node.visible = lp > 0.005 && stemT >= lf.t * 0.92;
      lf.node.scale.setScalar(Math.max(0.001, lpEased));
      // Unfold outward from stem axis
      const unfold = easeOutCubic(lp);
      const droopExtra = this.droopAmount * 0.55;
      lf.hinge.rotation.x = THREE.MathUtils.lerp(0.12, lf.targetTilt + droopExtra, unfold);
      // Gentle uncurl roll relaxation
      lf.leafMesh.rotation.z = THREE.MathUtils.lerp(0.28, 0.0, unfold);
    }

    // 6. Flower bud forms, swells, sepals peel back, petals unfold ONE BY ONE!
    const apexPt = this.stemCurve.getPoint(Math.max(0.01, stemT));
    if (this.flowerHead) {
      this.flowerHead.position.copy(apexPt);
      const budScale = easeOutBack(seg(p, 0.74, 0.86));
      this.flowerHead.visible = p >= 0.74;
      this.flowerHead.scale.setScalar(Math.max(0.001, budScale * (1 + seg(p, 0.88, 1.0) * 0.14)));

      // Sepals wrap tight around bud then peel outward and down
      const sepalOpen = easeOutCubic(seg(p, 0.84, 0.94));
      for (const s of this.sepals) {
        s.pivot.rotation.x = THREE.MathUtils.lerp(0.18, 2.05, sepalOpen);
      }

      // Center expands softly as flower blooms
      const bloomOverall = seg(p, 0.86, 1.0);
      this.flowerCenter.scale.set(
        THREE.MathUtils.lerp(0.5, 1.08, easeOutCubic(bloomOverall)),
        THREE.MathUtils.lerp(0.4, 0.54, easeOutCubic(bloomOverall)),
        THREE.MathUtils.lerp(0.5, 1.08, easeOutCubic(bloomOverall))
      );

      // Outer petals staggered unfolding
      const oLen = this.outerPetals.length;
      this.outerPetals.forEach((ptl, idx) => {
        const start = 0.85 + (idx / oLen) * 0.07;
        const open = easeOutBack(seg(p, start, Math.min(1.0, start + 0.095)));
        ptl.pivot.rotation.x = THREE.MathUtils.lerp(0.16, 1.32, clamp01(open));
        ptl.mesh.scale.setScalar(0.65 + clamp01(open) * 0.35);
      });

      // Inner petals slightly later & slightly more cupped!
      const iLen = this.innerPetals.length;
      this.innerPetals.forEach((ptl, idx) => {
        const start = 0.88 + (idx / iLen) * 0.06;
        const open = easeOutBack(seg(p, start, Math.min(1.0, start + 0.085)));
        ptl.pivot.rotation.x = THREE.MathUtils.lerp(0.08, 0.88, clamp01(open));
        ptl.mesh.scale.setScalar(0.55 + clamp01(open) * 0.45);
      });

      // Bloom glow & pollen aura!
      const glowAmt = easeOutCubic(seg(p, 0.90, 1.0));
      this.bloomGlow.material.opacity = glowAmt * 0.62;
      if (this.pollenParticles) {
        this.pollenParticles.position.copy(apexPt);
        this.pollenParticles.material.opacity = glowAmt * 0.92;
      }
    }
  }

  update(dt, elapsed) {
    // Organic breeze sway proportional to height (and gentle droop tilt if thirsty)
    const swayAmp = 0.02 + this.progress * 0.055;
    this.shootPivot.rotation.z = Math.sin(elapsed * 1.45) * swayAmp + this.droopAmount * 0.34;
    this.shootPivot.rotation.x = Math.cos(elapsed * 1.05) * swayAmp * 0.55 + this.droopAmount * 0.14;

    // Gentle floating pollen shimmer around bloomed flower
    if (this.progress > 0.88 && this.pollenParticles) {
      const pos = this.pollenParticles.geometry.attributes.position.array;
      const vel = this.pollenParticles.userData.vel;
      for (let i = 0; i < vel.length; i++) {
        const v = vel[i];
        const a = v.a + elapsed * v.s;
        pos[i * 3] = Math.cos(a) * v.r;
        pos[i * 3 + 1] = 0.12 + ((elapsed * 0.32 + v.ph) % 0.72);
        pos[i * 3 + 2] = Math.sin(a) * v.r;
      }
      this.pollenParticles.geometry.attributes.position.needsUpdate = true;
    }

    // Re-sync leaves subtle wind flutter
    for (const lf of this.trueLeaves) {
      if (lf.node.visible) {
        lf.node.rotation.z = Math.sin(elapsed * 2.1 + lf.phase) * 0.04;
      }
    }
  }
}
