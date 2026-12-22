import * as THREE from 'three';
import {
  createGrassTexture,
  createWoodTexture,
  createGlowSpriteTexture,
  createSignTexture,
  createCutawaySoilTexture,
  createSoilTexture,
} from './textures.js';

/**
 * The living, breathing 3D Magical Garden World:
 * - Sky dome shader, moving fluffy 3D clouds, distant snowy mountains & rolling hills
 * - Textured meadow grass, stepping stone path, wooden picket fence, swaying trees & wildflower clusters
 * - Raised wooden garden bed with animated cutaway underground viewing window
 * - Animated 3D Sun with corona glow & volumetric sunlight rays sweeping onto the garden bed
 * - Animated butterflies, bees, ladybugs, and flying + hopping birds
 * - Unlockable garden decorations earned by completing levels!
 */
export class GardenWorld {
  constructor(scene) {
    this.scene = scene;
    this.clouds = [];
    this.trees = [];
    this.meadowFlowers = [];
    this.butterflies = [];
    this.birds = [];
    this.bees = [];
    this.ladybugs = [];
    this.sunRayBeams = [];
    this.decorations = {};
    this.sparkles = null;

    this.sunActive = false;
    this.sunIntensityFactor = 0; // smoothed 0..1
    this.rootViewAmount = 0; // smoothed 0..1 (slides front wooden cover down to show underground soil!)
    this.targetRootView = 0;
    this.airActiveTimer = 0;
    this.celebrationTimer = 0;
    this.darkGermination = false;
    this.sunDialTarget = 0.72;
    this.sunBasePos = new THREE.Vector3(2.85, 4.95, -5.8);
    this.shadeClouds = [];
    this.plantTopPosition = new THREE.Vector3(0, 1.8, 0);
    this.plantBloomed = false;

    this._initLights();
    this._initSky();
    this._initGroundAndHills();
    this._initMountains();
    this._initClouds();
    this._initGardenBed();
    this._initPathAndFence();
    this._initTreesAndFlowers();
    this._initSun();
    this._initShadeClouds();
    this._initAirSwirls();
    this._initCreatures();
    this._initUnlockableDecorations();
    this._initAmbientSparkles();
  }

  _initLights() {
    this.hemiLight = new THREE.HemisphereLight(0xbce8ff, 0x568d3a, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.65);
    this.sunLight.position.set(8.5, 11.5, 6.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 36;
    const d = 11;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Gentle cool rim fill so shaded sides still look luminous and child-friendly
    this.fillLight = new THREE.DirectionalLight(0xaad9ff, 0.45);
    this.fillLight.position.set(-7, 5, -6);
    this.scene.add(this.fillLight);

    // Subtle front light to illuminate underground cutaway roots clearly
    this.rootFillLight = new THREE.PointLight(0xfff0cc, 0.0, 4.2, 1.4);
    this.rootFillLight.position.set(0, 0.42, 1.9);
    this.scene.add(this.rootFillLight);

    // Soft atmospheric depth fog
    this.scene.fog = new THREE.FogExp2(0xcdeeff, 0.0145);
  }

  _initSky() {
    const skyGeo = new THREE.SphereGeometry(72, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3a9bf2) },
        midColor: { value: new THREE.Color(0x8cd0ff) },
        bottomColor: { value: new THREE.Color(0xfff6dc) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h > 0.25
            ? mix(midColor, topColor, smoothstep(0.25, 0.85, h))
            : mix(bottomColor, midColor, smoothstep(-0.08, 0.25, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(sky);
  }

  _initGroundAndHills() {
    const grassTex = createGrassTexture();
    const groundGeo = new THREE.CircleGeometry(46, 64);
    groundGeo.rotateX(-Math.PI / 2);

    // Subtle rolling undulation outside the flat central garden zone
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      if (dist > 6.5) {
        const blend = THREE.MathUtils.smoothstep(dist, 6.5, 18);
        const h =
          Math.sin(x * 0.16) * Math.cos(z * 0.14) * 1.15 +
          Math.sin(x * 0.08 + z * 0.09) * 1.35 +
          blend * 0.6;
        pos.setY(i, Math.max(0, h * blend));
      }
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Remove harsh flat cylinder disc so the raised wooden bed sits naturally on textured meadow grass
    const lawnPad = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 4.1, 0.012, 36),
      new THREE.MeshStandardMaterial({ color: 0x5eb84d, roughness: 0.96, transparent: true, opacity: 0.38 })
    );
    lawnPad.position.y = 0.005;
    lawnPad.receiveShadow = true;
    this.scene.add(lawnPad);
  }

  _initMountains() {
    const mountData = [
      { a: -2.4, r: 30, w: 12, h: 12, col: 0x6ea0b5, cap: true },
      { a: -2.0, r: 32, w: 14, h: 15, col: 0x6394ab, cap: true },
      { a: -1.55, r: 34, w: 15, h: 16.5, col: 0x5c8fa8, cap: true },
      { a: -1.1, r: 31, w: 12, h: 11.5, col: 0x70a2b8, cap: true },
      { a: -0.65, r: 33, w: 14, h: 14, col: 0x6296ad, cap: true },
      { a: -0.25, r: 35, w: 15, h: 10.5, col: 0x78a9bd, cap: false },
      { a: 0.35, r: 34, w: 13, h: 12, col: 0x6b9eb3, cap: true },
      { a: 1.0, r: 33, w: 14, h: 10, col: 0x74a7ba, cap: false },
      { a: 1.85, r: 32, w: 15, h: 11, col: 0x689ab0, cap: false },
      { a: 2.55, r: 31, w: 13, h: 13, col: 0x6192a8, cap: true },
    ];

    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.8 });

    mountData.forEach((m, i) => {
      const group = new THREE.Group();
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(m.w, m.h, 7 + (i % 3)),
        new THREE.MeshStandardMaterial({
          color: m.col,
          roughness: 0.95,
          flatShading: true,
        })
      );
      cone.position.y = m.h * 0.48 - 0.5;
      group.add(cone);

      if (m.cap) {
        const capH = m.h * 0.34;
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(m.w * 0.36, capH, 7 + (i % 3)),
          snowMat
        );
        cap.position.y = m.h * 0.81 - 0.5;
        group.add(cap);
      }

