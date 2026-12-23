import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededRandom(seed = 1) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Deterministic smooth 2D hash noise for terrain, mountains, and PBR height maps */
export function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function smoothNoise2D(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm2D(x, y, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += smoothNoise2D(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

/** Shared tapered curved tube builder for natural roots, stems, trunks, branches, and petioles */
export function createTaperedTubeGeometry(curve, tubularSegments = 24, radiusFn = () => 0.05, radialSegments = 8) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const radius = Math.max(0.002, radiusFn(t));

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = p.x + radius * normal.x;
      vertex.y = p.y + radius * normal.y;
      vertex.z = p.z + radius * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(j / radialSegments, t);
    }
  }

  for (let j = 1; j <= tubularSegments; j++) {
    for (let i = 1; i <= radialSegments; i++) {
      const a = (radialSegments + 1) * (j - 1) + (i - 1);
      const b = (radialSegments + 1) * j + (i - 1);
      const c = (radialSegments + 1) * j + i;
      const d = (radialSegments + 1) * (j - 1) + i;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function finalizeTexture(canvas, { repeat = [1, 1], colorSpace = THREE.SRGBColorSpace, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat[0] === 1 && repeat[1] === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = repeat[0] === 1 && repeat[1] === 1 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = colorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Generates a lightweight procedural sky-meadow-sun PMREM environment map (zero external files!) */
export function createGardenEnvironmentMap(renderer) {
  if (!renderer) return null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  // Sky dome gradient matching morning garden
  const skyGeo = new THREE.SphereGeometry(20, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topCol: { value: new THREE.Color(0x4ba4f0) },
      horizonCol: { value: new THREE.Color(0xfff4db) },
      groundCol: { value: new THREE.Color(0x4f7d3a) },
      sunDir: { value: new THREE.Vector3(-0.08, 0.28, -0.95).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topCol;
      uniform vec3 horizonCol;
      uniform vec3 groundCol;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col = y > 0.0
          ? mix(horizonCol, topCol, pow(clamp(y, 0.0, 1.0), 0.55))
          : mix(horizonCol * 0.72, groundCol, pow(clamp(-y, 0.0, 1.0), 0.45));
        float sunAmt = max(0.0, dot(normalize(vDir), sunDir));
        col += vec3(1.0, 0.92, 0.68) * pow(sunAmt, 36.0) * 1.4;
        col += vec3(1.0, 0.95, 0.80) * pow(sunAmt, 6.0) * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Warm soft sun bounce panel for nice crisp metal highlights
  const sunPanel = new THREE.Mesh(
    new THREE.SphereGeometry(2.5, 12, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 3.6, 2.7) })
  );
  sunPanel.position.set(-2, 6, -15);
  envScene.add(sunPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  skyGeo.dispose();
  skyMat.dispose();
  sunPanel.geometry.dispose();
  sunPanel.material.dispose();
  return rt.texture;
}

/** Rich 512px PBR grass texture set (albedo + bump + subtle roughness variation) */
export function createGrassPBR() {
  const size = 512;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(42);

  ctx.fillStyle = '#538e3d';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  // Soft sunlit & mossy ground patches (wrapped seamlessly!)
  for (let i = 0; i < 200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 20 + rng() * 68;
    const tone = rng();
    const color =
      tone > 0.62 ? 'rgba(126, 178, 72, 0.22)' :
      tone > 0.3 ? 'rgba(56, 108, 42, 0.22)' :
      'rgba(142, 134, 72, 0.14)'; // tiny sunlit dry turf warmth

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(83,142,61,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Dense natural woven grass blades with paired bump highlights
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const h = 6 + rng() * 14;
    const lean = (rng() - 0.5) * 9;
    const tone = rng();
    ctx.strokeStyle =
      tone > 0.78 ? '#87be50' :
      tone > 0.52 ? '#619e42' :
      tone > 0.22 ? '#447e34' :
      '#356728';
    ctx.lineWidth = 0.9 + rng() * 1.3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.45, y - h * 0.55, x + lean, y - h);
    ctx.stroke();

    const bv = tone > 0.5 ? 'rgba(215,215,215,0.45)' : 'rgba(55,55,55,0.42)';
    bctx.strokeStyle = bv;
    bctx.lineWidth = ctx.lineWidth;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.quadraticCurveTo(x + lean * 0.45, y - h * 0.55, x + lean, y - h);
    bctx.stroke();
  }

  // Subtle clover tufts & tiny soil flecks
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const isClover = rng() > 0.45;
    if (isClover) {
      ctx.fillStyle = rng() > 0.88 ? 'rgba(248, 246, 224, 0.55)' : 'rgba(130, 186, 78, 0.42)';
      const cr = 1.6 + rng() * 2.0;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + rng() * 0.4;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * cr * 0.7, y + Math.sin(a) * cr * 0.7, cr * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(72, 50, 30, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + rng() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    map: finalizeTexture(c, { repeat: [11, 11], colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { repeat: [11, 11], colorSpace: THREE.NoColorSpace }),
  };
}

export function createGrassTexture() {
  return createGrassPBR().map;
}

/** Rich organic loam soil texture set (dry vs moist) with paired bump map */
export function createSoilPBR({ wet = false } = {}) {
  const size = 512;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(wet ? 108 : 77);

  ctx.fillStyle = wet ? '#3c2111' : '#734b2b';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Soft clumping patches
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 24;
    const tone = rng();
    if (wet) {
      ctx.fillStyle = tone > 0.5 ? 'rgba(28, 14, 7, 0.42)' : 'rgba(84, 48, 25, 0.28)';
    } else {
      ctx.fillStyle = tone > 0.5 ? 'rgba(82, 51, 27, 0.34)' : 'rgba(136, 94, 58, 0.28)';
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = tone > 0.5 ? 'rgba(55,55,55,0.3)' : 'rgba(205,205,205,0.28)';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    bctx.fill();
  }

  // Organic humus crumbs, tiny bark chips & mineral quartz grains
  for (let i = 0; i < 2600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.0 + rng() * 3.0;
    const p = rng();
    ctx.fillStyle =
      p > 0.965 ? (wet ? '#907f6f' : '#d2bfa6') :
      p > 0.9 ? (wet ? '#5f4837' : '#a99177') :
      p > 0.48 ? (wet ? '#241208' : '#4a2d17') :
      (wet ? '#593319' : '#96653c');
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.8 + rng() * 0.6), r * (0.65 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = p > 0.5 ? 'rgba(235,235,235,0.55)' : 'rgba(30,30,30,0.45)';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bctx.fill();
  }

  // Tiny dry rootlet fibers
  ctx.strokeStyle = wet ? 'rgba(110, 74, 44, 0.36)' : 'rgba(176, 134, 86, 0.38)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 5 + rng() * 14;
    const a = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.5 + (rng() - 0.5) * 4, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  return {
    map: finalizeTexture(c, { repeat: [2, 2], colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { repeat: [2, 2], colorSpace: THREE.NoColorSpace }),
  };
}

export function createSoilTexture({ wet = false } = {}) {
  return createSoilPBR({ wet }).map;
}

/** Realistic layered geological soil cross-section for the underground cutaway window */
export function createCutawaySoilTexture() {
  const w = 1024;
  const h = 512;
  const c = makeCanvas(w, h);
  const b = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(303);

  // Rich O/A topsoil -> loam B horizon -> denser pebbly subsoil
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#4f3018');
  grad.addColorStop(0.14, '#663d20');
  grad.addColorStop(0.36, '#5c361d');
  grad.addColorStop(0.68, '#4a2c19');
  grad.addColorStop(1.0, '#362116');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#7e7e7e';
  bctx.fillRect(0, 0, w, h);

  // Natural wavy soil horizons
  for (let layer = 0; layer < 5; layer++) {
    ctx.fillStyle = layer % 2 === 0 ? 'rgba(128, 84, 46, 0.16)' : 'rgba(28, 15, 7, 0.24)';
    ctx.beginPath();
    const baseY = 58 + layer * 88;
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= w; x += 28) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.015 + layer * 1.4) * 14 + Math.cos(x * 0.04 + layer) * 6);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  // Organic humus specks, pores, and layered rounded subsoil pebbles
  for (let i = 0; i < 3600; i++) {
    const x = rng() * w;
    const y = 22 + rng() * (h - 26);
    const depth = y / h;
    const isStone = rng() > (depth > 0.55 ? 0.88 : 0.96);
    if (isStone) {
      const rx = 4 + rng() * (depth * 11 + 4);
      const ry = rx * (0.55 + rng() * 0.35);
      const tone = 110 + Math.floor(rng() * 55);
      ctx.fillStyle = `rgb(${tone}, ${tone - 12}, ${tone - 26})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(x - rx * 0.2, y - ry * 0.2, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = 'rgba(240,240,240,0.85)';
      bctx.beginPath();
      bctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      bctx.fill();
    } else {
      const r = 1.2 + rng() * 4.2;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(22, 11, 5, 0.48)' : 'rgba(138, 92, 52, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.2, r * 0.85, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = rng() > 0.5 ? 'rgba(40,40,40,0.5)' : 'rgba(200,200,200,0.4)';
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // Subtle fine hair root traces embedded in cross-section dirt
  ctx.strokeStyle = 'rgba(176, 146, 102, 0.22)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 65; i++) {
    let x = rng() * w;
    let y = 18 + rng() * 140;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rng() - 0.5) * 16;
      y += 8 + rng() * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Organic turf overhang strip along top rim
  const lipGrad = ctx.createLinearGradient(0, 0, 0, 26);
  lipGrad.addColorStop(0, '#4f9138');
  lipGrad.addColorStop(1, '#366824');
  ctx.fillStyle = lipGrad;
  ctx.fillRect(0, 0, w, 12);
  for (let x = 0; x < w; x += 14) {
    ctx.beginPath();
    ctx.ellipse(x + 7, 11 + rng() * 4, 8 + rng() * 5, 6 + rng() * 8, 0, 0, Math.PI);
    ctx.fill();
  }

  return {
    map: finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { colorSpace: THREE.NoColorSpace }),
  };
}

/** Weathered cedar wood planks with grain, knots, bevel seams, and bump map */
export function createWoodPBR(base = '#b87d4b', grain = '#6f411d') {
  const size = 512;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(55);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  // Subtle plank-to-plank hue variation
  const plankH = size / 4;
  for (let p = 0; p < 4; p++) {
    ctx.fillStyle = p % 2 === 0 ? 'rgba(255, 224, 185, 0.08)' : 'rgba(55, 28, 10, 0.08)';
    ctx.fillRect(0, p * plankH, size, plankH);
  }

  // Wavy wood grain rings
  for (let i = 0; i < 190; i++) {
    const y = rng() * size;
    const freq = 0.015 + rng() * 0.03;
    const amp = 2 + rng() * 5.5;
    const alpha = 0.1 + rng() * 0.24;
    ctx.strokeStyle = grain;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.9 + rng() * 2.8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) {
      ctx.lineTo(x, y + Math.sin(x * freq + i * 0.4) * amp);
    }
    ctx.stroke();

    bctx.strokeStyle = rng() > 0.5 ? '#555555' : '#b8b8b8';
    bctx.globalAlpha = 0.35;
    bctx.lineWidth = ctx.lineWidth;
    bctx.beginPath();
    bctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) {
      bctx.lineTo(x, y + Math.sin(x * freq + i * 0.4) * amp);
    }
    bctx.stroke();
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  // Natural wood knots
  for (let k = 0; k < 5; k++) {
    const kx = 40 + rng() * (size - 80);
    const ky = Math.floor(rng() * 4) * plankH + plankH * 0.5 + (rng() - 0.5) * 32;
    const kr = 8 + rng() * 12;
    for (let ring = 4; ring >= 1; ring--) {
      ctx.strokeStyle = 'rgba(72, 38, 14, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * (ring * 0.55), kr * (ring * 0.28), (rng() - 0.5) * 0.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Plank shadow seams & subtle bevel highlights
  for (let y = plankH; y < size; y += plankH) {
    ctx.fillStyle = 'rgba(42, 20, 8, 0.58)';
    ctx.fillRect(0, y - 3, size, 6);
    ctx.fillStyle = 'rgba(255, 224, 185, 0.22)';
    ctx.fillRect(0, y + 3, size, 3);

    bctx.fillStyle = '#141414';
    bctx.fillRect(0, y - 3, size, 6);
  }

  return {
    map: finalizeTexture(c, { repeat: [1, 1], colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { repeat: [1, 1], colorSpace: THREE.NoColorSpace }),
  };
}

export function createWoodTexture(base = '#b87d4b', grain = '#6f411d') {
  return createWoodPBR(base, grain).map;
}

/** Deep furrowed tree bark PBR texture set */
export function createBarkPBR() {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(99);

  ctx.fillStyle = '#5c402c';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const x = rng() * size;
    const width = 2 + rng() * 6;
    const dark = rng() > 0.45;
    ctx.strokeStyle = dark ? 'rgba(42, 26, 16, 0.6)' : 'rgba(120, 92, 64, 0.35)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 20) {
      ctx.lineTo(x + Math.sin(y * 0.04 + i) * 5, y);
    }
    ctx.stroke();

    bctx.strokeStyle = dark ? 'rgba(20,20,20,0.65)' : 'rgba(225,225,225,0.45)';
    bctx.lineWidth = width;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    for (let y = 0; y <= size; y += 20) {
      bctx.lineTo(x + Math.sin(y * 0.04 + i) * 5, y);
    }
    bctx.stroke();
  }

  // Subtle green moss flecks on bark
  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    const y = size * 0.55 + rng() * size * 0.45;
    ctx.fillStyle = 'rgba(84, 118, 52, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rng() * 10, 8 + rng() * 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeTexture(c, { repeat: [1, 2], colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { repeat: [1, 2], colorSpace: THREE.NoColorSpace }),
  };
}

/** Mossy weathered river stone PBR texture set */
export function createStonePBR(baseHex = '#9a968c', mossHex = '#5d8242') {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(212);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 2 + rng() * 12;
    const tone = rng();
    ctx.fillStyle =
      tone > 0.88 ? 'rgba(235, 232, 224, 0.22)' :
      tone > 0.45 ? 'rgba(72, 70, 64, 0.18)' :
      'rgba(130, 122, 108, 0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.2, r * 0.85, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    bctx.fillStyle = tone > 0.5 ? 'rgba(215,215,215,0.28)' : 'rgba(55,55,55,0.28)';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.75, 0, Math.PI * 2);
    bctx.fill();
  }

  // Soft mossy patches
  for (let i = 0; i < 18; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 10 + rng() * 24;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, mossHex + '66');
    grad.addColorStop(1, mossHex + '00');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeTexture(c, { repeat: [1, 1], colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { repeat: [1, 1], colorSpace: THREE.NoColorSpace }),
  };
}

/** Realistic detailed plant leaf texture with midrib, pinnate veins, mottling & bump map */
export function createLeafPBR(colorA = '#58c04a', colorB = '#2b762d') {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(144);

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, colorB);
  grad.addColorStop(0.35, colorA);
  grad.addColorStop(1, '#79d65d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, size, size);

  // Subtle cellular chlorophyll mottling
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 8 + rng() * 24;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(180, 238, 120, 0.12)' : 'rgba(28, 72, 26, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slight edge blush / margin warmth
  const sideGrad = ctx.createLinearGradient(0, 0, size, 0);
  sideGrad.addColorStop(0, 'rgba(34, 82, 28, 0.25)');
  sideGrad.addColorStop(0.5, 'rgba(255, 255, 200, 0.08)');
  sideGrad.addColorStop(1, 'rgba(34, 82, 28, 0.25)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, size, size);

  // Raised pale midrib
  ctx.strokeStyle = 'rgba(218, 252, 175, 0.72)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size / 2, size);
  ctx.lineTo(size / 2, 0);
  ctx.stroke();

  bctx.strokeStyle = '#f0f0f0';
  bctx.lineWidth = 7;
  bctx.beginPath();
  bctx.moveTo(size / 2, size);
  bctx.lineTo(size / 2, 0);
  bctx.stroke();

  // Arcing lateral pinnate veins + fine sub-veins
  for (let y = 26; y < size; y += 26) {
    ctx.strokeStyle = 'rgba(210, 248, 165, 0.45)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(size / 2, y + 18);
    ctx.quadraticCurveTo(size * 0.26, y + 4, 8, y - 16);
    ctx.moveTo(size / 2, y + 18);
    ctx.quadraticCurveTo(size * 0.74, y + 4, size - 8, y - 16);
    ctx.stroke();

    bctx.strokeStyle = '#d4d4d4';
    bctx.lineWidth = 2.8;
    bctx.beginPath();
    bctx.moveTo(size / 2, y + 18);
    bctx.quadraticCurveTo(size * 0.26, y + 4, 8, y - 16);
    bctx.moveTo(size / 2, y + 18);
    bctx.quadraticCurveTo(size * 0.74, y + 4, size - 8, y - 16);
    bctx.stroke();
  }

  return {
    map: finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { colorSpace: THREE.NoColorSpace }),
  };
}

export function createLeafTexture(colorA = '#58c04a', colorB = '#2b762d') {
  return createLeafPBR(colorA, colorB).map;
}

/** Silky flower petal texture with nectar throat gradient, delicate veins, and micro-bump */
export function createPetalPBR(outerHex = '#ff5e97', innerHex = '#ffa6c9', throatHex = '#fff1b8') {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');

  // UV y=0 is bottom (base attached to receptacle), y=size is top (tip)
  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, throatHex);
  grad.addColorStop(0.2, innerHex);
  grad.addColorStop(0.75, outerHex);
  grad.addColorStop(1.0, outerHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Delicate radiating longitudinal silk veins
  for (let i = -7; i <= 7; i++) {
    const spread = i / 7;
    ctx.strokeStyle = i === 0 ? 'rgba(255, 255, 240, 0.25)' : 'rgba(110, 40, 60, 0.12)';
    ctx.lineWidth = i === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + spread * 14, size);
    ctx.quadraticCurveTo(size * 0.5 + spread * 78, size * 0.45, size * 0.5 + spread * 108, 0);
    ctx.stroke();

    bctx.strokeStyle = 'rgba(215,215,215,0.45)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(size * 0.5 + spread * 14, size);
    bctx.quadraticCurveTo(size * 0.5 + spread * 78, size * 0.45, size * 0.5 + spread * 108, 0);
    bctx.stroke();
  }

  return {
    map: finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { colorSpace: THREE.NoColorSpace }),
  };
}

/** Alpha-cutout botanical foliage cluster for natural light-filtering broadleaf tree canopies */
export function createTreeFoliageTexture(palette = ['#3f8c36', '#56ab43', '#73c452', '#2d6c29'], seed = 7) {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = seededRandom(seed);
  ctx.clearRect(0, 0, size, size);

  // Fine twig skeleton inside cluster
  ctx.strokeStyle = '#4e3522';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.92);
  ctx.quadraticCurveTo(size * 0.48, size * 0.56, size * 0.52, size * 0.24);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  for (const [tx, ty, ex, ey] of [
    [0.5, 0.72, 0.22, 0.48],
    [0.5, 0.65, 0.78, 0.46],
    [0.51, 0.48, 0.28, 0.26],
    [0.51, 0.45, 0.74, 0.25],
  ]) {
    ctx.beginPath();
    ctx.moveTo(size * tx, size * ty);
    ctx.lineTo(size * ex, size * ey);
    ctx.stroke();
  }

  // Paint ~48 crisp overlapping individual oval leaves
  const leaves = [];
  for (let i = 0; i < 52; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.pow(rng(), 0.65) * size * 0.36;
    leaves.push({
      x: size * 0.5 + Math.cos(a) * d,
      y: size * 0.48 + Math.sin(a) * d * 0.92,
      ang: a + (rng() - 0.5) * 1.1,
      rx: 26 + rng() * 24,
      ry: 15 + rng() * 14,
      col: palette[Math.floor(rng() * palette.length)],
    });
  }

  leaves.forEach((lf) => {
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.ang);
    ctx.fillStyle = lf.col;
    ctx.beginPath();
    ctx.moveTo(-lf.rx, 0);
    ctx.quadraticCurveTo(0, -lf.ry * 1.45, lf.rx, 0);
    ctx.quadraticCurveTo(0, lf.ry * 1.45, -lf.rx, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle midrib highlight
    ctx.strokeStyle = 'rgba(220, 250, 165, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-lf.rx * 0.85, 0);
    ctx.lineTo(lf.rx * 0.8, 0);
    ctx.stroke();
    ctx.restore();
  });

  const tex = finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}

/** Alpha-cutout conifer pine/spruce branch spray with individual radiating needles */
export function createPineNeedleTexture(seed = 31) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = seededRandom(seed);
  ctx.clearRect(0, 0, size, size);

  // Branch stem
  ctx.strokeStyle = '#4e3522';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.lineTo(size * 0.5, size * 0.14);
  ctx.stroke();

  const colors = ['#26542b', '#2f6832', '#3f7d3a', '#4d8e41'];
  for (let i = 0; i < 190; i++) {
    const t = 0.08 + rng() * 0.84;
    const by = size * (0.94 - t * 0.8);
    const side = rng() > 0.5 ? 1 : -1;
    const spread = (1 - t * 0.72) * size * 0.42;
    const len = spread * (0.55 + rng() * 0.65);
    const ex = size * 0.5 + side * len;
    const ey = by - 14 - rng() * 26;
    ctx.strokeStyle = colors[Math.floor(rng() * colors.length)];
    ctx.lineWidth = 4.2 + rng() * 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.5, by);
    ctx.quadraticCurveTo(size * 0.5 + side * len * 0.45, by - 4, ex, ey);
    ctx.stroke();
  }

  return finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
}

/** Realistic seed coat textures (mottled kidney bean & black-cream striped sunflower) */
export function createSeedCoatTexture(type = 'bean') {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');
  const rng = seededRandom(type === 'sunflower' ? 88 : 19);

  if (type === 'sunflower') {
    ctx.fillStyle = '#2b2421';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // Classic cream-ivory longitudinal stripes
    for (let x = 14; x < size; x += 26) {
      const w = 7 + rng() * 5;
      ctx.fillStyle = '#ebe1cc';
      ctx.fillRect(x, 0, w, size);
      // Soft fuzzy edges
      ctx.fillStyle = 'rgba(43,36,33,0.45)';
      ctx.fillRect(x - 1, 0, 2, size);
      ctx.fillRect(x + w - 1, 0, 2, size);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x, 0, w, size);
    }
    // Fine lengthwise ribs
    for (let i = 0; i < 60; i++) {
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      const rx = rng() * size;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, size);
      ctx.stroke();
    }
  } else {
    // Rich warm mottled pinto/kidney bean seed coat
    const grad = ctx.createRadialGradient(size * 0.4, size * 0.4, 20, size * 0.5, size * 0.5, size * 0.7);
    grad.addColorStop(0, '#c88446');
    grad.addColorStop(0.6, '#9c5a2c');
    grad.addColorStop(1, '#6f3819');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 160; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rx = 4 + rng() * 14;
      const ry = 2 + rng() * 8;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(84, 42, 18, 0.36)' : 'rgba(225, 168, 108, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = rng() > 0.5 ? 'rgba(165,165,165,0.22)' : 'rgba(95,95,95,0.22)';
      bctx.beginPath();
      bctx.arc(x, y, rx * 0.6, 0, Math.PI * 2);
      bctx.fill();
    }
    // Natural pale hilum scar oval
    ctx.fillStyle = '#e5d4b6';
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.52, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4e2710';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  return {
    map: finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { colorSpace: THREE.NoColorSpace }),
  };
}

/** Realistic painted butterfly wing textures with venation, borders & white spot accents */
export function createButterflyWingTexture(species = 'monarch') {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const palettes = {
    monarch: { inner: '#ff8a1e', outer: '#e2580e', border: '#181412', spot: '#fff7e8', vein: '#1b1410' },
    morpho: { inner: '#00a8ff', outer: '#0056d6', border: '#18181f', spot: '#e0f6ff', vein: '#0a2f70' },
    swallowtail: { inner: '#ffe04a', outer: '#f2b705', border: '#1d1b16', spot: '#fff9d6', vein: '#221d14' },
    painted: { inner: '#ff9666', outer: '#d65a31', border: '#261812', spot: '#fff4ec', vein: '#2f1910' },
    lilac: { inner: '#c4b5fd', outer: '#7c3aed', border: '#221636', spot: '#f5f0ff', vein: '#2d1a4d' },
  };
  const pal = palettes[species] || palettes.monarch;

  // Sculpted natural butterfly forewing + hindwing silhouette (attached along x=8)
  const drawWingShape = () => {
    ctx.beginPath();
    ctx.moveTo(8, 128);
    // Forewing sweeping upward and outward
    ctx.bezierCurveTo(28, 36, 178, 6, 236, 56);
    ctx.bezierCurveTo(250, 74, 212, 122, 134, 136);
    // Hindwing gently scalloped downward
    ctx.bezierCurveTo(188, 148, 192, 206, 124, 224);
    if (species === 'swallowtail') {
      // Classic swallowtail extension
      ctx.lineTo(132, 248);
      ctx.lineTo(114, 228);
    }
    ctx.bezierCurveTo(64, 242, 16, 202, 8, 136);
    ctx.closePath();
  };

  drawWingShape();
  const grad = ctx.createRadialGradient(22, 122, 10, 120, 120, 210);
  grad.addColorStop(0, pal.outer);
  grad.addColorStop(0.28, pal.inner);
  grad.addColorStop(0.76, pal.outer);
  grad.addColorStop(1.0, pal.border);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  drawWingShape();
  ctx.clip();

  // Dark velvety outer wing border
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 34;
  drawWingShape();
  ctx.stroke();

  // Realistic wing venation radiating from body attachment
  ctx.strokeStyle = pal.vein;
  ctx.lineWidth = species === 'morpho' ? 3.5 : 5.5;
  ctx.lineCap = 'round';
  const foreVeins = [
    [16, 118, 92, 70, 218, 42],
    [16, 120, 110, 86, 230, 68],
    [16, 124, 118, 104, 208, 102],
    [16, 128, 102, 118, 174, 126],
  ];
  const hindVeins = [
    [16, 134, 96, 152, 174, 168],
    [16, 138, 92, 176, 154, 206],
    [16, 140, 74, 194, 104, 224],
    [16, 142, 48, 192, 58, 216],
  ];
  for (const [x0, y0, cx, cy, x1, y1] of [...foreVeins, ...hindVeins]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  // Subtle wing eyespot accents on Painted Lady / Swallowtail
  if (species === 'swallowtail') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(110, 194, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(106, 208, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (species === 'painted') {
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(178, 70, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(178, 70, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate white margin dots along outer border
  ctx.fillStyle = pal.spot;
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const x = THREE.MathUtils.lerp(185, 224, Math.sin(t * Math.PI)) - (t > 0.65 ? (t - 0.65) * 230 : 0);
    const y = THREE.MathUtils.lerp(36, 210, t);
    ctx.beginPath();
    ctx.arc(x, y, 4.2 + (i % 2) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
}

/** Delicate translucent veined insect wing texture for honeybees & dragonflies */
export function createInsectWingTexture() {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(235, 248, 255, 0.56)';
  ctx.beginPath();
  ctx.moveTo(6, size * 0.5);
  ctx.bezierCurveTo(22, 12, 110, 16, 122, size * 0.48);
  ctx.bezierCurveTo(116, size * 0.86, 36, size * 0.88, 6, size * 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(85, 72, 56, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.lineWidth = 1.4;
  for (const [cx, cy, x1, y1] of [
    [52, 34, 112, 38],
    [58, 52, 118, 56],
    [48, 72, 102, 74],
  ]) {
    ctx.beginPath();
    ctx.moveTo(10, size * 0.5);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  return finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
}

/** Soft perforated brass rose sprinkler face texture for watering can */
export function createRoseFaceTexture() {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d4a64c';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#3b2910';
  for (let ring = 0; ring <= 3; ring++) {
    const count = ring === 0 ? 1 : ring * 8;
    const rad = ring * 16;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(size / 2 + Math.cos(a) * rad, size / 2 + Math.sin(a) * rad, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
}

export function createGlowSpriteTexture(innerColor = 'rgba(255, 245, 185, 1)', outerColor = 'rgba(255, 210, 90, 0)') {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.28, innerColor.replace(', 1)', ', 0.72)'));
  grad.addColorStop(0.62, innerColor.replace(', 1)', ', 0.18)'));
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
}

/** Rich Fibonacci floret seed disk texture + bump map for flower centers */
export function createFlowerCenterPBR(colorA = '#5a2d0c', colorB = '#d4871d') {
  const size = 256;
  const c = makeCanvas(size, size);
  const b = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const bctx = b.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, colorA);
  grad.addColorStop(0.68, colorB);
  grad.addColorStop(1, '#facc15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const angle = i * 2.39996;
    const r = Math.sqrt(i / 240) * 116;
    const x = size / 2 + Math.cos(angle) * r;
    const y = size / 2 + Math.sin(angle) * r;
    const pr = 3.2 + (r / 116) * 2.4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 110, 0.85)' : i % 2 === 0 ? 'rgba(58, 28, 6, 0.72)' : 'rgba(130, 74, 18, 0.65)';
    ctx.beginPath();
    ctx.arc(x, y, pr, 0, Math.PI * 2);
    ctx.fill();
    bctx.fillStyle = '#ececec';
    bctx.beginPath();
    bctx.arc(x, y, pr * 0.9, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace }),
    bumpMap: finalizeTexture(b, { colorSpace: THREE.NoColorSpace }),
  };
}

export function createFlowerCenterTexture(colorA = '#5a2d0c', colorB = '#d4871d') {
  return createFlowerCenterPBR(colorA, colorB).map;
}

/** Weathered carved garden signboard texture */
export function createSignTexture(text = 'Magic Plot') {
  const w = 512;
  const h = 224;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rng = seededRandom(33);

  ctx.fillStyle = '#d8b282';
  ctx.fillRect(0, 0, w, h);

  // Fine cedar grain lines
  for (let i = 0; i < 65; i++) {
    const y = rng() * h;
    ctx.strokeStyle = 'rgba(110, 68, 32, 0.16)';
    ctx.lineWidth = 1.5 + rng() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (rng() - 0.5) * 6);
    ctx.stroke();
  }

  // Carved double border
  ctx.strokeStyle = '#6f431c';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Small painted leaf flourish on left & right
  const drawLeaf = (cx, cy, flip) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flip, 1);
    ctx.fillStyle = '#4e9138';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.quadraticCurveTo(18, -8, 4, -22);
    ctx.quadraticCurveTo(-14, -8, 0, 12);
    ctx.fill();
    ctx.restore();
  };
  drawLeaf(68, h / 2 + 2, 1);
  drawLeaf(w - 68, h / 2 + 2, -1);

  ctx.fillStyle = '#3d2410';
  ctx.font = 'bold 58px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 - 4);

  return finalizeTexture(c, { colorSpace: THREE.SRGBColorSpace });
}
