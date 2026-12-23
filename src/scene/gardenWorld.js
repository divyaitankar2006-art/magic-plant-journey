import * as THREE from 'three';
import {
  createGrassPBR,
  createWoodPBR,
  createBarkPBR,
  createStonePBR,
  createGlowSpriteTexture,
  createSignTexture,
  createCutawaySoilTexture,
  createSoilPBR,
  createTreeFoliageTexture,
  createPineNeedleTexture,
  createButterflyWingTexture,
  createInsectWingTexture,
  createPetalPBR,
  createFlowerCenterPBR,
  createGardenEnvironmentMap,
  createTaperedTubeGeometry,
  fbm2D,
} from './textures.js';

/**
 * High-craft 3D Magical Morning Garden World:
 * - Atmospheric Rayleigh/Mie sky dome shader with elevated solar aureole & distant Sun
 * - Soft Fresnel-faded GLSL volumetric golden sunlight rays streaming down onto the garden
 * - Billowy volumetric-style cumulus clouds positioned high & clear of the sun
 * - Continuous FBM mountain amphitheater with rocky slopes, foothills, snow peaks & aerial haze
 * - Rolling PBR meadow terrain with ~2,200 instanced wind-swaying 3D grass tufts & natural wildflowers
 * - Branching bark-textured broadleaf trees & needle-spray conifers with alpha-cutout leaf clusters
 * - Cedar-plank raised garden bed with iron brackets, coping rail & layered cutaway soil window
 * - Lifelike painted butterflies (Monarch, Morpho, Swallowtail, Painted Lady, Lilac), fuzzy bees, ladybug, dragonfly & songbirds
 * - Detailed unlockable garden decorations (all 7 tiers preserved)
 */
export class GardenWorld {
  constructor(scene, renderer = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.clouds = [];
    this.trees = [];
    this.meadowFlowers = [];
    this.butterflies = [];
    this.birds = [];
    this.bees = [];
    this.ladybugs = [];
    this.dragonfly = null;
    this.sunRayBeams = [];
    this.decorations = {};
    this.sparkles = null;
    this.dustMotes = null;
    this.grassUniforms = { uTime: { value: 0 } };
    this.rayUniforms = { uTime: { value: 0 } };
    this.pondWaterUniforms = { uTime: { value: 0 } };
    this.fountainDrops = [];

    this.sunActive = false;
    this.sunIntensityFactor = 0.42; // soft sunny morning baseline even before care step
    this.rootViewAmount = 0;
    this.targetRootView = 0;
    this.airActiveTimer = 0;
    this.celebrationTimer = 0;
    this.darkGermination = false;
    this.sunDialTarget = 0.5;
    // Much higher & farther back in the open sky (~35 units from the flowers, clear of clouds & mountains!)
    this.sunBasePos = new THREE.Vector3(-3.0, 9.6, -34.0);
    this.shadeClouds = [];
    this.plantTopPosition = new THREE.Vector3(0, 1.8, 0);
    this.plantBloomed = false;

    this._initEnvironment();
    this._initLights();
    this._initSky();
    this._initGroundAndHills();
    this._initMountains();
    this._initClouds();
    this._initGardenBed();
    this._initPathAndFence();
    this._initInstancedGrass();
    this._initTreesAndFlowers();
    this._initSun();
    this._initShadeClouds();
    this._initAirSwirls();
    this._initCreatures();
    this._initUnlockableDecorations();
    this._initAmbientSparkles();
  }

  _initEnvironment() {
    if (this.renderer) {
      const envTex = createGardenEnvironmentMap(this.renderer);
      if (envTex) {
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.55;
      }
    }
  }