      group.position.set(Math.sin(m.a) * m.r, 0, Math.cos(m.a) * m.r);
      group.rotation.y = i * 1.1;
      this.scene.add(group);
    });
  }

  _initClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      emissive: 0xeaf6ff,
      emissiveIntensity: 0.25,
    });

    const configs = [
      { x: -12, y: 11.5, z: -16, s: 1.35, speed: 0.42 },
      { x: 4, y: 13.0, z: -19, s: 1.6, speed: 0.34 },
      { x: 14, y: 10.6, z: -12, s: 1.15, speed: 0.48 },
      { x: -16, y: 12.2, z: -5, s: 1.1, speed: 0.38 },
      { x: 18, y: 12.8, z: 3, s: 1.25, speed: 0.31 },
      { x: -3, y: 11.8, z: 16, s: 1.2, speed: 0.45 },
      { x: 10, y: 13.6, z: -24, s: 1.85, speed: 0.26 },
    ];

    configs.forEach((cfg) => {
      const g = new THREE.Group();
      const puffs = [
        [0, 0, 0, 1.3],
        [-1.15, -0.15, 0.1, 0.95],
        [1.15, -0.2, -0.05, 1.0],
        [0.45, 0.55, 0.08, 0.85],
        [-0.5, 0.42, -0.1, 0.78],
      ];
      puffs.forEach(([x, y, z, r]) => {
        const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
        p.position.set(x, y, z);
        p.scale.set(1.15, 0.78, 0.9);
        g.add(p);
      });
      g.position.set(cfg.x, cfg.y, cfg.z);
      g.scale.setScalar(cfg.s);
      g.userData = { speed: cfg.speed, baseY: cfg.y, phase: Math.random() * Math.PI * 2 };
      this.clouds.push(g);
      this.scene.add(g);
    });
  }

  _initGardenBed() {
    this.bedGroup = new THREE.Group();
    const woodTex = createWoodTexture('#c7884b', '#874f21');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x8d5529, roughness: 0.85 });

    const bedW = 3.1;
    const bedD = 2.4;
    const bedH = 0.78;
    const wallT = 0.16;

    // Back, Left, Right walls
    const back = new THREE.Mesh(new THREE.BoxGeometry(bedW, bedH, wallT), woodMat);
    back.position.set(0, bedH / 2, -bedD / 2 + wallT / 2);
    back.castShadow = true;
    back.receiveShadow = true;
    this.bedGroup.add(back);

    const left = new THREE.Mesh(new THREE.BoxGeometry(wallT, bedH, bedD - wallT), woodMat);
    left.position.set(-bedW / 2 + wallT / 2, bedH / 2, wallT / 2);
    left.castShadow = true;
    left.receiveShadow = true;
    this.bedGroup.add(left);

    const right = new THREE.Mesh(new THREE.BoxGeometry(wallT, bedH, bedD - wallT), woodMat);
    right.position.set(bedW / 2 - wallT / 2, bedH / 2, wallT / 2);
    right.castShadow = true;
    right.receiveShadow = true;
    this.bedGroup.add(right);

    // Corner wooden posts with rounded finials
    const postCorners = [
      [-bedW / 2 + 0.08, -bedD / 2 + 0.08],
      [bedW / 2 - 0.08, -bedD / 2 + 0.08],
      [-bedW / 2 + 0.08, bedD / 2 - 0.08],
      [bedW / 2 - 0.08, bedD / 2 - 0.08],
    ];
    postCorners.forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, bedH + 0.12, 0.22), darkTrimMat);
      post.position.set(px, (bedH + 0.12) / 2, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      this.bedGroup.add(post);
    });

    // Interior layered cutaway earth block!
    // Front plane sits cleanly at z = 0.04 when plant roots are shown in root-cutaway mode
    const soilDryTex = createSoilTexture({ wet: false });
    const soilWetTex = createSoilTexture({ wet: true });
    this.soilDryTex = soilDryTex;
    this.soilWetTex = soilWetTex;

    this.bedSoilMat = new THREE.MeshStandardMaterial({
      map: soilDryTex,
      color: new THREE.Color(0xffffff),
      roughness: 0.96,
    });

    // Rear soil block (always solid behind plant z = 0)
    const backSoil = new THREE.Mesh(
      new THREE.BoxGeometry(bedW - wallT * 2 + 0.02, bedH - 0.06, bedD / 2 - wallT + 0.02),
      this.bedSoilMat
    );
    backSoil.position.set(0, (bedH - 0.06) / 2, -(bedD / 2 - wallT) / 2 - 0.01);
    backSoil.receiveShadow = true;
    this.bedGroup.add(backSoil);

    // Front soil half (slides smoothly back/down slightly when Root View cutaway opens!)
    this.frontSoilHalf = new THREE.Mesh(
      new THREE.BoxGeometry(bedW - wallT * 2 + 0.02, bedH - 0.06, bedD / 2 - wallT + 0.02),
      this.bedSoilMat
    );
    this.frontSoilHalf.position.set(0, (bedH - 0.06) / 2, (bedD / 2 - wallT) / 2 - 0.01);
    this.frontSoilHalf.receiveShadow = true;
    this.bedGroup.add(this.frontSoilHalf);

    // Rich cutaway soil backdrop right behind roots (z = -0.04) visible when front slides down
    this.cutawayWall = new THREE.Mesh(
      new THREE.PlaneGeometry(bedW - wallT * 2, bedH - 0.08),
      new THREE.MeshStandardMaterial({
        map: createCutawaySoilTexture(),
        roughness: 0.95,
      })
    );
    this.cutawayWall.position.set(0, (bedH - 0.08) / 2, -0.045);
    this.bedGroup.add(this.cutawayWall);

    // Front wooden shutter panel (slides smoothly down below ground level when Root View opens!)
    this.frontShutter = new THREE.Mesh(
      new THREE.BoxGeometry(bedW - wallT * 2 + 0.06, bedH, wallT),
      woodMat
    );
    this.frontShutter.position.set(0, bedH / 2, bedD / 2 - wallT / 2);
    this.frontShutter.castShadow = true;
    this.frontShutter.receiveShadow = true;
    this.bedGroup.add(this.frontShutter);

    // Translucent glass pane framing the cutaway viewer when open
    this.rootGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(bedW - wallT * 2 - 0.02, bedH - 0.12),
      new THREE.MeshPhysicalMaterial({
        color: 0xdff6ff,
        transparent: true,
        opacity: 0.0,
        roughness: 0.12,
        metalness: 0.05,
        depthWrite: false,
      })
    );
    this.rootGlass.position.set(0, (bedH - 0.08) / 2, bedD / 2 - 0.08);
    this.bedGroup.add(this.rootGlass);

    // Top wooden garden sign on back left corner
    const signGroup = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.05, 8), darkTrimMat);
    pole.position.y = 0.52;
    pole.castShadow = true;
    signGroup.add(pole);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.46, 0.07),
      new THREE.MeshStandardMaterial({ map: createSignTexture('Magic Plot'), roughness: 0.7 })
    );
    board.position.set(0, 0.95, 0.03);
    board.rotation.z = -0.05;
    board.castShadow = true;
    signGroup.add(board);
    signGroup.position.set(-2.05, 0, -0.78);
    signGroup.rotation.y = 0.32;
    this.bedGroup.add(signGroup);

    this.scene.add(this.bedGroup);

    // Export surface Y coordinate for soil tools & plant base!
    this.soilSurfaceY = bedH - 0.06; // 0.72
  }

  _initPathAndFence() {
    // Stepping stone pathway leading toward the raised garden bed
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.92 });
    const stones = [
      [0.0, 2.05, 0.44, 0.32, 0.12],
      [0.28, 2.85, 0.38, 0.3, -0.2],
      [-0.18, 3.65, 0.46, 0.34, 0.25],
      [0.14, 4.5, 0.4, 0.3, -0.1],
      [-0.1, 5.3, 0.38, 0.28, 0.18],
    ];
    stones.forEach(([x, z, rx, rz, rot]) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(rx, rx * 1.08, 0.07, 9), stoneMat);
      s.scale.set(1, 1, rz / rx);
      s.position.set(x, 0.04, z);
      s.rotation.y = rot;
      s.receiveShadow = true;
      s.castShadow = true;
      this.scene.add(s);
    });

    // Cute cream-white wooden picket fence curving gently behind the garden
    const picketMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.75 });
    const fenceGroup = new THREE.Group();
    const count = 22;
    const radius = 8.4;
    for (let i = 0; i < count; i++) {
      const angle = THREE.MathUtils.lerp(-Math.PI * 0.68, Math.PI * 0.68, i / (count - 1)) + Math.PI;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;

      const p = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.08), picketMat);
      body.position.y = 0.525;
      body.castShadow = true;
      p.add(body);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.22, 4), picketMat);
      tip.position.y = 1.15;
      tip.rotation.y = Math.PI / 4;
      p.add(tip);
      p.position.set(x, 0, z);
      p.rotation.y = angle;
      fenceGroup.add(p);

      // Connect rails to next picket
      if (i < count - 1) {
        const nextAngle = THREE.MathUtils.lerp(-Math.PI * 0.68, Math.PI * 0.68, (i + 1) / (count - 1)) + Math.PI;
        const nx = Math.sin(nextAngle) * radius;
        const nz = Math.cos(nextAngle) * radius;
        const dist = Math.hypot(nx - x, nz - z);
        for (const ry of [0.32, 0.74]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(dist + 0.08, 0.09, 0.05), picketMat);
          rail.position.set((x + nx) / 2, ry, (z + nz) / 2);
          rail.rotation.y = Math.atan2(-(nz - z), nx - x);
          rail.castShadow = true;
          fenceGroup.add(rail);
        }
      }
    }
    this.scene.add(fenceGroup);
  }

  _initTreesAndFlowers() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7b4f2b, roughness: 0.92 });
    const leafColors = [0x4cb848, 0x3da142, 0x67cc54, 0x52bd50, 0x7bd354];

    const treePositions = [
      [-6.2, -5.2, 1.25],
      [-8.4, -1.6, 1.05],
      [-4.2, -7.8, 1.4],
      [4.4, -7.6, 1.32],
      [7.1, -4.6, 1.2],
      [8.8, -0.4, 1.0],
      [-9.8, 4.0, 1.15],
      [9.6, 4.5, 1.18],
      [0.4, -9.8, 1.5],
      [-11.8, -7.5, 1.6],
      [11.4, -8.2, 1.55],
    ];

    treePositions.forEach(([x, z, s], idx) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.31, 2.0, 8), trunkMat);
      trunk.position.y = 1.0;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const canopy = new THREE.Group();
      canopy.position.y = 2.05;
      const c1 = new THREE.MeshStandardMaterial({ color: leafColors[idx % leafColors.length], roughness: 0.85 });
      const c2 = new THREE.MeshStandardMaterial({ color: leafColors[(idx + 2) % leafColors.length], roughness: 0.85 });

      if (idx % 3 === 0) {
        // Fluffy round storybook tree
        const blobs = [
          [0, 0.65, 0, 1.05, c1],
          [-0.65, 0.28, 0.25, 0.72, c2],
          [0.68, 0.22, -0.18, 0.76, c1],
          [0.12, 1.22, 0.15, 0.72, c2],
          [-0.18, 0.32, -0.58, 0.68, c1],
        ];
        blobs.forEach(([bx, by, bz, br, mat]) => {
          const b = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 1), mat);
          b.position.set(bx, by, bz);
          b.castShadow = true;
          b.receiveShadow = true;
          canopy.add(b);
        });
      } else {
        // Layered rounded pine/cypress magic tree
        const layers = [
          [0.2, 1.15, 1.35, c1],
          [0.95, 0.88, 1.2, c2],
          [1.62, 0.58, 1.0, c1],
        ];
        layers.forEach(([ly, lr, lh, mat]) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(lr, lh, 8), mat);
          cone.position.y = ly;
          cone.castShadow = true;
          canopy.add(cone);
        });
      }
      tree.add(canopy);
      tree.position.set(x, 0, z);
      tree.scale.setScalar(s);
      tree.userData = { canopy, phase: idx * 0.9 };
      this.trees.push(tree);
      this.scene.add(tree);
    });

    // Colorful meadow wildflowers scattered around the grass
    const petalPalette = [0xff6b9d, 0xffd93d, 0xff9f43, 0xa855f7, 0xffffff, 0x56ccf2, 0xff5e57];
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3da33c, roughness: 0.8 });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.6 });

    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const r = 3.2 + Math.random() * 5.0;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      // Avoid blocking front camera path
      if (Math.abs(x) < 1.1 && z > 1.5 && z < 6.0) continue;

      const f = new THREE.Group();
      const h = 0.26 + Math.random() * 0.24;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, h, 5), stemMat);
      stem.position.y = h / 2;
      f.add(stem);

      const head = new THREE.Group();
      head.position.y = h;
      const pMat = new THREE.MeshStandardMaterial({
        color: petalPalette[i % petalPalette.length],
        roughness: 0.65,
      });
      const petals = 5 + (i % 2);
      for (let p = 0; p < petals; p++) {
        const pa = (p / petals) * Math.PI * 2;
        const pet = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 5), pMat);
        pet.scale.set(1.25, 0.45, 0.85);
        pet.position.set(Math.cos(pa) * 0.085, 0, Math.sin(pa) * 0.085);
        pet.rotation.y = -pa;
        head.add(pet);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), centerMat);
      center.position.y = 0.018;
      head.add(center);
      f.add(head);

      f.position.set(x, 0, z);
      f.userData = { phase: Math.random() * Math.PI * 2 };
      this.meadowFlowers.push(f);
      this.scene.add(f);
    }

    // Lush corner shrubs beside the raised garden bed
    const bushSpots = [
      [-2.35, -0.5, 0.52],
      [-2.55, 0.35, 0.38],
      [2.35, -0.55, 0.55],
      [2.6, 0.32, 0.42],
    ];
    bushSpots.forEach(([x, z, r], i) => {
      const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0x4db843 : 0x62ca52, roughness: 0.88 })
      );
      bush.position.set(x, r * 0.6, z);
      bush.scale.set(1.2, 0.85, 1.0);
      bush.castShadow = true;
      bush.receiveShadow = true;
      this.scene.add(bush);
    });
  }

  _initSun() {
    this.sunGroup = new THREE.Group();
    this.sunGroup.position.set(2.85, 4.95, -5.8);

    this.sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe45e });
    this.sunCore = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 24), this.sunCoreMat);
    this.sunCore.userData = { interactive: 'sun' };
    this.sunGroup.add(this.sunCore);

    // Friendly radiant rays halo spinning around the 3D sun
    this.sunRayRing = new THREE.Group();
    const rayMat = new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 6), rayMat);
      ray.position.set(Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0);
      ray.rotation.z = a - Math.PI / 2;
      ray.userData = { interactive: 'sun' };
      this.sunRayRing.add(ray);
    }
    this.sunGroup.add(this.sunRayRing);

    // Soft additive halo sprite
    const glowTex = createGlowSpriteTexture('rgba(255, 242, 160, 1)', 'rgba(255, 200, 60, 0)');
    this.sunGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sunGlow.scale.set(4.4, 4.4, 1);
    this.sunGroup.add(this.sunGlow);

    // Invisible larger click sphere for easy child-friendly clicking/tapping on the 3D Sun!
    const sunHit = new THREE.Mesh(
      new THREE.SphereGeometry(1.38, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    sunHit.userData = { interactive: 'sun' };
    this.sunGroup.add(sunHit);

    this.scene.add(this.sunGroup);

    // Volumetric golden sunbeam cones from Sun position right onto the garden bed!
    this.sunBeamGroup = new THREE.Group();
    const sunOrigin = this.sunGroup.position.clone();
    const targetPts = [
      new THREE.Vector3(-0.35, 0.72, 0.12),
      new THREE.Vector3(0.0, 0.78, 0.0),
      new THREE.Vector3(0.45, 0.72, -0.08),
    ];
    targetPts.forEach((tp, idx) => {
      const dir = tp.clone().sub(sunOrigin);
      const len = dir.length();
      const beamGeo = new THREE.ConeGeometry(idx === 1 ? 1.45 : 0.92, len, 18, 1, true);
      beamGeo.translate(0, -len / 2, 0);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffe97d,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.copy(sunOrigin);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
      this.sunRayBeams.push({ mesh: beam, mat: beamMat, phase: idx * 1.4, baseLen: len });
      this.sunBeamGroup.add(beam);
    });
    this.scene.add(this.sunBeamGroup);
  }

  _initShadeClouds() {
    this.shadeGroup = new THREE.Group();
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.92,
      emissive: 0x64748b,
      emissiveIntensity: 0.14,
    });
    const positions = [
      [-1.05, 3.05, -0.3],
      [0.05, 3.35, -0.15],
      [1.15, 2.95, -0.35],
    ];
    positions.forEach(([x, y, z], idx) => {
      const g = new THREE.Group();
      const puffs = [
        [0, 0, 0, 0.56],
        [-0.48, -0.1, 0.05, 0.4],
        [0.48, -0.12, -0.04, 0.42],
        [0.2, 0.28, 0.06, 0.34],
        [-0.22, 0.22, -0.05, 0.32],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), shadeMat);
        m.position.set(px, py, pz);
        m.scale.set(1.2, 0.72, 0.85);
        m.userData = { shadeCloudIdx: idx };
        g.add(m);
      });
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.88, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.userData = { shadeCloudIdx: idx };
      g.add(hit);
      g.position.set(x, y, z);
      g.userData = { basePos: new THREE.Vector3(x, y, z), puffed: false, fade: 1 };
      g.visible = false;
      this.shadeClouds.push(g);
      this.shadeGroup.add(g);
    });
    this.scene.add(this.shadeGroup);
  }

  setShadeCloudsActive(active) {
    this.shadeClouds.forEach((c) => {
      c.visible = active;
      c.userData.puffed = false;
      c.userData.fade = 1;
      c.position.copy(c.userData.basePos);
      c.scale.setScalar(1);
    });
  }

  puffShadeCloud(idx) {
    const c = this.shadeClouds[idx];
    if (!c || c.userData.puffed) return false;
    c.userData.puffed = true;
    return true;
  }

  setDarkGermination(active) {
    this.darkGermination = Boolean(active);
  }

  setSunDial(norm) {
    // 0 = low morning left, 0.5 = bright noon center, 1 = golden afternoon right
    const t = THREE.MathUtils.clamp(norm, 0, 1);
    this.sunDialTarget = t;
    const x = THREE.MathUtils.lerp(-3.6, 3.6, t);
    const y = 3.6 + Math.sin(t * Math.PI) * 2.15;
    const z = -5.6;
    this.sunGroup.position.set(x, y, z);

    // Re-orient volumetric sun beams from new sun origin directly onto garden bed!
    const targetPts = [
      new THREE.Vector3(-0.35, 0.72, 0.12),
      new THREE.Vector3(0.0, 0.78, 0.0),
      new THREE.Vector3(0.45, 0.72, -0.08),
    ];
    this.sunRayBeams.forEach((b, idx) => {
      const dir = targetPts[idx].clone().sub(this.sunGroup.position);
      const len = dir.length();
      b.mesh.position.copy(this.sunGroup.position);
      b.mesh.scale.set(1, len / b.baseLen, 1);
      b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    });
  }

  resetSunPosition() {
    this.sunGroup.position.copy(this.sunBasePos);
    const targetPts = [
      new THREE.Vector3(-0.35, 0.72, 0.12),
      new THREE.Vector3(0.0, 0.78, 0.0),
      new THREE.Vector3(0.45, 0.72, -0.08),
    ];
    this.sunRayBeams.forEach((b, idx) => {
      const dir = targetPts[idx].clone().sub(this.sunGroup.position);
      const len = dir.length();
      b.mesh.position.copy(this.sunGroup.position);
      b.mesh.scale.set(1, len / b.baseLen, 1);
      b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    });
  }

  _initAirSwirls() {
    this.airGroup = new THREE.Group();
    this.airRibbons = [];
    const airMat = new THREE.MeshBasicMaterial({
      color: 0xdff8ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 4; i++) {
      const pts = [];
      for (let s = 0; s <= 18; s++) {
        const t = s / 18;
        pts.push(new THREE.Vector3(
          THREE.MathUtils.lerp(-2.5, 2.5, t),
          1.15 + i * 0.35 + Math.sin(t * Math.PI * 2.5 + i) * 0.24,
          Math.cos(t * Math.PI * 2 + i) * 0.38
        ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.035, 6, false), airMat.clone());
      this.airRibbons.push(tube);
      this.airGroup.add(tube);
    }
    this.scene.add(this.airGroup);
  }

  _initCreatures() {
    // Animated fluttering butterflies
    const bColors = [0xff7eb3, 0xffd166, 0x70d6ff, 0xc084fc, 0xff9f43];
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Group();
      const wingMat = new THREE.MeshStandardMaterial({
        color: bColors[i],
        side: THREE.DoubleSide,
        emissive: bColors[i],
        emissiveIntensity: 0.25,
        roughness: 0.5,
      });
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.14, 0.16, 0.2, 0.04);
      wingShape.quadraticCurveTo(0.18, -0.06, 0.08, -0.05);
      wingShape.quadraticCurveTo(0.14, -0.14, 0.02, -0.13);
      wingShape.lineTo(0, 0);
      const wingGeo = new THREE.ShapeGeometry(wingShape);

      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.rotation.y = Math.PI;
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.018, 0.1, 4, 6),
        new THREE.MeshStandardMaterial({ color: 0x3b2f2f })
      );
      body.rotation.x = Math.PI / 2;

      b.add(leftWing, rightWing, body);
      b.userData = {
        leftWing,
        rightWing,
        angle: (i / 5) * Math.PI * 2,
        radius: 2.2 + (i % 3) * 1.15,
        height: 1.55 + (i % 3) * 0.55,
        speed: 0.45 + (i % 3) * 0.12,
        flapSpeed: 13 + i * 1.6,
        phase: i * 1.7,
        attractedToFlower: i < 2,
      };
      this.butterflies.push(b);
      this.scene.add(b);
    }

    // Cheerful buzzing bees (drawn closer when the flower blooms!)
    const beeYellow = new THREE.MeshStandardMaterial({ color: 0xffd43b, roughness: 0.4 });
    const beeBlack = new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.6 });
    const beeWingMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    for (let i = 0; i < 2; i++) {
      const bee = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), beeYellow);
      body.scale.set(0.9, 0.85, 1.35);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.014, 6, 12), beeBlack);
      stripe.position.z = 0.015;
      const stripe2 = stripe.clone();
      stripe2.position.z = -0.025;
      const lw = new THREE.Mesh(new THREE.CircleGeometry(0.055, 8), beeWingMat);
      lw.position.set(0.045, 0.055, 0);
      lw.rotation.x = -Math.PI / 2;
      const rw = lw.clone();
      rw.position.x = -0.045;
      bee.add(body, stripe, stripe2, lw, rw);
      bee.userData = { lw, rw, angle: i * Math.PI, phase: i * 2.1 };
      this.bees.push(bee);
      this.scene.add(bee);
    }

    // Cute ladybug crawling on the raised garden bed rim!
    const lady = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 })
    );
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), beeBlack);
    head.position.set(0, 0.015, 0.058);
    const dot1 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), beeBlack);
    dot1.position.set(0.028, 0.042, 0.01);
    const dot2 = dot1.clone();
    dot2.position.set(-0.028, 0.042, -0.015);
    lady.add(shell, head, dot1, dot2);
    lady.position.set(-0.9, this.soilSurfaceY + 0.08, 1.12);
    this.ladybugs.push(lady);
    this.scene.add(lady);

    // Flying stylized birds circling overhead
    const birdMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 });
    const birdWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      const mat = i % 2 === 0 ? birdMat : birdWhite;
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 6), mat);
      body.rotation.x = Math.PI / 2;
      const wingGeo = new THREE.BoxGeometry(0.28, 0.025, 0.14);
      wingGeo.translate(0.14, 0, 0);
      const lw = new THREE.Mesh(wingGeo, mat);
      const rw = new THREE.Mesh(wingGeo, mat);
      rw.rotation.y = Math.PI;
      bird.add(body, lw, rw);
      bird.userData = {
        lw,
        rw,
        angle: (i / 4) * Math.PI * 2,
        radius: 8.5 + i * 2.1,
        height: 6.2 + (i % 2) * 1.4,
        speed: 0.28 + i * 0.04,
      };
      this.birds.push(bird);
      this.scene.add(bird);
    }
  }

  _initUnlockableDecorations() {
    // 1. Mushroom Fairy Ring (unlocked at 2 levels)
    const mushGroup = new THREE.Group();
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xfff3e0, roughness: 0.8 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xff5a5f, roughness: 0.55 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    [[-2.15, 1.35, 1.0], [-2.5, 1.05, 0.72], [-1.95, 1.65, 0.62]].forEach(([x, z, s]) => {
      const m = new THREE.Group();
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 8), stemMat);
      st.position.y = 0.14;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
      cap.position.y = 0.24;
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), spotMat);
      sp.position.set(0.08, 0.36, 0.06);
      m.add(st, cap, sp);
      m.position.set(x, 0, z);
      m.scale.setScalar(s);
      mushGroup.add(m);
    });
    mushGroup.visible = false;
    this.decorations.mushrooms = mushGroup;
    this.scene.add(mushGroup);

    // 2. Cute Wooden Birdhouse (unlocked at 4 levels)
    const bh = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
    pole.position.y = 1.1;
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.52), new THREE.MeshStandardMaterial({ color: 0xffe066, roughness: 0.6 }));
    house.position.y = 2.3;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.38, 4), new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.6 }));
    roof.position.y = 2.75;
    roof.rotation.y = Math.PI / 4;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), new THREE.MeshBasicMaterial({ color: 0x3b2314 }));
    hole.position.set(0, 2.32, 0.265);
    bh.add(pole, house, roof, hole);
    bh.position.set(2.9, 0, -1.9);
    bh.rotation.y = -0.5;
    bh.visible = false;
    this.decorations.birdhouse = bh;
    this.scene.add(bh);

    // 3. Rainbow Pinwheel (unlocked at 6 levels)
    const pw = new THREE.Group();
    const pwStick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.5, 6), new THREE.MeshStandardMaterial({ color: 0xf4f4f4 }));
    pwStick.position.y = 0.75;
    this.pinwheelBlades = new THREE.Group();
    this.pinwheelBlades.position.set(0, 1.5, 0.06);
    const pwColors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff924c];
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.36, 4),
        new THREE.MeshStandardMaterial({ color: pwColors[i], roughness: 0.45 })
      );
      const a = (i / 6) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0);
      blade.rotation.z = a - Math.PI / 2;
      this.pinwheelBlades.add(blade);
    }
    pw.add(pwStick, this.pinwheelBlades);
    pw.position.set(2.2, 0, 1.35);
    pw.visible = false;
    this.decorations.pinwheel = pw;
    this.scene.add(pw);

    // 4. Mini Lotus Pond (unlocked at 8 levels)
    const pond = new THREE.Group();
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.1, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.25 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.05;
    pond.add(water);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const stone = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 + (i % 2) * 0.06, 7, 6),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xb5aba0 : 0x9b9286, roughness: 0.9 })
      );
      stone.scale.set(1.2, 0.6, 1.0);
      stone.position.set(Math.cos(a) * 1.12, 0.06, Math.sin(a) * 1.12);
      pond.add(stone);
    }
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0x4caf50 }));
    pad.position.set(-0.22, 0.07, 0.18);
    const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: 0xff85b3 }));
    lotus.position.set(-0.22, 0.15, 0.18);
    pond.add(pad, lotus);
    pond.position.set(-3.4, 0, -2.5);
    pond.visible = false;
    this.decorations.pond = pond;
    this.scene.add(pond);

    // 5. Magical Glowing Garden Lanterns (unlocked at 10 levels)
    const lanterns = new THREE.Group();
    [[-2.2, 2.25], [2.2, 2.25], [-2.7, -1.6], [2.7, -1.6]].forEach(([x, z]) => {
      const l = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.05, 6), new THREE.MeshStandardMaterial({ color: 0x4b5563 }));
      stand.position.y = 0.525;
      const bulb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 1),
        new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
      );
      bulb.position.y = 1.12;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowSpriteTexture('rgba(255, 240, 150, 1)', 'rgba(255, 200, 60, 0)'),
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.y = 1.12;
      glow.scale.set(0.95, 0.95, 1);
      l.add(stand, bulb, glow);
      l.position.set(x, 0, z);
      lanterns.add(l);
    });
    lanterns.visible = false;
    this.decorations.lanterns = lanterns;
    this.scene.add(lanterns);

    // 6. Flower Archway (unlocked at 12 levels)
    const arch = new THREE.Group();
    const archTube = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.09, 8, 28, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 })
    );
    archTube.position.set(0, 0.9, -2.1);
    arch.add(archTube);
    const archCols = [0xff6b9d, 0xffd93d, 0xa855f7, 0x4ecdc4, 0xff9f43];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      const fl = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({ color: archCols[i % archCols.length], roughness: 0.55 })
      );
      fl.position.set(Math.cos(a) * 2.3, 0.9 + Math.sin(a) * 2.3, -2.02);
      arch.add(fl);
    }
    arch.visible = false;
    this.decorations.arch = arch;
    this.scene.add(arch);

    // 7. Grand Master Gardener Golden Fountain (unlocked at Level 15!)
    const trophy = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 0.4, 16), new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4 }));
    base.position.y = 0.2;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.25, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15 }));
    basin.position.y = 0.48;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.8, roughness: 0.2, emissive: 0xffaa00, emissiveIntensity: 0.35 })
    );
    star.position.y = 1.05;
    trophy.add(base, basin, star);
    trophy.position.set(3.45, 0, -0.35);
    trophy.visible = false;
    trophy.userData = { star };
    this.decorations.trophy = trophy;
    this.scene.add(trophy);
  }

  _initAmbientSparkles() {
    const count = 56;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 8.5;
      positions[i * 3 + 1] = 0.8 + Math.random() * 4.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.18,
      map: createGlowSpriteTexture('rgba(255, 250, 195, 1)', 'rgba(255, 225, 90, 0)'),
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkles = new THREE.Points(geo, mat);
    this.sparkles.userData = { phases, basePositions: positions.slice() };
    this.scene.add(this.sparkles);
  }

  setUnlockedDecorations(completedCount) {
    this.decorations.mushrooms.visible = completedCount >= 2;
    this.decorations.birdhouse.visible = completedCount >= 4;
    this.decorations.pinwheel.visible = completedCount >= 6;
    this.decorations.pond.visible = completedCount >= 8;
    this.decorations.lanterns.visible = completedCount >= 10;
    this.decorations.arch.visible = completedCount >= 12;
    this.decorations.trophy.visible = completedCount >= 15;
  }

  setSunActive(active) {
    this.sunActive = Boolean(active);
  }

  setSoilWetness(amount) {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    if (t > 0.35) {
      if (this.bedSoilMat.map !== this.soilWetTex) {
        this.bedSoilMat.map = this.soilWetTex;
        this.bedSoilMat.needsUpdate = true;
      }
    } else if (this.bedSoilMat.map !== this.soilDryTex) {
      this.bedSoilMat.map = this.soilDryTex;
      this.bedSoilMat.needsUpdate = true;
    }
    // Smooth darkening progression
    const shade = THREE.MathUtils.lerp(1.0, 0.72, t);
    this.bedSoilMat.color.setRGB(shade, shade * 0.94, shade * 0.88);
    this.bedSoilMat.roughness = THREE.MathUtils.lerp(0.96, 0.56, t);
  }

  setRootView(open) {
    this.targetRootView = open ? 1 : 0;
  }

  triggerAirSwirl(duration = 2.6) {
    this.airActiveTimer = Math.max(this.airActiveTimer, duration);
  }

  triggerCelebration(duration = 3.5) {
    this.celebrationTimer = Math.max(this.celebrationTimer, duration);
  }

  setPlantState(topPos, bloomed) {
    this.plantTopPosition.copy(topPos);
    this.plantBloomed = bloomed;
  }

  update(dt, elapsed) {
    // Clouds drift
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      c.position.y = c.userData.baseY + Math.sin(elapsed * 0.4 + c.userData.phase) * 0.25;
      if (c.position.x > 26) c.position.x = -26;
    }

    // Trees sway gently
    for (const t of this.trees) {
      t.userData.canopy.rotation.z = Math.sin(elapsed * 1.1 + t.userData.phase) * 0.032;
      t.userData.canopy.rotation.x = Math.cos(elapsed * 0.85 + t.userData.phase) * 0.018;
    }

    // Meadow flowers nod in the breeze
    for (const f of this.meadowFlowers) {
      f.rotation.z = Math.sin(elapsed * 1.8 + f.userData.phase) * 0.065;
    }

    // Sun & volumetric god rays (plus gentle cozy dimming in dark germination lab!)
    const targetSun = this.sunActive && !this.darkGermination ? 1 : 0;
    this.sunIntensityFactor = THREE.MathUtils.lerp(this.sunIntensityFactor, targetSun, 1 - Math.exp(-dt * 4));
    this.sunRayRing.rotation.z += dt * (0.28 + this.sunIntensityFactor * 0.55);
    const pulse = 1 + Math.sin(elapsed * 2.5) * 0.04;
    this.sunGroup.scale.setScalar(THREE.MathUtils.lerp(0.95, 1.18, this.sunIntensityFactor) * pulse);
    this.sunGlow.material.opacity = this.darkGermination ? 0.12 : THREE.MathUtils.lerp(0.45, 0.92, this.sunIntensityFactor);
    this.sunLight.intensity = this.darkGermination ? 0.58 : THREE.MathUtils.lerp(1.45, 2.25, this.sunIntensityFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, this.darkGermination ? 0.48 : 0.95, dt * 4);
    this.skyMat.uniforms.topColor.value.lerp(new THREE.Color(this.darkGermination ? 0x1e3a5f : 0x3a9bf2), dt * 3.5);
    this.skyMat.uniforms.midColor.value.lerp(new THREE.Color(this.darkGermination ? 0x475569 : 0x8cd0ff), dt * 3.5);

    // Interactive shade clouds bob & puff smoothly away when tapped!
    for (const sc of this.shadeClouds) {
      if (!sc.visible) continue;
      if (sc.userData.puffed) {
        sc.userData.fade = Math.max(0, sc.userData.fade - dt * 2.4);
        sc.position.y += dt * 1.9;
        sc.position.x += dt * 0.7;
        sc.scale.setScalar(Math.max(0.01, sc.userData.fade * 1.15));
        if (sc.userData.fade <= 0.02) sc.visible = false;
      } else {
        sc.position.y = sc.userData.basePos.y + Math.sin(elapsed * 1.6 + sc.userData.basePos.x) * 0.12;
      }
    }

    for (const b of this.sunRayBeams) {
      const wave = 0.72 + Math.sin(elapsed * 2.2 + b.phase) * 0.28;
      b.mat.opacity = this.sunIntensityFactor * 0.16 * wave;
    }

    // Cutaway soil underground window smooth slide
    this.rootViewAmount = THREE.MathUtils.lerp(this.rootViewAmount, this.targetRootView, 1 - Math.exp(-dt * 5.0));
    this.frontShutter.position.y = THREE.MathUtils.lerp(0.39, -0.44, this.rootViewAmount);
    this.frontShutter.visible = this.rootViewAmount < 0.96;
    this.frontSoilHalf.position.y = THREE.MathUtils.lerp(0.36, -0.44, this.rootViewAmount);
    this.frontSoilHalf.visible = this.rootViewAmount < 0.96;
    this.rootGlass.material.opacity = this.rootViewAmount * 0.16;
    this.rootFillLight.intensity = this.rootViewAmount * 1.45;

    // Air breeze ribbons
    if (this.airActiveTimer > 0) {
      this.airActiveTimer -= dt;
      const alpha = Math.min(1, this.airActiveTimer * 1.2) * Math.min(1, 0.65);
      this.airRibbons.forEach((r, idx) => {
        r.material.opacity = alpha * (0.45 + 0.35 * Math.sin(elapsed * 5 + idx));
        r.position.x = Math.sin(elapsed * 2.8 + idx) * 0.75;
      });
    } else {
      this.airRibbons.forEach((r) => { r.material.opacity = 0; });
    }

    // Butterflies
    for (const b of this.butterflies) {
      const d = b.userData;
      d.angle += d.speed * dt;
      const wingAng = Math.sin(elapsed * d.flapSpeed + d.phase) * 0.95;
      d.leftWing.rotation.y = wingAng;
      d.rightWing.rotation.y = Math.PI - wingAng;

      if (this.plantBloomed && d.attractedToFlower) {
        const r = 0.72 + Math.sin(elapsed * 1.2 + d.phase) * 0.22;
        const tx = this.plantTopPosition.x + Math.cos(d.angle * 1.6) * r;
        const tz = this.plantTopPosition.z + Math.sin(d.angle * 1.6) * r;
        const ty = this.plantTopPosition.y + 0.25 + Math.sin(elapsed * 2.8 + d.phase) * 0.22;
        b.position.lerp(new THREE.Vector3(tx, ty, tz), dt * 2.2);
        b.lookAt(tx - Math.sin(d.angle * 1.6), ty, tz + Math.cos(d.angle * 1.6));
      } else {
        const tx = Math.cos(d.angle) * d.radius;
        const tz = Math.sin(d.angle) * d.radius * 0.72;
        const ty = d.height + Math.sin(elapsed * 2.4 + d.phase) * 0.35;
        b.position.set(tx, ty, tz);
        b.lookAt(
          tx - Math.sin(d.angle) * 0.5,
          ty + Math.cos(elapsed * 2.4 + d.phase) * 0.1,
          tz + Math.cos(d.angle) * 0.35
        );
      }
    }

    // Bees hovering near flower once grown
    for (const bee of this.bees) {
      const d = bee.userData;
      d.angle += dt * 1.85;
      const wf = Math.sin(elapsed * 38 + d.phase) * 0.7;
      d.lw.rotation.z = wf;
      d.rw.rotation.z = -wf;
      const center = this.plantBloomed ? this.plantTopPosition : new THREE.Vector3(2.5, 1.3, 1.2);
      const r = this.plantBloomed ? 0.55 : 0.9;
      const x = center.x + Math.cos(d.angle) * r;
      const z = center.z + Math.sin(d.angle) * r;
      const y = center.y + 0.15 + Math.sin(elapsed * 4 + d.phase) * 0.12;
      bee.position.lerp(new THREE.Vector3(x, y, z), dt * 3.0);
      bee.lookAt(center);
    }

    // Ladybug strolling back and forth along front left wood rim
    for (const lady of this.ladybugs) {
      const t = elapsed * 0.25;
      lady.position.x = -0.95 + Math.sin(t) * 0.45;
      lady.rotation.y = Math.cos(t) > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    // Overhead birds
    for (const bird of this.birds) {
      const d = bird.userData;
      d.angle += d.speed * dt;
      const flap = Math.sin(elapsed * 7.5 + d.angle) * 0.55;
      d.lw.rotation.z = flap;
      d.rw.rotation.z = -flap;
      const x = Math.cos(d.angle) * d.radius;
      const z = Math.sin(d.angle) * d.radius - 2.0;
      const y = d.height + Math.sin(elapsed * 1.5 + d.angle) * 0.25;
      bird.position.set(x, y, z);
      bird.lookAt(x - Math.sin(d.angle), y, z + Math.cos(d.angle));
    }

    // Unlockable pinwheel spin & trophy star bob
    if (this.decorations.pinwheel.visible) {
      this.pinwheelBlades.rotation.z += dt * (this.airActiveTimer > 0 ? 7.5 : 2.1);
    }
    if (this.decorations.trophy.visible) {
      this.decorations.trophy.userData.star.rotation.y += dt * 1.4;
      this.decorations.trophy.userData.star.position.y = 1.05 + Math.sin(elapsed * 2.5) * 0.08;
    }

    // Ambient magical sparkles (intensified during celebration)
    if (this.celebrationTimer > 0) this.celebrationTimer -= dt;
    const spArr = this.sparkles.geometry.attributes.position.array;
    const base = this.sparkles.userData.basePositions;
    const phases = this.sparkles.userData.phases;
    for (let i = 0; i < phases.length; i++) {
      spArr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(elapsed * 1.4 + phases[i]) * 0.35;
    }
    this.sparkles.geometry.attributes.position.needsUpdate = true;
    this.sparkles.material.opacity = this.celebrationTimer > 0 ? 0.95 : (this.plantBloomed ? 0.72 : 0.42);
  }
}
