import * as THREE from 'three';

export interface ProceduralTextureSet {
  groundMaps: {
    moss: THREE.CanvasTexture;
    magma: THREE.CanvasTexture;
    jade: THREE.CanvasTexture;
  };
  groundBump: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  slashArc: THREE.CanvasTexture;
  petrifyCracks: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function setupTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createCobbleCanvas(
  baseHex: string,
  altHex: string,
  mortarHex: string,
  veinHex: string | null,
  seed: number,
): HTMLCanvasElement {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(seed);

  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2 === 0 ? 0 : 0);
    const offset = r % 2 === 0 ? 0 : size / (cols * 2);
    const colW = size / cols;
    for (let col = -1; col <= cols; col++) {
      const pad = 4 + rand() * 3;
      const x = col * colW + offset + pad;
      const y = r * rowH + pad;
      const w = colW - pad * 2;
      const h = rowH - pad * 2;
      const pick = rand();
      ctx.fillStyle = pick > 0.45 ? baseHex : altHex;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      // Subtle bevel highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Mottled stone grain
      for (let g = 0; g < 18; g++) {
        const gx = x + rand() * w;
        const gy = y + rand() * h;
        const gr = 3 + rand() * 14;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.04)';
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Optional moss / magma / jade seam accent
  if (veinHex) {
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 3;
    for (let i = 0; i < 20; i++) {
      const sx = rand() * size;
      const sy = Math.floor(rand() * rows) * rowH;
      ctx.globalAlpha = 0.25 + rand() * 0.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 90, sy + (rand() - 0.5) * 28);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return c;
}

function createCobbleBump(seed: number): { bump: HTMLCanvasElement; rough: HTMLCanvasElement } {
  const size = 512;
  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const rand = seededRand(seed);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const offset = r % 2 === 0 ? 0 : size / (cols * 2);
    const colW = size / cols;
    for (let col = -1; col <= cols; col++) {
      const pad = 5;
      const x = col * colW + offset + pad;
      const y = r * rowH + pad;
      const w = colW - pad * 2;
      const h = rowH - pad * 2;
      const shade = Math.floor(170 + rand() * 65);
      bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      bCtx.beginPath();
      bCtx.roundRect(x, y, w, h, 8);
      bCtx.fill();

      const rVal = Math.floor(135 + rand() * 75);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.beginPath();
      rCtx.roundRect(x, y, w, h, 8);
      rCtx.fill();
    }
  }
  return { bump, rough };
}

function createStoneBlockCanvas(isBump: boolean): HTMLCanvasElement {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(77);

  ctx.fillStyle = isBump ? '#333333' : '#2a2d33';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 2;
    const w = size / cols;
    const off = r % 2 === 0 ? 0 : w * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * w + off + 3;
      const y = r * h + 3;
      const bw = w - 6;
      const bh = h - 6;
      if (isBump) {
        const v = Math.floor(160 + rand() * 70);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
      } else {
        const v = Math.floor(68 + rand() * 24);
        ctx.fillStyle = `rgb(${v + 4},${v + 2},${v})`;
      }
      ctx.fillRect(x, y, bw, bh);

      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x + rand() * bw, y + rand() * bh, 4 + rand() * 14, 2 + rand() * 6);
      }
    }
  }
  return c;
}

function createContactShadow(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createParticleGlow(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,245,220,0.85)');
  g.addColorStop(0.7, 'rgba(255,200,120,0.2)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSlashArc(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(255,220,140,0)');
  grad.addColorStop(0.35, 'rgba(255,230,170,0.55)');
  grad.addColorStop(0.85, 'rgba(255,250,235,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.65);
  ctx.quadraticCurveTo(w * 0.55, 6, w, h * 0.5);
  ctx.quadraticCurveTo(w * 0.55, h * 0.45, 0, h * 0.85);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPetrifyCracks(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(99);
  ctx.fillStyle = '#7b8082';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(40,44,46,0.32)' : 'rgba(210,215,212,0.18)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 5 + rand() * 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(26,30,32,0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 45;
      y += (rand() - 0.5) * 45;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const mossCanvas = createCobbleCanvas('#484d4a', '#3d423f', '#1c1f1c', '#456a41', 11);
  const magmaCanvas = createCobbleCanvas('#3c3534', '#2e2726', '#19100e', '#c95218', 22);
  const jadeCanvas = createCobbleCanvas('#384448', '#2c3539', '#13191c', '#3db38b', 33);
  const { bump, rough } = createCobbleBump(44);
  const stoneColor = createStoneBlockCanvas(false);
  const stoneBump = createStoneBlockCanvas(true);

  const groundMaps = {
    moss: setupTex(mossCanvas, true, maxAnisotropy, 9, 9),
    magma: setupTex(magmaCanvas, true, maxAnisotropy, 9, 9),
    jade: setupTex(jadeCanvas, true, maxAnisotropy, 9, 9),
  };
  const groundBumpTex = setupTex(bump, false, maxAnisotropy, 9, 9);
  const groundRoughTex = setupTex(rough, false, maxAnisotropy, 9, 9);
  const stoneMapTex = setupTex(stoneColor, true, maxAnisotropy, 2, 2);
  const stoneBumpTex = setupTex(stoneBump, false, maxAnisotropy, 2, 2);
  const contactShadow = createContactShadow();
  const particleGlow = createParticleGlow();
  const slashArc = createSlashArc();
  const petrifyCracks = createPetrifyCracks();

  return {
    groundMaps,
    groundBump: groundBumpTex,
    groundRoughness: groundRoughTex,
    stoneMap: stoneMapTex,
    stoneBump: stoneBumpTex,
    contactShadow,
    particleGlow,
    slashArc,
    petrifyCracks,
    dispose: () => {
      groundMaps.moss.dispose();
      groundMaps.magma.dispose();
      groundMaps.jade.dispose();
      groundBumpTex.dispose();
      groundRoughTex.dispose();
      stoneMapTex.dispose();
      stoneBumpTex.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
      slashArc.dispose();
      petrifyCracks.dispose();
    },
  };
}