  _initLights() {
    // Cool azure sky dome + warm grassy earth bounce
    this.hemiLight = new THREE.HemisphereLight(0xbce4ff, 0x4f7836, 0.88);
    this.scene.add(this.hemiLight);

    // Primary morning sunlight aligned from upper-back-left sky for lovely rim highlights + natural shadows
    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 2.05);
    this.sunLight.position.set(-4.5, 13.5, -14.0);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 42;
    const d = 12.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);

    // Soft front-right warm sky bounce so flower petals, seed details & front bed faces are well lit & readable
    this.frontFillLight = new THREE.DirectionalLight(0xfff6e3, 0.92);
    this.frontFillLight.position.set(7.5, 6.2, 9.5);
    this.scene.add(this.frontFillLight);

    // Subtle cool sky fill on opposite side for crisp form separation
    this.fillLight = new THREE.DirectionalLight(0x9fd2ff, 0.42);
    this.fillLight.position.set(-8, 4.5, 5.5);
    this.scene.add(this.fillLight);

    // Warm local fill inside underground cutaway window when Root View slides open
    this.rootFillLight = new THREE.PointLight(0xffecc2, 0.0, 4.6, 1.35);
    this.rootFillLight.position.set(0, 0.45, 1.95);
    this.scene.add(this.rootFillLight);

    // Soft atmospheric aerial perspective mist
    this.scene.fog = new THREE.FogExp2(0xd6ecfb, 0.0115);
  }

  _initSky() {
    const skyGeo = new THREE.SphereGeometry(86, 40, 24);
    const sunDir = this.sunBasePos.clone().normalize();
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        zenithColor: { value: new THREE.Color(0x2878c8) },
        midColor: { value: new THREE.Color(0x7ac1f0) },
        horizonColor: { value: new THREE.Color(0xfff1d6) },
        sunDir: { value: sunDir },
        sunGlowAmt: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 zenithColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform float sunGlowAmt;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          // Rich multi-band atmospheric morning gradient
          vec3 sky = h > 0.28
            ? mix(midColor, zenithColor, smoothstep(0.28, 0.88, h))
            : mix(horizonColor, midColor, pow(clamp((h + 0.06) / 0.34, 0.0, 1.0), 0.72));

          // Soft atmospheric golden-peach morning haze near horizon
          float horizonBand = exp(-max(h, 0.0) * 6.5);
          sky = mix(sky, horizonColor, horizonBand * 0.42 * sunGlowAmt);

          // Mie forward scattering aureole around the elevated sun
          float mu = max(0.0, dot(dir, normalize(sunDir)));
          float wideHalo = pow(mu, 5.0) * 0.26 * sunGlowAmt;
          float midHalo = pow(mu, 28.0) * 0.42 * sunGlowAmt;
          float crispHalo = pow(mu, 220.0) * 0.72 * sunGlowAmt;
          sky += vec3(1.0, 0.90, 0.66) * wideHalo;
          sky += vec3(1.0, 0.94, 0.74) * midHalo;
          sky += vec3(1.0, 0.98, 0.88) * crispHalo;

          // Subtle lower hemisphere soft bounce below ground plane
          if (h < -0.02) {
            sky = mix(sky, vec3(0.45, 0.56, 0.38), 1.0 - smoothstep(-0.25, -0.02, h));
          }
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(sky);
  }

  _initGroundAndHills() {
    const grassPBR = createGrassPBR();
    const groundGeo = new THREE.CircleGeometry(66, 84);
    groundGeo.rotateX(-Math.PI / 2);

    // Smooth rolling valley undulations outside the central flat garden yard
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      if (dist > 6.2) {
        const blend = THREE.MathUtils.smoothstep(dist, 6.2, 18.0);
        const ridge = fbm2D(x * 0.055 + 11, z * 0.055 + 7, 3);
        const h = (ridge * 4.4 - 0.5) + Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.55;
        pos.setY(i, Math.max(0, h * blend));
      }
    }
    groundGeo.computeVertexNormals();

    this.groundGeo = groundGeo;
    const groundMat = new THREE.MeshStandardMaterial({
      map: grassPBR.map,
      bumpMap: grassPBR.bumpMap,
      bumpScale: 0.055,
      roughness: 0.94,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle rich soil skirt / soft moss base hugging the bottom edge of the raised bed
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x456b2e,
      roughness: 0.98,
      transparent: true,
      opacity: 0.45,
    });
    const bedApron = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 3.3), skirtMat);
    bedApron.rotation.x = -Math.PI / 2;
    bedApron.position.y = 0.008;
    bedApron.receiveShadow = true;
    this.scene.add(bedApron);
  }

  _groundHeightAt(x, z) {
    const dist = Math.hypot(x, z);
    if (dist <= 6.2) return 0;
    const blend = THREE.MathUtils.smoothstep(dist, 6.2, 18.0);
    const ridge = fbm2D(x * 0.055 + 11, z * 0.055 + 7, 3);
    const h = (ridge * 4.4 - 0.5) + Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.55;
    return Math.max(0, h * blend);
  }

  /** Continuous layered mountain ridge amphitheater with scenic pass behind the sun */
  _initMountains() {
    const rings = [
      // Midground misty forested foothills
      { innerR: 21, outerR: 34, baseH: 3.4, maxH: 6.2, segsA: 96, segsR: 8, snow: false, tintA: 0x4c7c48, tintB: 0x628b60 },
      // Distant snow-capped alpine range (open valley pass behind -z so sun shines clearly in blue sky!)
      { innerR: 38, outerR: 60, baseH: 5.5, maxH: 15.2, segsA: 128, segsR: 12, snow: true, tintA: 0x5c758a, tintB: 0x8ea4b5 },
    ];

    rings.forEach((cfg, rIdx) => {
      const geo = new THREE.RingGeometry(cfg.innerR, cfg.outerR, cfg.segsA, cfg.segsR);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);

      const cLow = new THREE.Color(cfg.tintA);
      const cMid = new THREE.Color(cfg.tintB);
      const cSnow = new THREE.Color(0xf3f7fc);
      const cTree = new THREE.Color(rIdx === 0 ? 0x3b6938 : 0x4f715d);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        const rn = THREE.MathUtils.clamp((r - cfg.innerR) / (cfg.outerR - cfg.innerR), 0, 1);
        const angle = Math.atan2(x, z);

        // Ridge profile peaks midway across the ring band
        const bandEnv = Math.sin(rn * Math.PI);
        const n1 = fbm2D(x * 0.05 + rIdx * 31, z * 0.05 + rIdx * 17, 4);
        const ridged = 1.0 - Math.abs(n1 * 2.0 - 1.0);
        const n2 = fbm2D(x * 0.13 + 5, z * 0.13 + 9, 3);

        // Create a graceful low scenic pass behind the sun (-z corridor, around x ∈ [-16, +12])
        let passScale = 1.0;
        if (z < -12) {
          const sunAzimuth = Math.abs(Math.atan2(x + 2.0, -z));
          passScale = THREE.MathUtils.lerp(0.32, 1.0, THREE.MathUtils.smoothstep(sunAzimuth, 0.08, 0.62));
        }

        const height =
          bandEnv *
          passScale *
          (cfg.baseH + Math.pow(ridged, 1.35) * (cfg.maxH - cfg.baseH) + (n2 - 0.5) * 2.4);
        const y = Math.max(-0.4, height - 0.6);
        pos.setY(i, y);

        // Natural elevation coloring: forest base -> rocky slate -> sunlit alpine snow
        const hNorm = THREE.MathUtils.clamp(y / (cfg.maxH * 0.9), 0, 1);
        if (!cfg.snow) {
          tmp.copy(cTree).lerp(cMid, THREE.MathUtils.smoothstep(hNorm, 0.18, 0.85));
        } else {
          tmp.copy(cTree).lerp(cLow, THREE.MathUtils.smoothstep(hNorm, 0.08, 0.35));
          tmp.lerp(cMid, THREE.MathUtils.smoothstep(hNorm, 0.32, 0.6));
          const snowLine = 0.58 + (n2 - 0.5) * 0.16;
          tmp.lerp(cSnow, THREE.MathUtils.smoothstep(hNorm, snowLine - 0.08, snowLine + 0.12));
        }
        // Subtle sunlit warmth based on angle facing our elevated sun
        const sunFace = Math.max(0, Math.sin(angle * 1.1 + 0.4));
        tmp.offsetHSL(0, -0.02, (sunFace - 0.4) * 0.04);

        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = false;
      this.scene.add(mesh);
    });
  }

  /** Soft volumetric-looking cumulus clouds clear of the sun position & Sun Dial arc */
  _initClouds() {
    this.cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        sunColor: { value: new THREE.Color(0xfffaf0) },
        shadeColor: { value: new THREE.Color(0xc4dcf0) },
        sunDir: { value: this.sunBasePos.clone().normalize() },
        dimFactor: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vPosLocal;
        varying vec3 vViewDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vPosLocal = position;
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 sunColor;
        uniform vec3 shadeColor;
        uniform vec3 sunDir;
        uniform float dimFactor;
        varying vec3 vNormalW;
        varying vec3 vPosLocal;
        varying vec3 vViewDir;
        void main() {
          vec3 n = normalize(vNormalW);
          // Warm sunlit top + soft sky-blue belly shading
          float upShade = smoothstep(-0.65, 0.75, n.y);
          float sunDot = smoothstep(-0.2, 0.9, dot(n, normalize(sunDir)));
          float silverRim = pow(1.0 - max(0.0, dot(n, normalize(vViewDir))), 2.8) * max(0.0, dot(-normalize(vViewDir), normalize(sunDir)) * 0.5 + 0.5);
          vec3 col = mix(shadeColor, sunColor, clamp(upShade * 0.78 + sunDot * 0.32, 0.0, 1.0));
          col += vec3(1.0, 0.95, 0.84) * silverRim * 0.22;
          gl_FragColor = vec4(col * dimFactor, 0.96);
        }
      `,
      transparent: true,
    });

    // Carefully positioned cumulus banks framing the sky — NEVER overlapping the sun at (-3, 9.6, -34)!
    const configs = [
      { x: -24, y: 13.8, z: -34, s: 1.85, speed: 0.22, minX: -30, maxX: -14.5 },
      { x: 18, y: 13.6, z: -34, s: 1.8, speed: 0.20, minX: 11.5, maxX: 28 },
      { x: -28, y: 15.0, z: -18, s: 1.55, speed: 0.26 },
      { x: 26, y: 15.2, z: -16, s: 1.65, speed: 0.24 },
      { x: -16, y: 16.8, z: -42, s: 2.35, speed: 0.18 },
      { x: 12, y: 17.5, z: -44, s: 2.2, speed: 0.19 },
      { x: -8, y: 15.8, z: 22, s: 1.8, speed: 0.25 },
      { x: 16, y: 16.2, z: 18, s: 1.65, speed: 0.23 },
    ];

    const puffGeo = new THREE.SphereGeometry(1, 20, 16);
    configs.forEach((cfg, idx) => {
      const g = new THREE.Group();
      const puffs = [
        [0, 0.05, 0, 1.45, 0.78, 1.05],
        [-1.3, -0.18, 0.18, 1.05, 0.68, 0.92],
        [1.35, -0.2, -0.1, 1.15, 0.68, 0.95],
        [-0.55, 0.56, 0.08, 1.0, 0.76, 0.88],
        [0.62, 0.52, 0.04, 0.96, 0.72, 0.88],
        [0.05, 0.78, -0.12, 0.82, 0.62, 0.78],
        [-2.05, -0.35, -0.06, 0.72, 0.48, 0.68],
        [2.12, -0.38, 0.14, 0.78, 0.5, 0.72],
      ];
      puffs.forEach(([px, py, pz, sx, sy, sz]) => {
        const p = new THREE.Mesh(puffGeo, this.cloudMat);
        p.position.set(px, py, pz);
        p.scale.set(sx, sy, sz);
        g.add(p);
      });
      g.position.set(cfg.x, cfg.y, cfg.z);
      g.scale.setScalar(cfg.s);
      g.userData = {
        speed: cfg.speed,
        baseX: cfg.x,
        baseY: cfg.y,
        baseZ: cfg.z,
        minX: cfg.minX ?? null,
        maxX: cfg.maxX ?? null,
        phase: idx * 1.15,
      };
      this.clouds.push(g);
      this.scene.add(g);
    });
  }

  _initGardenBed() {
    this.bedGroup = new THREE.Group();
    const woodPBR = createWoodPBR('#b87c47', '#6c3e1c');
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.map,
      bumpMap: woodPBR.bumpMap,
      bumpScale: 0.045,
      roughness: 0.78,
      metalness: 0.02,
    });
    const trimPBR = createWoodPBR('#8f592c', '#4d2b12');
    const darkTrimMat = new THREE.MeshStandardMaterial({
      map: trimPBR.map,
      bumpMap: trimPBR.bumpMap,
      bumpScale: 0.04,
      roughness: 0.82,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x2d3238,
      metalness: 0.78,
      roughness: 0.36,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xcfa44e,
      metalness: 0.82,
      roughness: 0.28,
    });

    const bedW = 3.1;
    const bedD = 2.4;
    const bedH = 0.78;
    const wallT = 0.16;

    // Back, Left, Right plank walls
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

    // Beveled cedar top coping rails along Back, Left, Right walls for real carpentry craft
    const backCap = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.1, 0.055, wallT + 0.08), darkTrimMat);
    backCap.position.set(0, bedH + 0.02, -bedD / 2 + wallT / 2);
    backCap.castShadow = true;
    backCap.receiveShadow = true;
    this.bedGroup.add(backCap);

    const leftCap = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.08, 0.055, bedD - wallT + 0.06), darkTrimMat);
    leftCap.position.set(-bedW / 2 + wallT / 2, bedH + 0.02, wallT / 2);
    leftCap.castShadow = true;
    leftCap.receiveShadow = true;
    this.bedGroup.add(leftCap);

    const rightCap = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.08, 0.055, bedD - wallT + 0.06), darkTrimMat);
    rightCap.position.set(bedW / 2 - wallT / 2, bedH + 0.02, wallT / 2);
    rightCap.castShadow = true;
    rightCap.receiveShadow = true;
    this.bedGroup.add(rightCap);

    // Corner posts with beveled pyramid finial caps & forged iron L-brackets with bolt heads
    const postCorners = [
      [-bedW / 2 + 0.08, -bedD / 2 + 0.08, 1, 1],
      [bedW / 2 - 0.08, -bedD / 2 + 0.08, -1, 1],
      [-bedW / 2 + 0.08, bedD / 2 - 0.08, 1, -1],
      [bedW / 2 - 0.08, bedD / 2 - 0.08, -1, -1],
    ];
    postCorners.forEach(([px, pz, sx, sz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, bedH + 0.14, 0.24), darkTrimMat);
      post.position.set(px, (bedH + 0.14) / 2, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      this.bedGroup.add(post);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.09, 4), darkTrimMat);
      cap.position.set(px, bedH + 0.185, pz);
      cap.rotation.y = Math.PI / 4;
      cap.castShadow = true;
      this.bedGroup.add(cap);

      // Forged iron corner straps
      for (const by of [0.18, 0.62]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.26), ironMat);
        strap.position.set(px, by, pz);
        this.bedGroup.add(strap);

        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6), brassMat);
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(px - sx * 0.13, by, pz - sz * 0.04);
        this.bedGroup.add(bolt);
      }
    });

    // High-res PBR soil blocks (dry & wet variants)
    this.soilDryPBR = createSoilPBR({ wet: false });
    this.soilWetPBR = createSoilPBR({ wet: true });

    this.bedSoilMat = new THREE.MeshStandardMaterial({
      map: this.soilDryPBR.map,
      bumpMap: this.soilDryPBR.bumpMap,
      bumpScale: 0.06,
      color: new THREE.Color(0xffffff),
      roughness: 0.96,
      metalness: 0.0,
    });

    const backSoil = new THREE.Mesh(
      new THREE.BoxGeometry(bedW - wallT * 2 + 0.02, bedH - 0.06, bedD / 2 - wallT + 0.02),
      this.bedSoilMat
    );
    backSoil.position.set(0, (bedH - 0.06) / 2, -(bedD / 2 - wallT) / 2 - 0.01);
    backSoil.receiveShadow = true;
    this.bedGroup.add(backSoil);

    this.frontSoilHalf = new THREE.Mesh(
      new THREE.BoxGeometry(bedW - wallT * 2 + 0.02, bedH - 0.06, bedD / 2 - wallT + 0.02),
      this.bedSoilMat
    );
    this.frontSoilHalf.position.set(0, (bedH - 0.06) / 2, (bedD / 2 - wallT) / 2 - 0.01);
    this.frontSoilHalf.receiveShadow = true;
    this.bedGroup.add(this.frontSoilHalf);

    // Rich geological cutaway soil cross-section visible when Root View opens
    const cutPBR = createCutawaySoilTexture();
    this.cutawayWall = new THREE.Mesh(
      new THREE.PlaneGeometry(bedW - wallT * 2, bedH - 0.08),
      new THREE.MeshStandardMaterial({
        map: cutPBR.map,
        bumpMap: cutPBR.bumpMap,
        bumpScale: 0.05,
        roughness: 0.94,
      })
    );
    this.cutawayWall.position.set(0, (bedH - 0.08) / 2, -0.045);
    this.bedGroup.add(this.cutawayWall);

    // Tiny sculpted soil pebbles along the cutaway bottom for genuine 3D tactile depth
    const stonePBR = createStonePBR('#8f8476', '#566838');
    const pebbleMat = new THREE.MeshStandardMaterial({ map: stonePBR.map, bumpMap: stonePBR.bumpMap, bumpScale: 0.03, roughness: 0.88 });
    [
      [-1.08, 0.16, 0.055], [-0.72, 0.11, 0.045], [-0.32, 0.12, 0.038],
      [0.44, 0.14, 0.048], [0.88, 0.19, 0.062], [1.14, 0.12, 0.042],
      [-0.86, 0.42, 0.032], [0.76, 0.39, 0.036],
    ].forEach(([px, py, pr]) => {
      const p = new THREE.Mesh(new THREE.SphereGeometry(pr, 9, 7), pebbleMat);
      p.scale.set(1.25, 0.72, 0.55);
      p.position.set(px, py, -0.03);
      this.bedGroup.add(p);
    });

    // Sliding front cedar shutter panel with top brass handle bar
    this.frontShutter = new THREE.Group();
    const shutterPlank = new THREE.Mesh(new THREE.BoxGeometry(bedW - wallT * 2 + 0.06, bedH, wallT), woodMat);
    shutterPlank.castShadow = true;
    shutterPlank.receiveShadow = true;
    this.frontShutter.add(shutterPlank);

    const shutterCap = new THREE.Mesh(new THREE.BoxGeometry(bedW - wallT * 2 + 0.08, 0.055, wallT + 0.08), darkTrimMat);
    shutterCap.position.set(0, bedH / 2 + 0.02, 0);
    shutterCap.castShadow = true;
    shutterCap.receiveShadow = true;
    this.frontShutter.add(shutterCap);

    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 10), brassMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0.18, wallT / 2 + 0.045);
    this.frontShutter.add(handleBar);
    for (const hx of [-0.17, 0.17]) {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 8), brassMat);
      standoff.rotation.x = Math.PI / 2;
      standoff.position.set(hx, 0.18, wallT / 2 + 0.02);
      this.frontShutter.add(standoff);
    }

    this.frontShutter.position.set(0, bedH / 2, bedD / 2 - wallT / 2);
    this.bedGroup.add(this.frontShutter);

    // Sleek physical glass pane for the cutaway observation window
    this.rootGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(bedW - wallT * 2 - 0.02, bedH - 0.12),
      new THREE.MeshPhysicalMaterial({
        color: 0xe6f6ff,
        transparent: true,
        opacity: 0.0,
        roughness: 0.08,
        metalness: 0.04,
        reflectivity: 0.85,
        depthWrite: false,
      })
    );
    this.rootGlass.position.set(0, (bedH - 0.08) / 2, bedD / 2 - 0.08);
    this.bedGroup.add(this.rootGlass);

    // Framed carved cedar "Magic Plot" garden sign on turned post with brass bolts
    const signGroup = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 1.18, 12), darkTrimMat);
    pole.position.y = 0.59;
    pole.castShadow = true;
    signGroup.add(pole);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), brassMat);
    finial.position.y = 1.21;
    signGroup.add(finial);

    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.52, 0.065), darkTrimMat);
    boardFrame.position.set(0, 0.96, 0.032);
    boardFrame.rotation.z = -0.04;
    boardFrame.castShadow = true;
    signGroup.add(boardFrame);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.44, 0.075),
      new THREE.MeshStandardMaterial({ map: createSignTexture('Magic Plot'), roughness: 0.65 })
    );
    board.position.set(0, 0.96, 0.032);
    board.rotation.z = -0.04;
    signGroup.add(board);

    signGroup.position.set(-2.08, 0, -0.76);
    signGroup.rotation.y = 0.34;
    this.bedGroup.add(signGroup);

    this.scene.add(this.bedGroup);
    this.soilSurfaceY = bedH - 0.06; // 0.72 preserved identically for all gameplay & camera presets!
  }

  _initPathAndFence() {
    const stonePBR = createStonePBR('#c7beb0', '#5a8240');
    const stoneMat = new THREE.MeshStandardMaterial({
      map: stonePBR.map,
      bumpMap: stonePBR.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
    });
    const stones = [
      [0.0, 1.98, 0.46, 0.33, 0.14],
      [0.32, 2.78, 0.39, 0.31, -0.22],
      [-0.2, 3.62, 0.48, 0.35, 0.24],
      [0.16, 4.48, 0.42, 0.32, -0.12],
      [-0.12, 5.34, 0.4, 0.3, 0.2],
      [0.18, 6.18, 0.36, 0.27, -0.15],
    ];
    stones.forEach(([x, z, rx, rz, rot], i) => {
      const geo = new THREE.CylinderGeometry(rx, rx * 1.12, 0.09, 14);
      const pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const vx = pos.getX(k);
        const vz = pos.getZ(k);
        const ang = Math.atan2(vz, vx);
        const wob = 1.0 + Math.sin(ang * 3 + i * 1.7) * 0.08 + Math.cos(ang * 5 + i) * 0.04;
        pos.setX(k, vx * wob);
        pos.setZ(k, vz * wob * (rz / rx));
      }
      geo.computeVertexNormals();
      const s = new THREE.Mesh(geo, stoneMat);
      s.position.set(x, 0.025, z);
      s.rotation.y = rot;
      s.receiveShadow = true;
      s.castShadow = true;
      this.scene.add(s);
    });

    // Natural mossy garden boulders nestled around the bed & lawn edges
    const boulderPBR = createStonePBR('#8f8b80', '#4f7a38');
    const boulderMat = new THREE.MeshStandardMaterial({
      map: boulderPBR.map,
      bumpMap: boulderPBR.bumpMap,
      bumpScale: 0.055,
      roughness: 0.9,
    });
    const boulderSpots = [
      [-2.85, -1.35, 0.38, 0.24, 0.32],
      [-3.15, -0.95, 0.24, 0.16, 0.22],
      [2.85, -1.25, 0.42, 0.26, 0.34],
      [3.18, -0.82, 0.22, 0.14, 0.2],
      [2.15, 2.05, 0.26, 0.16, 0.22],
      [-2.35, 2.15, 0.22, 0.14, 0.18],
      [-5.2, 2.6, 0.48, 0.28, 0.38],
      [5.4, 2.2, 0.52, 0.3, 0.42],
    ];
    boulderSpots.forEach(([x, z, sx, sy, sz], i) => {
      const bGeo = new THREE.SphereGeometry(1, 14, 12);
      const p = bGeo.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const vx = p.getX(k);
        const vy = p.getY(k);
        const vz = p.getZ(k);
        const n = fbm2D(vx * 2.1 + i * 7, vz * 2.1 + vy * 1.4, 3);
        const s = 0.78 + n * 0.42;
        p.setXYZ(k, vx * sx * s, vy * sy * s, vz * sz * s);
      }
      bGeo.computeVertexNormals();
      const b = new THREE.Mesh(bGeo, boulderMat);
      b.position.set(x, sy * 0.52, z);
      b.rotation.y = i * 1.3;
      b.castShadow = true;
      b.receiveShadow = true;
      this.scene.add(b);
    });

    // Warm cream-painted wooden picket fence with grain bump, domed main posts & double rails
    const picketPBR = createWoodPBR('#ede5d6', '#cabda6');
    const picketMat = new THREE.MeshStandardMaterial({
      map: picketPBR.map,
      bumpMap: picketPBR.bumpMap,
      bumpScale: 0.02,
      roughness: 0.74,
    });
    const fenceGroup = new THREE.Group();
    const count = 26;
    const radius = 8.6;
    for (let i = 0; i < count; i++) {
      const angle = THREE.MathUtils.lerp(-Math.PI * 0.72, Math.PI * 0.72, i / (count - 1)) + Math.PI;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      const y = this._groundHeightAt(x, z);

      const isMajor = i % 5 === 0 || i === count - 1;
      const p = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(isMajor ? 0.22 : 0.145, isMajor ? 1.24 : 1.02, isMajor ? 0.18 : 0.055),
        picketMat
      );
      body.position.y = isMajor ? 0.62 : 0.51;
      body.castShadow = true;
      body.receiveShadow = true;
      p.add(body);

      if (isMajor) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.06, 0.23), picketMat);
        cap.position.y = 1.26;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), picketMat);
        dome.scale.set(1, 0.72, 1);
        dome.position.y = 1.33;
        p.add(cap, dome);
      } else {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.102, 0.2, 4), picketMat);
        tip.scale.set(1.0, 1.0, 0.38);
        tip.position.y = 1.12;
        tip.rotation.y = Math.PI / 4;
        p.add(tip);
      }
      p.position.set(x, y, z);
      p.rotation.y = angle;
      fenceGroup.add(p);

      if (i < count - 1) {
        const nextAngle = THREE.MathUtils.lerp(-Math.PI * 0.72, Math.PI * 0.72, (i + 1) / (count - 1)) + Math.PI;
        const nx = Math.sin(nextAngle) * radius;
        const nz = Math.cos(nextAngle) * radius;
        const ny = this._groundHeightAt(nx, nz);
        const dist = Math.hypot(nx - x, nz - z);
        for (const ry of [0.3, 0.74]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(dist + 0.08, 0.085, 0.048), picketMat);
          rail.position.set((x + nx) / 2, (y + ny) / 2 + ry, (z + nz) / 2);
          rail.rotation.y = Math.atan2(-(nz - z), nx - x);
          rail.castShadow = true;
          fenceGroup.add(rail);
        }
      }
    }
    this.scene.add(fenceGroup);
  }

  /** Thousands of natural curved wind-swaying 3D grass blade tufts in a single fast InstancedMesh */
  _initInstancedGrass() {
    // Build a 3-blade curved tuft geometry
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    let vOffset = 0;

    const bladeConfigs = [
      { yaw: 0.0, lean: 0.045, h: 0.24, w: 0.042 },
      { yaw: 2.1, lean: 0.055, h: 0.2, w: 0.038 },
      { yaw: 4.2, lean: 0.04, h: 0.22, w: 0.04 },
    ];
    bladeConfigs.forEach((b) => {
      const segs = 3;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const halfW = (b.w * 0.5) * (1 - t * 0.92);
        const bend = t * t * b.lean;
        const y = t * b.h;
        const c = Math.cos(b.yaw);
        const s = Math.sin(b.yaw);
        // left & right vertices across blade width
        positions.push(-halfW * c + bend * s, y, halfW * s + bend * c);
        positions.push(halfW * c + bend * s, y, -halfW * s + bend * c);
        normals.push(s, 0.4, c, s, 0.4, c);
        uvs.push(0, t, 1, t);
      }
      for (let i = 0; i < segs; i++) {
        const a = vOffset + i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      vOffset += (segs + 1) * 2;
    });

    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    tuftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    tuftGeo.setIndex(indices);
    tuftGeo.computeVertexNormals();

    // Lush wind-sway vertex shader hooked cleanly onto MeshStandardMaterial
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float sway = sin(uTime * 1.65 + instWorld.x * 0.6 + instWorld.z * 0.55) * 0.055;
           float gust = sin(uTime * 0.72 + instWorld.x * 0.22 - instWorld.z * 0.18) * 0.032;
           transformed.x += (sway + gust) * uv.y * uv.y;
           transformed.z += sway * 0.45 * uv.y * uv.y;`
        );
    };

    const count = 1600;
    const mesh = new THREE.InstancedMesh(tuftGeo, grassMat, count);
    mesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x4c8a36, 0x5da042, 0x70b44e, 0x3f792f, 0x80bc54];
    let placed = 0;
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let attempt = 0; attempt < 5000 && placed < count; attempt++) {
      const a = rnd() * Math.PI * 2;
      const r = 1.75 + Math.pow(rnd(), 0.72) * 10.5;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;

      // Avoid clipping inside raised garden bed, stepping stone path, or lotus pond spot
      if (Math.abs(x) < 1.88 && Math.abs(z) < 1.52) continue;
      if (Math.abs(x) < 0.78 && z > 1.5 && z < 6.4) continue;
      if (Math.hypot(x + 3.4, z + 2.5) < 1.35) continue;

      const y = this._groundHeightAt(x, z);
      dummy.position.set(x, y - 0.015, z);
      dummy.rotation.y = rnd() * Math.PI * 2;
      const s = 0.72 + rnd() * 0.78;
      dummy.scale.set(s, s * (0.75 + rnd() * 0.65), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      color.setHex(palette[Math.floor(rnd() * palette.length)]);
      color.offsetHSL((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.06);
      mesh.setColorAt(placed, color);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
  }

  /** Builds realistic branching broadleaf trees, layered conifers, lush shrubs & sculpted wildflowers */
  _initTreesAndFlowers() {
    const barkPBR = createBarkPBR();
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkPBR.map,
      bumpMap: barkPBR.bumpMap,
      bumpScale: 0.08,
      roughness: 0.94,
    });

    const broadleafTexA = createTreeFoliageTexture(['#336e2c', '#458936', '#5ea646', '#72b84e'], 11);
    const broadleafTexB = createTreeFoliageTexture(['#3f7b32', '#52963e', '#6cb24c', '#82c558'], 29);
    const leafCardMatA = new THREE.MeshStandardMaterial({
      map: broadleafTexA,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
    });
    const leafCardMatB = new THREE.MeshStandardMaterial({
      map: broadleafTexB,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
    });

    const pineTex = createPineNeedleTexture(41);
    const pineCardMat = new THREE.MeshStandardMaterial({
      map: pineTex,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.86,
    });

    const buildBroadleafTree = (scale, variant) => {
      const tree = new THREE.Group();
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.08, 0),
        new THREE.Vector3(variant % 2 ? 0.08 : -0.08, 0.9, 0.04),
        new THREE.Vector3(variant % 2 ? -0.05 : 0.06, 1.85, -0.05),
        new THREE.Vector3(0, 2.55, 0.02),
      ]);
      const trunkGeo = createTaperedTubeGeometry(trunkCurve, 16, (t) => {
        // Classic flared buttress base tapering naturally into crown
        return THREE.MathUtils.lerp(0.32, 0.11, t) + Math.pow(1 - t, 5) * 0.14;
      }, 10);
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      const canopy = new THREE.Group();
      canopy.position.set(0, 2.05, 0);

      // Forked curving limbs fanning outward
      const branchDirs = [
        [1.15, 1.35, 0.45],
        [-1.12, 1.48, 0.32],
        [0.42, 1.55, -1.08],
        [-0.48, 1.42, -0.95],
        [0.12, 1.72, 1.02],
        [0.02, 2.15, -0.04],
      ];

      const cardGeo = new THREE.PlaneGeometry(1.58, 1.52, 2, 2);
      // Slight gentle bow so cards catch morning light from multiple angles naturally
      const cp = cardGeo.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const cx = cp.getX(i);
        const cy = cp.getY(i);
        cp.setZ(i, -(cx * cx + cy * cy) * 0.16);
      }
      cardGeo.computeVertexNormals();

      branchDirs.forEach(([bx, by, bz], bIdx) => {
        const bCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.1 + bIdx * 0.06, 0),
          new THREE.Vector3(bx * 0.48, by * 0.56, bz * 0.48),
          new THREE.Vector3(bx, by, bz),
        ]);
        const bGeo = createTaperedTubeGeometry(bCurve, 10, (t) => THREE.MathUtils.lerp(0.11, 0.032, t), 7);
        const bMesh = new THREE.Mesh(bGeo, barkMat);
        bMesh.castShadow = true;
        canopy.add(bMesh);

        // Crossed cluster of painted leaf cards around each branch tip
        const tip = bCurve.getPoint(0.95);
        for (let k = 0; k < 5; k++) {
          const mat = (bIdx + k) % 2 === 0 ? leafCardMatA : leafCardMatB;
          const card = new THREE.Mesh(cardGeo, mat);
          const ox = (Math.sin(k * 2.1 + bIdx) * 0.45);
          const oy = (Math.cos(k * 1.7 + bIdx) * 0.3 + 0.18);
          const oz = (Math.cos(k * 2.5 - bIdx) * 0.45);
          card.position.set(tip.x + ox, tip.y + oy, tip.z + oz);
          card.rotation.set(
            (Math.sin(k * 1.3 + bIdx) - 0.1) * 0.65,
            (k / 5) * Math.PI * 2 + bIdx * 0.7,
            (Math.cos(k * 1.9) * 0.4)
          );
          card.scale.setScalar(0.76 + ((k + bIdx) % 3) * 0.16);
          card.castShadow = true;
          card.receiveShadow = true;
          canopy.add(card);
        }
      });

      tree.add(canopy);
      tree.scale.setScalar(scale);
      tree.userData = { canopy, phase: variant * 0.95 };
      return tree;
    };

    const buildConiferTree = (scale, variant) => {
      const tree = new THREE.Group();
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.1, 0),
        new THREE.Vector3(0.03, 2.2, 0.02),
        new THREE.Vector3(0, 4.7, 0),
      ]);
      const trunkGeo = createTaperedTubeGeometry(trunkCurve, 14, (t) => THREE.MathUtils.lerp(0.24, 0.035, t), 8);
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.castShadow = true;
      tree.add(trunk);

      const canopy = new THREE.Group();
      canopy.position.set(0, 0.95, 0);
      const boughGeo = new THREE.PlaneGeometry(1.4, 1.45);
      boughGeo.translate(0, 0.55, 0);

      const tiers = 7;
      for (let ti = 0; ti < tiers; ti++) {
        const tn = ti / (tiers - 1);
        const ty = tn * 3.35;
        const radius = THREE.MathUtils.lerp(1.22, 0.34, tn);
        const count = ti >= tiers - 2 ? 4 : 6;
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + ti * 0.55;
          const bough = new THREE.Mesh(boughGeo, pineCardMat);
          bough.position.set(Math.sin(a) * 0.08, ty, Math.cos(a) * 0.08);
          bough.rotation.order = 'YXZ';
          bough.rotation.y = a;
          // Graceful drooping spruce/pine pitch
          bough.rotation.x = THREE.MathUtils.lerp(1.38, 0.72, tn);
          bough.scale.set(radius * 0.85, radius * 1.1, 1);
          bough.castShadow = true;
          bough.receiveShadow = true;
          canopy.add(bough);
        }
      }
      tree.add(canopy);
      tree.scale.setScalar(scale);
      tree.userData = { canopy, phase: variant * 1.15 };
      return tree;
    };

    const treeSpots = [
      { x: -6.4, z: -5.4, s: 1.22, kind: 'broad' },
      { x: -8.6, z: -1.4, s: 1.05, kind: 'pine' },
      { x: -4.8, z: -8.2, s: 1.32, kind: 'broad' },
      { x: 4.8, z: -7.9, s: 1.26, kind: 'broad' },
      { x: 7.4, z: -4.4, s: 1.18, kind: 'pine' },
      { x: 9.2, z: -0.2, s: 1.08, kind: 'broad' },
      { x: -10.2, z: 3.8, s: 1.16, kind: 'broad' },
      { x: 10.0, z: 4.4, s: 1.2, kind: 'pine' },
      // Keep center sky vista open for elevated sun! Place framing trees left & right of sun corridor
      { x: -12.6, z: -8.8, s: 1.48, kind: 'pine' },
      { x: 12.2, z: -8.5, s: 1.45, kind: 'broad' },
      { x: -14.2, z: -3.2, s: 1.32, kind: 'broad' },
      { x: 14.0, z: -3.8, s: 1.36, kind: 'pine' },
    ];

    treeSpots.forEach((sp, idx) => {
      const tree = sp.kind === 'broad' ? buildBroadleafTree(sp.s, idx) : buildConiferTree(sp.s, idx);
      tree.position.set(sp.x, this._groundHeightAt(sp.x, sp.z), sp.z);
      tree.rotation.y = idx * 1.17;
      this.trees.push(tree);
      this.scene.add(tree);
    });

    // Lush flowering garden shrubs framing the left & right corners of the raised cedar bed
    const shrubSpots = [
      [-2.35, -0.45, 0.56, 0x8cc8f5], // soft blue hydrangea flecks
      [-2.62, 0.42, 0.42, 0xf9a8d4],
      [2.38, -0.5, 0.58, 0xd8b4fe],   // soft lavender blossoms
      [2.65, 0.36, 0.44, 0xfef08a],
    ];
    const shrubCardGeo = new THREE.PlaneGeometry(0.68, 0.68);
    shrubSpots.forEach(([x, z, r, blossomHex], sIdx) => {
      const sg = new THREE.Group();
      for (let k = 0; k < 10; k++) {
        const card = new THREE.Mesh(shrubCardGeo, k % 2 === 0 ? leafCardMatA : leafCardMatB);
        const a = (k / 10) * Math.PI * 2;
        card.position.set(Math.cos(a) * r * 0.36, r * 0.42 + (k % 3) * 0.14, Math.sin(a) * r * 0.36);
        card.rotation.set(-0.35 + (k % 3) * 0.25, a + 0.4, (k % 2 ? 0.2 : -0.2));
        card.scale.setScalar(r * 1.65);
        card.castShadow = true;
        sg.add(card);
      }
      // Subtle tiny flower clusters dotting the shrub
      const bMat = new THREE.MeshStandardMaterial({ color: blossomHex, roughness: 0.58 });
      for (let b = 0; b < 7; b++) {
        const ba = (b / 7) * Math.PI * 2 + sIdx;
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bMat);
        fl.position.set(Math.cos(ba) * r * 0.52, r * 0.55 + (b % 2) * 0.16, Math.sin(ba) * r * 0.46);
        sg.add(fl);
      }
      sg.position.set(x, 0, z);
      this.scene.add(sg);
    });

    // Sculpted natural meadow wildflowers (curved stems, basal leaves, curved veined petals, Fibonacci center)
    const species = [
      { outer: '#ff6b9d', inner: '#ffb3cc', center: '#a16207', petals: 7, len: 0.13, wid: 0.058 },
      { outer: '#ffffff', inner: '#fff7e0', center: '#d97706', petals: 10, len: 0.12, wid: 0.042 },
      { outer: '#ffd43b', inner: '#fff1a8', center: '#9a3412', petals: 6, len: 0.11, wid: 0.068 },
      { outer: '#a855f7', inner: '#e9d5ff', center: '#ca8a04', petals: 6, len: 0.12, wid: 0.055 },
      { outer: '#ff7043', inner: '#ffab91', center: '#451a03', petals: 5, len: 0.13, wid: 0.072 },
    ];
    const petalMats = species.map((sp) => {
      const pbr = createPetalPBR(sp.outer, sp.inner);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.015,
        side: THREE.DoubleSide,
        roughness: 0.55,
      });
    });
    const centerMats = species.map((sp) => {
      const cPBR = createFlowerCenterPBR(sp.center, '#f59e0b');
      return new THREE.MeshStandardMaterial({ map: cPBR.map, bumpMap: cPBR.bumpMap, bumpScale: 0.02, roughness: 0.65 });
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b7d31, roughness: 0.78 });

    // Shared mini curved petal geometry
    const miniPetalGeo = new THREE.PlaneGeometry(0.06, 0.13, 3, 5);
    miniPetalGeo.translate(0, 0.065, 0);
    const mp = miniPetalGeo.attributes.position;
    for (let i = 0; i < mp.count; i++) {
      const x = mp.getX(i);
      const y = mp.getY(i);
      const t = THREE.MathUtils.clamp(y / 0.13, 0, 1);
      mp.setX(i, x * Math.sin(Math.pow(t, 0.68) * Math.PI));
      mp.setZ(i, Math.sin(t * Math.PI) * 0.02 - t * t * 0.015);
    }
    miniPetalGeo.computeVertexNormals();

    let fSeed = 777;
    const fRnd = () => {
      fSeed = (fSeed * 16807) % 2147483647;
      return (fSeed - 1) / 2147483646;
    };

    for (let i = 0; i < 62; i++) {
      const a = (i / 62) * Math.PI * 2 + (fRnd() - 0.5) * 0.28;
      const r = 2.65 + fRnd() * 5.8;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (Math.abs(x) < 1.0 && z > 1.5 && z < 6.4) continue;
      if (Math.hypot(x + 3.4, z + 2.5) < 1.35) continue;

      const spIdx = i % species.length;
      const sp = species[spIdx];
      const f = new THREE.Group();
      const h = 0.28 + fRnd() * 0.28;
      const lean = (fRnd() - 0.5) * 0.12;
      const sCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lean * 0.5, h * 0.55, (fRnd() - 0.5) * 0.04),
        new THREE.Vector3(lean, h, 0),
      ]);
      const stem = new THREE.Mesh(createTaperedTubeGeometry(sCurve, 6, (t) => THREE.MathUtils.lerp(0.018, 0.009, t), 5), stemMat);
      f.add(stem);

      const head = new THREE.Group();
      head.position.copy(sCurve.getPoint(1));
      head.rotation.set(0.32 + (fRnd() - 0.5) * 0.25, fRnd() * Math.PI * 2, 0);

      for (let p = 0; p < sp.petals; p++) {
        const pa = (p / sp.petals) * Math.PI * 2;
        const pet = new THREE.Mesh(miniPetalGeo, petalMats[spIdx]);
        pet.rotation.order = 'YXZ';
        pet.rotation.y = pa;
        pet.rotation.x = 1.25;
        pet.scale.set(sp.wid / 0.06, sp.len / 0.13, 1);
        head.add(pet);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), centerMats[spIdx]);
      center.scale.set(1, 0.45, 1);
      center.position.y = 0.012;
      head.add(center);
      f.add(head);

      const y = this._groundHeightAt(x, z);
      f.position.set(x, y, z);
      f.userData = { phase: fRnd() * Math.PI * 2 };
      this.meadowFlowers.push(f);
      this.scene.add(f);
    }
  }

  /** Elevated realistic Sun disk + soft glowing atmospheric corona + Fresnel volumetric god rays! */
  _initSun() {
    this.sunGroup = new THREE.Group();
    this.sunGroup.position.copy(this.sunBasePos);

    // Bright natural solar photosphere (NO spiky cartoon cones!)
    this.sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
    this.sunCore = new THREE.Mesh(new THREE.SphereGeometry(1.18, 32, 24), this.sunCoreMat);
    this.sunCore.userData = { interactive: 'sun' };
    this.sunGroup.add(this.sunCore);

    // Soft inner warm corona glow sprite
    const innerGlowTex = createGlowSpriteTexture('rgba(255, 248, 210, 1)', 'rgba(255, 215, 100, 0)');
    this.sunGlowInner = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: innerGlowTex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sunGlowInner.scale.set(6.8, 6.8, 1);
    this.sunGroup.add(this.sunGlowInner);

    // Broad soft atmospheric halo sprite seamlessly blending sun into sky dome
    const outerGlowTex = createGlowSpriteTexture('rgba(255, 232, 155, 1)', 'rgba(255, 200, 90, 0)');
    this.sunGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: outerGlowTex,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sunGlow.scale.set(16.5, 16.5, 1);
    this.sunGroup.add(this.sunGlow);

    // Generous invisible click sphere for child-friendly tapping on the sun
    const sunHit = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    sunHit.userData = { interactive: 'sun' };
    this.sunGroup.add(sunHit);

    this.scene.add(this.sunGroup);

    // Soft Fresnel-faded GLSL volumetric sunlight shafts streaming from elevated sun onto garden!
    this.sunBeamGroup = new THREE.Group();
    const beamTargets = [
      { target: new THREE.Vector3(-1.8, 0.2, 0.6), rTop: 0.9, rBot: 3.1, weight: 0.72 },
      { target: new THREE.Vector3(0.0, 0.65, 0.0), rTop: 1.15, rBot: 3.85, weight: 1.0 },
      { target: new THREE.Vector3(1.9, 0.2, 0.2), rTop: 0.85, rBot: 2.95, weight: 0.68 },
      { target: new THREE.Vector3(-0.6, 1.35, -0.8), rTop: 0.75, rBot: 2.6, weight: 0.58 },
      { target: new THREE.Vector3(0.8, 1.2, 1.4), rTop: 0.7, rBot: 2.55, weight: 0.52 },
    ];

    beamTargets.forEach((bt, idx) => {
      const origin = this.sunBasePos.clone();
      const dir = bt.target.clone().sub(origin);
      const len = dir.length();
      // Open-ended tapered volumetric shaft cylinder
      const geo = new THREE.CylinderGeometry(bt.rTop, bt.rBot, len, 28, 1, true);
      geo.translate(0, -len / 2, 0);

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(0xffe79e) },
          uOpacity: { value: 0.08 * bt.weight },
          uTime: this.rayUniforms.uTime,
          uPhase: { value: idx * 1.37 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            // Soft Fresnel edge fade eliminates hard cone borders completely!
            float fresnel = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.35);
            // Smooth axial gradient: gently fades in below sun and softens into garden air
            float topFade = 1.0 - smoothstep(0.72, 1.0, vUv.y);
            float bottomFade = smoothstep(0.0, 0.34, vUv.y);
            // Subtle drifting crepuscular streak shimmer
            float streak = 0.72 + 0.28 * sin(vUv.x * 18.84 + uTime * 0.38 + uPhase) * cos(vUv.y * 5.0 - uTime * 0.2);
            float alpha = fresnel * topFade * bottomFade * streak * uOpacity;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });

      const beam = new THREE.Mesh(geo, mat);
      beam.position.copy(origin);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
      this.sunRayBeams.push({ mesh: beam, mat, target: bt.target, baseLen: len, weight: bt.weight, phase: idx * 1.37 });
      this.sunBeamGroup.add(beam);
    });
    this.scene.add(this.sunBeamGroup);

    // Subtle sunlit golden dust motes floating inside the garden's warm morning rays
    const moteCount = 46;
    const moteArr = new Float32Array(moteCount * 3);
    const motePhases = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      moteArr[i * 3] = (Math.random() - 0.5) * 6.5;
      moteArr[i * 3 + 1] = 0.7 + Math.random() * 4.8;
      moteArr[i * 3 + 2] = (Math.random() - 0.5) * 5.5;
      motePhases[i] = Math.random() * Math.PI * 2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(moteArr, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.085,
      map: createGlowSpriteTexture('rgba(255, 245, 190, 1)', 'rgba(255, 220, 120, 0)'),
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.dustMotes.userData = { phases: motePhases, base: moteArr.slice() };
    this.scene.add(this.dustMotes);
  }

  _reorientSunBeams() {
    const origin = this.sunGroup.position;
    this.sunRayBeams.forEach((b) => {
      const dir = b.target.clone().sub(origin);
      const len = dir.length();
      b.mesh.position.copy(origin);
      b.mesh.scale.set(1, len / b.baseLen, 1);
      b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    });
    this.skyMat.uniforms.sunDir.value.copy(origin).normalize();
    if (this.cloudMat?.uniforms?.sunDir) {
      this.cloudMat.uniforms.sunDir.value.copy(origin).normalize();
    }
    // Keep directional key light loosely aligned horizontally with the elevated sun
    const norm = origin.clone().normalize();
    this.sunLight.position.set(norm.x * 16.0, Math.max(10.5, norm.y * 28.0), norm.z * 16.0);
  }

  _initShadeClouds() {
    this.shadeGroup = new THREE.Group();
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xd1dce8,
      roughness: 0.94,
      emissive: 0x64748b,
      emissiveIntensity: 0.16,
    });
    const puffGeo = new THREE.SphereGeometry(1, 18, 14);
    const positions = [
      [-1.08, 3.12, -0.32],
      [0.04, 3.45, -0.15],
      [1.18, 3.02, -0.38],
    ];
    positions.forEach(([x, y, z], idx) => {
      const g = new THREE.Group();
      const puffs = [
        [0, 0, 0, 0.56, 0.38, 0.48],
        [-0.46, -0.1, 0.05, 0.42, 0.3, 0.38],
        [0.46, -0.12, -0.04, 0.44, 0.3, 0.4],
        [0.18, 0.24, 0.06, 0.36, 0.26, 0.32],
        [-0.22, 0.2, -0.05, 0.34, 0.24, 0.3],
      ];
      puffs.forEach(([px, py, pz, sx, sy, sz]) => {
        const m = new THREE.Mesh(puffGeo, shadeMat);
        m.position.set(px, py, pz);
        m.scale.set(sx, sy, sz);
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
    // High, sweeping natural morning-to-afternoon sky arc far above the garden & clear of mountains
    const t = THREE.MathUtils.clamp(norm, 0, 1);
    this.sunDialTarget = t;
    const x = THREE.MathUtils.lerp(-13.5, 11.5, t);
    const y = 9.0 + Math.sin(t * Math.PI) * 3.8;
    const z = -34.0;
    this.sunGroup.position.set(x, y, z);
    this._reorientSunBeams();
  }

  resetSunPosition() {
    this.sunGroup.position.copy(this.sunBasePos);
    this._reorientSunBeams();
  }

  _initAirSwirls() {
    this.airGroup = new THREE.Group();
    this.airRibbons = [];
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
      const geo = createTaperedTubeGeometry(curve, 28, (t) => Math.sin(t * Math.PI) * 0.032 + 0.004, 6);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2f7ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const tube = new THREE.Mesh(geo, mat);
      this.airRibbons.push(tube);
      this.airGroup.add(tube);
    }
    this.scene.add(this.airGroup);
  }

  /** Realistic painted butterflies, fuzzy honeybees, glossy ladybug, dragonfly & gliding songbirds */
  _initCreatures() {
    // 1. Lifelike Butterflies (5 distinct natural species!)
    const speciesList = ['monarch', 'morpho', 'swallowtail', 'painted', 'lilac'];
    const wingGeo = new THREE.PlaneGeometry(0.28, 0.28, 4, 3);
    wingGeo.translate(0.135, 0, 0);
    // Gentle organic aerodynamic curve across wing blade
    const wp = wingGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const wx = wp.getX(i);
      const wy = wp.getY(i);
      wp.setZ(i, -Math.sin(wx * 5.2) * 0.016 - Math.abs(wy) * 0.04);
    }
    wingGeo.computeVertexNormals();

    const bodyDarkMat = new THREE.MeshStandardMaterial({ color: 0x221d1a, roughness: 0.72 });
    const antennaMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.6 });

    speciesList.forEach((sp, i) => {
      const b = new THREE.Group();
      const wingTex = createButterflyWingTexture(sp);
      const wingMat = new THREE.MeshStandardMaterial({
        map: wingTex,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: sp === 'morpho' ? 0.22 : 0.52,
        metalness: sp === 'morpho' ? 0.35 : 0.02,
      });

      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.rotation.x = Math.PI / 2;
      leftWing.position.set(0.01, 0.008, 0.01);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.rotation.x = Math.PI / 2;
      rightWing.scale.x = -1;
      rightWing.position.set(-0.01, 0.008, 0.01);

      // Wrap in pivot hinges so wings flap cleanly around thorax axis
      const lwPivot = new THREE.Group();
      lwPivot.add(leftWing);
      const rwPivot = new THREE.Group();
      rwPivot.add(rightWing);

      // Segmented insect body: head + fuzzy thorax + tapered abdomen + clubbed antennae
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), bodyDarkMat);
      head.position.set(0, 0.008, 0.072);
      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), bodyDarkMat);
      thorax.scale.set(0.88, 0.85, 1.45);
      thorax.position.set(0, 0.008, 0.025);
      const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.088, 5, 8), bodyDarkMat);
      abdomen.rotation.x = Math.PI / 2;
      abdomen.position.set(0, 0.004, -0.05);

      for (const side of [-1, 1]) {
        const antCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.008, 0.018, 0.08),
          new THREE.Vector3(side * 0.022, 0.044, 0.115),
          new THREE.Vector3(side * 0.036, 0.052, 0.132),
        ]);
        const ant = new THREE.Mesh(createTaperedTubeGeometry(antCurve, 6, () => 0.0028, 4), antennaMat);
        const club = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 5, 5), antennaMat);
        club.position.copy(antCurve.getPoint(1));
        b.add(ant, club);
      }

      b.add(lwPivot, rwPivot, head, thorax, abdomen);
      b.scale.setScalar(1.08 + (i % 2) * 0.14);
      b.userData = {
        lwPivot,
        rwPivot,
        angle: (i / speciesList.length) * Math.PI * 2,
        radius: 2.25 + (i % 3) * 1.15,
        height: 1.58 + (i % 3) * 0.56,
        speed: 0.42 + (i % 3) * 0.11,
        flapSpeed: 10.5 + i * 1.3,
        phase: i * 1.7,
        attractedToFlower: i < 2,
      };
      this.butterflies.push(b);
      this.scene.add(b);
    });

    // 2. Fuzzy Honeybees with striped segmented abdomen, compound eyes & translucent veined wings
    const beeAmber = new THREE.MeshStandardMaterial({ color: 0xe8a824, roughness: 0.78 });
    const beeFuzzy = new THREE.MeshStandardMaterial({ color: 0xc28a2e, roughness: 0.92 });
    const beeDark = new THREE.MeshStandardMaterial({ color: 0x241b12, roughness: 0.6 });
    const insectWingTex = createInsectWingTexture();
    const beeWingMat = new THREE.MeshBasicMaterial({
      map: insectWingTex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beeWingGeo = new THREE.PlaneGeometry(0.11, 0.055);
    beeWingGeo.translate(0.052, 0, 0);

    for (let i = 0; i < 2; i++) {
      const bee = new THREE.Group();
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), beeDark);
      head.position.set(0, 0, 0.072);
      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), beeFuzzy);
      thorax.scale.set(0.95, 0.9, 1.08);
      thorax.position.set(0, 0.004, 0.025);

      const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), beeAmber);
      abdomen.scale.set(0.88, 0.84, 1.48);
      abdomen.position.set(0, -0.005, -0.048);
      bee.add(head, thorax, abdomen);

      for (const sz of [-0.024, -0.054, -0.08]) {
        const sr = sz === -0.08 ? 0.028 : 0.038;
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(sr, 0.009, 6, 12), beeDark);
        stripe.position.set(0, -0.005, sz);
        bee.add(stripe);
      }

      // Tiny pollen baskets on hind legs
      for (const side of [-1, 1]) {
        const pollen = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.9 }));
        pollen.position.set(side * 0.036, -0.034, -0.02);
        bee.add(pollen);
      }

      const lw = new THREE.Mesh(beeWingGeo, beeWingMat);
      lw.rotation.x = Math.PI / 2;
      const lwPivot = new THREE.Group();
      lwPivot.position.set(0.015, 0.038, 0.02);
      lwPivot.add(lw);
      const rw = new THREE.Mesh(beeWingGeo, beeWingMat);
      rw.rotation.x = Math.PI / 2;
      rw.scale.x = -1;
      const rwPivot = new THREE.Group();
      rwPivot.position.set(-0.015, 0.038, 0.02);
      rwPivot.add(rw);
      bee.add(lwPivot, rwPivot);

      bee.scale.setScalar(1.05);
      bee.userData = { lw: lwPivot, rw: rwPivot, angle: i * Math.PI, phase: i * 2.1 };
      this.bees.push(bee);
      this.scene.add(bee);
    }

    // 3. Detailed Glossy Seven-Spot Ladybug strolling along the cedar garden bed rim
    const lady = new THREE.Group();
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xc92228,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), shellMat);
    shell.scale.set(0.92, 0.72, 1.12);
    // Center wing-case seam
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.008, 0.138), beeDark);
    seam.position.set(0, 0.046, -0.002);
    // Black pronotum shield & head with tiny white cheek marks
    const pronotum = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), beeDark);
    pronotum.scale.set(1.1, 0.65, 0.75);
    pronotum.position.set(0, 0.018, 0.062);
    const ladyHead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), beeDark);
    ladyHead.position.set(0, 0.014, 0.088);
    const spotPositions = [
      [0, 0.045, 0.032],
      [0.032, 0.036, 0.018], [-0.032, 0.036, 0.018],
      [0.038, 0.024, -0.018], [-0.038, 0.024, -0.018],
      [0.022, 0.028, -0.046], [-0.022, 0.028, -0.046],
    ];
    spotPositions.forEach(([sx, sy, sz]) => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), beeDark);
      dot.position.set(sx, sy, sz);
      dot.scale.set(1, 0.5, 1);
      lady.add(dot);
    });
    // Tiny legs tucked beneath shell
    for (const side of [-1, 1]) {
      for (const lz of [-0.028, 0.008, 0.042]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0025, 0.042, 4), beeDark);
        leg.position.set(side * 0.056, 0.004, lz);
        leg.rotation.z = side * 0.85;
        lady.add(leg);
      }
    }
    lady.add(shell, seam, pronotum, ladyHead);
    lady.position.set(-0.92, this.soilSurfaceY + 0.08, 1.12);
    this.ladybugs.push(lady);
    this.scene.add(lady);

    // 4. Iridescent Teal Dragonfly darting gracefully around the garden!
    const df = new THREE.Group();
    const dfMat = new THREE.MeshStandardMaterial({ color: 0x0ea5a4, metalness: 0.65, roughness: 0.24 });
    const dfAbdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.006, 0.26, 8), dfMat);
    dfAbdomen.rotation.x = Math.PI / 2;
    dfAbdomen.position.z = -0.1;
    const dfThorax = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), dfMat);
    dfThorax.position.z = 0.04;
    const dfHead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.2 }));
    dfHead.position.z = 0.072;
    const dfWingGeo = new THREE.PlaneGeometry(0.22, 0.052);
    dfWingGeo.translate(0.11, 0, 0);
    const makeDfWing = (px, pz, side, yaw) => {
      const m = new THREE.Mesh(dfWingGeo, beeWingMat);
      m.rotation.x = Math.PI / 2;
      m.scale.x = side;
      const p = new THREE.Group();
      p.position.set(px, 0.02, pz);
      p.rotation.y = yaw;
      p.add(m);
      return p;
    };
    const dfl1 = makeDfWing(0.012, 0.045, 1, 0);
    const dfr1 = makeDfWing(-0.012, 0.045, -1, 0);
    const dfl2 = makeDfWing(0.012, 0.02, 1, -0.18);
    const dfr2 = makeDfWing(-0.012, 0.02, -1, 0.18);
    df.add(dfAbdomen, dfThorax, dfHead, dfl1, dfr1, dfl2, dfr2);
    df.userData = { wings: [dfl1, dfr1, dfl2, dfr2], angle: 1.2 };
    this.dragonfly = df;
    this.scene.add(df);

    // 5. Sculpted Songbirds soaring high in the sky
    const birdPalettes = [
      { body: 0x3b82b8, breast: 0xedf2f7, wing: 0x255a85 },
      { body: 0x6b7280, breast: 0xf8fafc, wing: 0x4b5563 },
      { body: 0xb45309, breast: 0xfde68a, wing: 0x78350f },
      { body: 0x475569, breast: 0xe2e8f0, wing: 0x334155 },
    ];
    const birdWingShape = new THREE.Shape();
    birdWingShape.moveTo(0, 0);
    birdWingShape.quadraticCurveTo(0.18, 0.06, 0.44, -0.04);
    birdWingShape.quadraticCurveTo(0.32, -0.14, 0.0, -0.16);
    birdWingShape.closePath();
    const birdWingGeo = new THREE.ShapeGeometry(birdWingShape);
    birdWingGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const p = birdPalettes[i];
      const bird = new THREE.Group();
      const bMat = new THREE.MeshStandardMaterial({ color: p.body, roughness: 0.78 });
      const brMat = new THREE.MeshStandardMaterial({ color: p.breast, roughness: 0.8 });
      const wMat = new THREE.MeshStandardMaterial({ color: p.wing, side: THREE.DoubleSide, roughness: 0.75 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), bMat);
      body.scale.set(0.85, 0.78, 1.9);
      const breast = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), brMat);
      breast.scale.set(0.8, 0.65, 1.35);
      breast.position.set(0, -0.025, 0.04);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), bMat);
      head.position.set(0, 0.032, 0.16);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.065, 6), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 }));
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.028, 0.22);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), wMat);
      tail.scale.set(1.0, 1.0, 0.16);
      tail.rotation.x = -Math.PI / 2;
      tail.position.set(0, 0.01, -0.2);

      const lw = new THREE.Mesh(birdWingGeo, wMat);
      lw.position.set(0.03, 0.02, 0.04);
      const rw = new THREE.Mesh(birdWingGeo, wMat);
      rw.scale.x = -1;
      rw.position.set(-0.03, 0.02, 0.04);

      bird.add(body, breast, head, beak, tail, lw, rw);
      bird.userData = {
        lw,
        rw,
        angle: (i / 4) * Math.PI * 2,
        radius: 9.5 + i * 2.4,
        height: 6.8 + (i % 2) * 1.65,
        speed: 0.24 + i * 0.035,
      };
      this.birds.push(bird);
      this.scene.add(bird);
    }
  }

  /** All 7 unlockable garden decorations crafted in the same cohesive semi-realistic style */
  _initUnlockableDecorations() {
    const woodPBR = createWoodPBR('#9c6a3c', '#593718');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodPBR.map, bumpMap: woodPBR.bumpMap, bumpScale: 0.035, roughness: 0.8 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.82, roughness: 0.25 });
    const stonePBR = createStonePBR('#b8b0a4', '#5b7e3e');
    const stoneMat = new THREE.MeshStandardMaterial({ map: stonePBR.map, bumpMap: stonePBR.bumpMap, bumpScale: 0.045, roughness: 0.86 });

    // 1. Fairy Mushrooms (2 levels)
    const mushGroup = new THREE.Group();
    const stemMat = new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.85 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc8372d, roughness: 0.38 });
    const gillMat = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xfaf5eb, roughness: 0.65 });
    [[-2.18, 1.38, 1.0], [-2.55, 1.04, 0.72], [-1.92, 1.68, 0.64]].forEach(([x, z, s], idx) => {
      const m = new THREE.Group();
      const sCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(idx === 1 ? 0.02 : -0.02, 0.14, 0.01),
        new THREE.Vector3(0, 0.27, 0),
      ]);
      const st = new THREE.Mesh(createTaperedTubeGeometry(sCurve, 10, (t) => THREE.MathUtils.lerp(0.095, 0.055, t), 10), stemMat);
      st.castShadow = true;
      const gills = new THREE.Mesh(new THREE.CircleGeometry(0.19, 16), gillMat);
      gills.rotation.x = Math.PI / 2;
      gills.position.y = 0.255;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
      cap.position.y = 0.25;
      cap.scale.set(1, 0.78, 1);
      cap.castShadow = true;
      for (const [sx, sy, sz, sr] of [[0.08, 0.36, 0.07, 0.032], [-0.09, 0.34, 0.08, 0.026], [0.02, 0.39, -0.07, 0.028], [-0.07, 0.32, -0.1, 0.022]]) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(sr, 7, 6), spotMat);
        sp.position.set(sx, sy, sz);
        sp.scale.set(1, 0.45, 1);
        m.add(sp);
      }
      m.add(st, gills, cap);
      m.position.set(x, 0, z);
      m.scale.setScalar(s);
      mushGroup.add(m);
    });
    mushGroup.visible = false;
    this.decorations.mushrooms = mushGroup;
    this.scene.add(mushGroup);

    // 2. Cedar Shingled Birdhouse (4 levels)
    const bh = new THREE.Group();
    const bhPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 2.2, 12), woodMat);
    bhPole.position.y = 1.1;
    bhPole.castShadow = true;
    const house = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.56, 0.52), new THREE.MeshStandardMaterial({ color: 0xe6d4b5, roughness: 0.78 }));
    house.position.y = 2.3;
    house.castShadow = true;
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6e472d, bumpMap: woodPBR.bumpMap, bumpScale: 0.04, roughness: 0.85 });
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.66), roofMat);
    roofL.position.set(-0.18, 2.68, 0);
    roofL.rotation.z = 0.68;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.66), roofMat);
    roofR.position.set(0.18, 2.68, 0);
    roofR.rotation.z = -0.68;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshBasicMaterial({ color: 0x24140a }));
    hole.position.set(0, 2.33, 0.262);
    const holeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 8, 16), woodMat);
    holeTrim.position.set(0, 2.33, 0.262);
    const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), woodMat);
    perch.rotation.x = Math.PI / 2;
    perch.position.set(0, 2.18, 0.32);
    bh.add(bhPole, house, roofL, roofR, hole, holeTrim, perch);
    bh.position.set(2.95, 0, -1.95);
    bh.rotation.y = -0.5;
    bh.visible = false;
    this.decorations.birdhouse = bh;
    this.scene.add(bh);

    // 3. Rainbow Pinwheel with curved silk-style sails & brass hub (6 levels)
    const pw = new THREE.Group();
    const pwStick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.52, 10), woodMat);
    pwStick.position.y = 0.76;
    pwStick.castShadow = true;
    this.pinwheelBlades = new THREE.Group();
    this.pinwheelBlades.position.set(0, 1.5, 0.06);
    const pwColors = [0xe05252, 0xf2b632, 0x62b042, 0x2f88c7, 0x7b56b3, 0xeb7f3d];
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.quadraticCurveTo(0.18, 0.08, 0.34, 0.0);
    sailShape.quadraticCurveTo(0.24, 0.22, 0.06, 0.24);
    sailShape.closePath();
    const sailGeo = new THREE.ShapeGeometry(sailShape);
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(
        sailGeo,
        new THREE.MeshStandardMaterial({ color: pwColors[i], side: THREE.DoubleSide, roughness: 0.45 })
      );
      blade.rotation.z = (i / 6) * Math.PI * 2;
      blade.rotation.y = 0.22;
      this.pinwheelBlades.add(blade);
    }
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), brassMat);
    hub.position.z = 0.02;
    this.pinwheelBlades.add(hub);
    pw.add(pwStick, this.pinwheelBlades);
    pw.position.set(2.22, 0, 1.38);
    pw.visible = false;
    this.decorations.pinwheel = pw;
    this.scene.add(pw);

    // 4. Reflective Stone-Rimmed Lotus Pond with notched lily pads & sculpted lotus flower (8 levels)
    const pond = new THREE.Group();
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x2d8fb8,
      roughness: 0.08,
      metalness: 0.12,
      reflectivity: 0.92,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.12, 32), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.045;
    pond.add(water);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.18 + (i % 3) * 0.045, 10, 8), stoneMat);
      st.scale.set(1.25, 0.56, 0.96);
      st.position.set(Math.cos(a) * 1.12, 0.055, Math.sin(a) * 1.12);
      st.rotation.y = a;
      st.castShadow = true;
      st.receiveShadow = true;
      pond.add(st);
    }
    const padMat = new THREE.MeshStandardMaterial({ color: 0x3b8c3b, roughness: 0.48, side: THREE.DoubleSide });
    const lotusPetalPBR = createPetalPBR('#ec4899', '#fbcfe8', '#fef08a');
    const lotusPetalMat = new THREE.MeshStandardMaterial({ map: lotusPetalPBR.map, side: THREE.DoubleSide, roughness: 0.42 });
    [[-0.24, 0.18, 0.25, true], [0.28, -0.22, 0.19, false]].forEach(([px, pz, pr, hasFlower]) => {
      const padGeo = new THREE.CircleGeometry(pr, 20, 0.18, Math.PI * 1.88);
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(px, 0.062, pz);
      pond.add(pad);
      if (hasFlower) {
        const lotus = new THREE.Group();
        const lpGeo = new THREE.PlaneGeometry(0.08, 0.14, 2, 4);
        lpGeo.translate(0, 0.07, 0);
        for (let l = 0; l < 8; l++) {
          const p = new THREE.Mesh(lpGeo, lotusPetalMat);
          p.rotation.order = 'YXZ';
          p.rotation.y = (l / 8) * Math.PI * 2;
          p.rotation.x = 0.85;
          lotus.add(p);
        }
        lotus.position.set(px, 0.075, pz);
        pond.add(lotus);
      }
    });
    pond.position.set(-3.4, 0, -2.5);
    pond.visible = false;
    this.decorations.pond = pond;
    this.scene.add(pond);

    // 5. Wrought-Iron Glass Garden Lanterns (10 levels)
    const lanterns = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, metalness: 0.78, roughness: 0.35 });
    [[-2.2, 2.25], [2.2, 2.25], [-2.7, -1.6], [2.7, -1.6]].forEach(([x, z]) => {
      const l = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 1.08, 8), ironMat);
      stand.position.y = 0.54;
      stand.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.13, 6), ironMat);
      cap.position.y = 1.24;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 6), ironMat);
      base.position.y = 1.02;
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.095, 0.2, 6),
        new THREE.MeshPhysicalMaterial({ color: 0xfff3c4, emissive: 0xf59e0b, emissiveIntensity: 0.65, roughness: 0.15, transparent: true, opacity: 0.82 })
      );
      glass.position.y = 1.12;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowSpriteTexture('rgba(255, 232, 145, 1)', 'rgba(255, 185, 60, 0)'),
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.y = 1.12;
      glow.scale.set(0.88, 0.88, 1);
      l.add(stand, base, glass, cap, glow);
      l.position.set(x, 0, z);
      lanterns.add(l);
    });
    lanterns.visible = false;
    this.decorations.lanterns = lanterns;
    this.scene.add(lanterns);

    // 6. Timber Rose Archway wrapped with leafy vines (12 levels)
    const arch = new THREE.Group();
    const archCurve = new THREE.TorusGeometry(2.3, 0.085, 10, 36, Math.PI);
    const archTube = new THREE.Mesh(archCurve, woodMat);
    archTube.position.set(0, 0.9, -2.1);
    archTube.castShadow = true;
    arch.add(archTube);
    const archTube2 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.055, 8, 36, Math.PI), woodMat);
    archTube2.position.set(0, 0.9, -2.42);
    arch.add(archTube2);

    const vineLeafTex = createTreeFoliageTexture(['#2d6a2e', '#46913c', '#5ca848'], 88);
    const vineCardMat = new THREE.MeshStandardMaterial({ map: vineLeafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
    const rosePBR = createPetalPBR('#e11d48', '#fda4af', '#fef08a');
    const roseMat = new THREE.MeshStandardMaterial({ map: rosePBR.map, side: THREE.DoubleSide, roughness: 0.45 });
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      const vx = Math.cos(a) * 2.3;
      const vy = 0.9 + Math.sin(a) * 2.3;
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.65), vineCardMat);
      leaf.position.set(vx, vy, -2.18);
      leaf.rotation.set(0.3, a, i * 0.6);
      arch.add(leaf);
      if (i % 2 === 0) {
        const rose = new THREE.Group();
        for (let p = 0; p < 5; p++) {
          const pet = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), roseMat);
          pet.scale.set(1, 0.55, 0.85);
          const pa = (p / 5) * Math.PI * 2;
          pet.position.set(Math.cos(pa) * 0.05, Math.sin(pa) * 0.05, 0);
          rose.add(pet);
        }
        rose.position.set(vx, vy, -2.0);
        arch.add(rose);
      }
    }
    arch.visible = false;
    this.decorations.arch = arch;
    this.scene.add(arch);

    // 7. Carved Stone & Gold Tiered Fountain (unlocked at Level 15!)
    const trophy = new THREE.Group();
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.36, 24), stoneMat);
    fBase.position.y = 0.18;
    fBase.castShadow = true;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.34, 0.24, 24), stoneMat);
    basin.position.y = 0.48;
    const fWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.53, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.08, clearcoat: 1.0, reflectivity: 0.9 })
    );
    fWater.rotation.x = -Math.PI / 2;
    fWater.position.y = 0.58;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.44, 16), stoneMat);
    pedestal.position.y = 0.72;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: 0xf4c430, metalness: 0.88, roughness: 0.18, emissive: 0x996515, emissiveIntensity: 0.25 })
    );
    star.position.y = 1.12;
    trophy.add(fBase, basin, fWater, pedestal, star);
    trophy.position.set(3.45, 0, -0.35);
    trophy.visible = false;
    trophy.userData = { star };
    this.decorations.trophy = trophy;
    this.scene.add(trophy);
  }

  _initAmbientSparkles() {
    const count = 42;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 7.8;
      positions[i * 3 + 1] = 0.85 + Math.random() * 4.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 5.8;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.14,
      map: createGlowSpriteTexture('rgba(255, 248, 198, 1)', 'rgba(255, 215, 95, 0)'),
      transparent: true,
      opacity: 0.45,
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
    const targetPBR = t > 0.35 ? this.soilWetPBR : this.soilDryPBR;
    if (this.bedSoilMat.map !== targetPBR.map) {
      this.bedSoilMat.map = targetPBR.map;
      this.bedSoilMat.bumpMap = targetPBR.bumpMap;
      this.bedSoilMat.needsUpdate = true;
    }
    const shade = THREE.MathUtils.lerp(1.0, 0.72, t);
    this.bedSoilMat.color.setRGB(shade, shade * 0.94, shade * 0.88);
    this.bedSoilMat.roughness = THREE.MathUtils.lerp(0.96, 0.48, t);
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
    this.grassUniforms.uTime.value = elapsed;
    this.rayUniforms.uTime.value = elapsed;
    this.pondWaterUniforms.uTime.value = elapsed;

    // Gentle high-altitude cloud drift (flanking sun corridor clouds sway gently so they never cover the sun!)
    for (const c of this.clouds) {
      const d = c.userData;
      if (d.minX !== null && d.maxX !== null) {
        const span = (d.maxX - d.minX) * 0.5;
        const mid = (d.maxX + d.minX) * 0.5;
        c.position.x = mid + Math.sin(elapsed * d.speed * 0.25 + d.phase) * span;
      } else {
        c.position.x += d.speed * dt;
        if (c.position.x > 34) c.position.x = -34;
      }
      c.position.y = d.baseY + Math.sin(elapsed * 0.3 + d.phase) * 0.22;
    }

    // Gentle tree foliage sway
    for (const t of this.trees) {
      t.userData.canopy.rotation.z = Math.sin(elapsed * 0.95 + t.userData.phase) * 0.025;
      t.userData.canopy.rotation.x = Math.cos(elapsed * 0.72 + t.userData.phase) * 0.014;
    }

    // Meadow wildflowers gently nod in breeze
    for (const f of this.meadowFlowers) {
      f.rotation.z = Math.sin(elapsed * 1.65 + f.userData.phase) * 0.055;
    }

    // Count active un-puffed shade clouds (Level 9 dims rays softly until clouds cleared!)
    let unpuffedShade = 0;
    for (const sc of this.shadeClouds) {
      if (sc.visible && !sc.userData.puffed) unpuffedShade++;
    }
    const cloudBlock = unpuffedShade > 0 ? Math.max(0.18, 1 - unpuffedShade * 0.28) : 1.0;

    // Smooth sunlight rays & atmospheric sky glow
    const desiredSun = this.darkGermination ? 0.0 : (this.sunActive ? 1.0 : 0.42) * cloudBlock;
    this.sunIntensityFactor = THREE.MathUtils.lerp(this.sunIntensityFactor, desiredSun, 1 - Math.exp(-dt * 4));

    const pulse = 1 + Math.sin(elapsed * 1.8) * 0.025;
    this.sunGroup.scale.setScalar(pulse);
    this.sunGlowInner.material.opacity = this.darkGermination ? 0.08 : THREE.MathUtils.lerp(0.62, 0.95, this.sunIntensityFactor);
    this.sunGlow.material.opacity = this.darkGermination ? 0.06 : THREE.MathUtils.lerp(0.32, 0.62, this.sunIntensityFactor);
    this.sunLight.intensity = this.darkGermination ? 0.55 : THREE.MathUtils.lerp(1.35, 2.25, this.sunIntensityFactor);
    this.frontFillLight.intensity = this.darkGermination ? 0.35 : THREE.MathUtils.lerp(0.75, 0.98, this.sunIntensityFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, this.darkGermination ? 0.45 : 0.88, dt * 4);

    // Sky atmospheric color mood shift for dark germination lab (Level 5)
    this.skyMat.uniforms.zenithColor.value.lerp(new THREE.Color(this.darkGermination ? 0x182b47 : 0x2878c8), dt * 3.5);
    this.skyMat.uniforms.midColor.value.lerp(new THREE.Color(this.darkGermination ? 0x3b4d66 : 0x7ac1f0), dt * 3.5);
    this.skyMat.uniforms.horizonColor.value.lerp(new THREE.Color(this.darkGermination ? 0x64748b : 0xfff1d6), dt * 3.5);
    this.skyMat.uniforms.sunGlowAmt.value = THREE.MathUtils.lerp(this.skyMat.uniforms.sunGlowAmt.value, this.darkGermination ? 0.05 : 0.65 + this.sunIntensityFactor * 0.35, dt * 3.5);
    this.cloudMat.uniforms.dimFactor.value = THREE.MathUtils.lerp(this.cloudMat.uniforms.dimFactor.value, this.darkGermination ? 0.46 : 1.0, dt * 3.5);
    this.scene.fog.color.lerp(new THREE.Color(this.darkGermination ? 0x45556c : 0xd6ecfb), dt * 3.5);

    // Soft golden volumetric sunlight rays
    for (const b of this.sunRayBeams) {
      const wave = 0.84 + Math.sin(elapsed * 1.4 + b.phase) * 0.16;
      b.mat.uniforms.uOpacity.value = this.sunIntensityFactor * 0.115 * b.weight * wave;
    }

    // Golden morning dust motes drifting inside the sunlight volume
    if (this.dustMotes) {
      const mArr = this.dustMotes.geometry.attributes.position.array;
      const mBase = this.dustMotes.userData.base;
      const mPh = this.dustMotes.userData.phases;
      for (let i = 0; i < mPh.length; i++) {
        mArr[i * 3] = mBase[i * 3] + Math.sin(elapsed * 0.45 + mPh[i]) * 0.25;
        mArr[i * 3 + 1] = mBase[i * 3 + 1] + Math.sin(elapsed * 0.65 + mPh[i] * 1.3) * 0.22;
      }
      this.dustMotes.geometry.attributes.position.needsUpdate = true;
      this.dustMotes.material.opacity = this.sunIntensityFactor * 0.56;
    }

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

    // Cutaway soil underground window smooth slide
    this.rootViewAmount = THREE.MathUtils.lerp(this.rootViewAmount, this.targetRootView, 1 - Math.exp(-dt * 5.0));
    this.frontShutter.position.y = THREE.MathUtils.lerp(0.39, -0.44, this.rootViewAmount);
    this.frontShutter.visible = this.rootViewAmount < 0.96;
    this.frontSoilHalf.position.y = THREE.MathUtils.lerp(0.36, -0.44, this.rootViewAmount);
    this.frontSoilHalf.visible = this.rootViewAmount < 0.96;
    this.rootGlass.material.opacity = this.rootViewAmount * 0.14;
    this.rootFillLight.intensity = this.rootViewAmount * 1.65;

    // Air breeze ribbons
    if (this.airActiveTimer > 0) {
      this.airActiveTimer -= dt;
      const alpha = Math.min(1, this.airActiveTimer * 1.2) * 0.65;
      this.airRibbons.forEach((r, idx) => {
        r.material.opacity = alpha * (0.45 + 0.35 * Math.sin(elapsed * 5 + idx));
        r.position.x = Math.sin(elapsed * 2.8 + idx) * 0.75;
      });
    } else {
      this.airRibbons.forEach((r) => { r.material.opacity = 0; });
    }

    // Butterflies natural flutter + banking glide
    for (const b of this.butterflies) {
      const d = b.userData;
      d.angle += d.speed * dt;
      // Alternating rapid flutter bursts and brief sunlit glide
      const glideWave = 0.65 + 0.35 * Math.sin(elapsed * 1.8 + d.phase);
      const wingAng = Math.sin(elapsed * d.flapSpeed + d.phase) * 0.92 * glideWave;
      d.lwPivot.rotation.z = wingAng;
      d.rwPivot.rotation.z = -wingAng;

      if (this.plantBloomed && d.attractedToFlower) {
        const r = 0.72 + Math.sin(elapsed * 1.2 + d.phase) * 0.22;
        const tx = this.plantTopPosition.x + Math.cos(d.angle * 1.55) * r;
        const tz = this.plantTopPosition.z + Math.sin(d.angle * 1.55) * r;
        const ty = this.plantTopPosition.y + 0.26 + Math.sin(elapsed * 2.8 + d.phase) * 0.22;
        b.position.lerp(new THREE.Vector3(tx, ty, tz), dt * 2.2);
        b.lookAt(tx - Math.sin(d.angle * 1.55), ty, tz + Math.cos(d.angle * 1.55));
      } else {
        const tx = Math.cos(d.angle) * d.radius;
        const tz = Math.sin(d.angle) * d.radius * 0.72;
        const ty = d.height + Math.sin(elapsed * 2.2 + d.phase) * 0.34;
        b.position.set(tx, ty, tz);
        b.lookAt(
          tx - Math.sin(d.angle) * 0.5,
          ty + Math.cos(elapsed * 2.2 + d.phase) * 0.08,
          tz + Math.cos(d.angle) * 0.35
        );
      }
      b.rotation.z += Math.sin(elapsed * 2.0 + d.phase) * 0.14;
    }

    // Honeybees hovering near bloomed flower (clean vertical wing flap pivots!)
    for (const bee of this.bees) {
      const d = bee.userData;
      d.angle += dt * 1.9;
      const wf = Math.sin(elapsed * 42 + d.phase) * 0.65;
      d.lw.rotation.z = wf;
      d.rw.rotation.z = -wf;
      const center = this.plantBloomed ? this.plantTopPosition : new THREE.Vector3(2.4, 1.35, 1.1);
      const r = this.plantBloomed ? 0.58 : 0.92;
      const x = center.x + Math.cos(d.angle) * r;
      const z = center.z + Math.sin(d.angle) * r;
      const y = center.y + 0.16 + Math.sin(elapsed * 4.2 + d.phase) * 0.12;
      bee.position.lerp(new THREE.Vector3(x, y, z), dt * 3.0);
      bee.lookAt(center);
    }

    // Dragonfly figure-8 hover
    if (this.dragonfly) {
      const d = this.dragonfly.userData;
      d.angle += dt * 0.92;
      const x = Math.sin(d.angle) * 1.8 - 2.6;
      const z = Math.sin(d.angle * 2.0) * 0.9 - 1.6;
      const y = 1.05 + Math.sin(elapsed * 3.2) * 0.14;
      this.dragonfly.position.set(x, y, z);
      this.dragonfly.lookAt(x + Math.cos(d.angle) * 0.5, y, z + Math.cos(d.angle * 2.0) * 0.4);
      const dw = Math.sin(elapsed * 46) * 0.38;
      d.wings[0].rotation.z = dw;
      d.wings[1].rotation.z = -dw;
      d.wings[2].rotation.z = -dw * 0.78;
      d.wings[3].rotation.z = dw * 0.78;
    }

    // Ladybug strolling along the front-left cedar coping rail
    for (const lady of this.ladybugs) {
      const t = elapsed * 0.22;
      lady.position.x = -0.94 + Math.sin(t) * 0.42;
      lady.rotation.y = Math.cos(t) > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    // Overhead songbirds gliding gracefully
    for (const bird of this.birds) {
      const d = bird.userData;
      d.angle += d.speed * dt;
      const flap = Math.sin(elapsed * 6.2 + d.angle) * 0.48 * (0.65 + 0.35 * Math.sin(elapsed * 0.9 + d.angle));
      d.lw.rotation.z = flap;
      d.rw.rotation.z = -flap;
      const x = Math.cos(d.angle) * d.radius;
      const z = Math.sin(d.angle) * d.radius - 2.0;
      const y = d.height + Math.sin(elapsed * 1.2 + d.angle) * 0.28;
      bird.position.set(x, y, z);
      bird.lookAt(x - Math.sin(d.angle), y, z + Math.cos(d.angle));
    }

    // Unlockable pinwheel spin & fountain star bob
    if (this.decorations.pinwheel.visible) {
      this.pinwheelBlades.rotation.z += dt * (this.airActiveTimer > 0 ? 7.5 : 2.1);
    }
    if (this.decorations.trophy.visible) {
      this.decorations.trophy.userData.star.rotation.y += dt * 1.25;
      this.decorations.trophy.userData.star.position.y = 1.12 + Math.sin(elapsed * 2.2) * 0.06;
    }

    // Subtle celebration pollen sparkles
    if (this.celebrationTimer > 0) this.celebrationTimer -= dt;
    const spArr = this.sparkles.geometry.attributes.position.array;
    const base = this.sparkles.userData.basePositions;
    const phases = this.sparkles.userData.phases;
    for (let i = 0; i < phases.length; i++) {
      spArr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(elapsed * 1.3 + phases[i]) * 0.32;
    }
    this.sparkles.geometry.attributes.position.needsUpdate = true;
    this.sparkles.material.opacity = this.celebrationTimer > 0 ? 0.92 : (this.plantBloomed ? 0.42 : 0.22);
  }
}
