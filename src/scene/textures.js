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

export function createGrassTexture() {
  const size = 512;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = seededRandom(42);

  // Rich meadow base
  ctx.fillStyle = '#5eb84d';
  ctx.fillRect(0, 0, size, size);

  // Soft sunlit & shaded blotches
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 18 + rng() * 64;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rng() > 0.45;
    grad.addColorStop(0, bright ? 'rgba(136, 214, 78, 0.22)' : 'rgba(54, 134, 48, 0.22)');
    grad.addColorStop(1, 'rgba(94, 184, 77, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Natural grass blades
  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const h = 6 + rng() * 14;
    const lean = (rng() - 0.5) * 6;
    const tone = rng();
    ctx.strokeStyle = tone > 0.65 ? '#8be05c' : tone > 0.3 ? '#4da640' : '#3a8c34';
    ctx.lineWidth = 1 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.4, y - h * 0.5, x + lean, y - h);
    ctx.stroke();
  }

  // Subtle tiny clover flecks
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillStyle = rng() > 0.85 ? 'rgba(255, 252, 224, 0.55)' : 'rgba(155, 225, 95, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + rng() * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoilTexture({ wet = false } = {}) {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = seededRandom(wet ? 108 : 77);

  ctx.fillStyle = wet ? '#4a2b17' : '#8a5b35';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 380; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 18;
    const tone = rng();
    if (wet) {
      ctx.fillStyle = tone > 0.5 ? 'rgba(42, 22, 10, 0.35)' : 'rgba(104, 62, 34, 0.25)';
    } else {
      ctx.fillStyle = tone > 0.5 ? 'rgba(108, 69, 39, 0.3)' : 'rgba(168, 120, 74, 0.24)';
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Granules & pebbles
  for (let i = 0; i < 1400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.6;
    const p = rng();
    ctx.fillStyle =
      p > 0.94 ? (wet ? '#7a6352' : '#c6ae93') :
      p > 0.5 ? (wet ? '#2e190b' : '#5e3b1f') :
      (wet ? '#663c20' : '#a87447');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCutawaySoilTexture() {
  const w = 512;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rng = seededRandom(303);

  // Layered earth profile: topsoil -> rich loam -> subsoil with pebbles
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#7c4e2a');
  grad.addColorStop(0.24, '#6b4022');
  grad.addColorStop(0.65, '#54321c');
  grad.addColorStop(1.0, '#3e2517');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Wavy horizontal strata
  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = layer % 2 === 0 ? 'rgba(130, 84, 46, 0.16)' : 'rgba(42, 24, 13, 0.2)';
    ctx.beginPath();
    const baseY = 48 + layer * 50;
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= w; x += 32) {
      ctx.lineTo(x, baseY + Math.sin(x * 0.025 + layer) * 8);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  // Top grass lip overhang
  ctx.fillStyle = '#5ab844';
  ctx.fillRect(0, 0, w, 10);
  for (let x = 0; x < w; x += 10) {
    ctx.beginPath();
    ctx.arc(x + 5, 10, 6 + rng() * 5, 0, Math.PI);
    ctx.fill();
  }

  // Soil speckles and tiny pebbles
  for (let i = 0; i < 1200; i++) {
    const x = rng() * w;
    const y = 16 + rng() * (h - 20);
    const r = 1.2 + rng() * (y > h * 0.65 ? 5.2 : 3.0);
    ctx.fillStyle = rng() > 0.88 ? '#9c8671' : rng() > 0.5 ? 'rgba(30, 16, 8, 0.45)' : 'rgba(148, 98, 56, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.2, r * 0.8, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWoodTexture(base = '#c48349', grain = '#8c5326') {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const rng = seededRandom(55);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 80; i++) {
    const y = rng() * size;
    ctx.strokeStyle = grain;
    ctx.globalAlpha = 0.14 + rng() * 0.2;
    ctx.lineWidth = 1 + rng() * 3.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.04 + i) * 3.5);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Plank divider lines
  ctx.strokeStyle = 'rgba(60, 32, 12, 0.35)';
  ctx.lineWidth = 3;
  for (let y = 64; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLeafTexture(colorA = '#58c74a', colorB = '#2f8f34') {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Center midrib & lateral veins
  ctx.strokeStyle = 'rgba(205, 255, 165, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(size / 2, size);
  ctx.lineTo(size / 2, 0);
  ctx.stroke();

  ctx.lineWidth = 2;
  for (let y = 20; y < size; y += 18) {
    ctx.beginPath();
    ctx.moveTo(size / 2, y + 12);
    ctx.quadraticCurveTo(size * 0.28, y + 2, 6, y - 6);
    ctx.moveTo(size / 2, y + 12);
    ctx.quadraticCurveTo(size * 0.72, y + 2, size - 6, y - 6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(innerColor = 'rgba(255, 245, 185, 1)', outerColor = 'rgba(255, 210, 90, 0)') {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, innerColor.replace(', 1)', ', 0.65)'));
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFlowerCenterTexture(colorA = '#5a2d0c', colorB = '#d4871d') {
  const size = 128;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, colorA);
  grad.addColorStop(0.75, colorB);
  grad.addColorStop(1, '#ffe066');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fibonacci spiral seed pattern
  for (let i = 0; i < 160; i++) {
    const angle = i * 2.39996;
    const r = Math.sqrt(i / 160) * 56;
    const x = size / 2 + Math.cos(angle) * r;
    const y = size / 2 + Math.sin(angle) * r;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 130, 0.7)' : 'rgba(65, 32, 8, 0.65)';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(text = 'My Garden') {
  const w = 256;
  const h = 112;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e7c18c';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#9c6631';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  ctx.fillStyle = '#4e2f12';
  ctx.font = 'bold 30px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 - 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
