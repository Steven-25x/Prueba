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
  heroFace: THREE.CanvasTexture;
  heroHair: THREE.CanvasTexture;
  heroSwordBlade: THREE.CanvasTexture;
  heroTunic: THREE.CanvasTexture;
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

function createHeroFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Subtle warm peach-rose cheek blush
  const drawBlush = (cx: number, cy: number) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 52);
    g.addColorStop(0, 'rgba(218, 114, 92, 0.36)');
    g.addColorStop(1, 'rgba(218, 114, 92, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(144, 338);
  drawBlush(368, 338);

  // Subtle warm forehead shadow just under swept bangs for natural 3D depth
  const foreShade = ctx.createLinearGradient(0, 72, 0, 224);
  foreShade.addColorStop(0, 'rgba(130, 86, 62, 0.34)');
  foreShade.addColorStop(1, 'rgba(130, 86, 62, 0)');
  ctx.fillStyle = foreShade;
  ctx.fillRect(0, 0, size, 228);

  // Large bold expressive cyan-turquoise anime eye matching reference PNG
  const drawEye = (cx: number, cy: number, side: -1 | 1) => {
    ctx.save();
    ctx.translate(cx, cy);

    // Sclera (slightly crisp cool-white almond shape, large & clear)
    ctx.beginPath();
    ctx.moveTo(-66 * side, 8);
    ctx.bezierCurveTo(-50 * side, -64, 30 * side, -68, 66 * side, -12);
    ctx.bezierCurveTo(56 * side, 52, -20 * side, 58, -66 * side, 8);
    ctx.closePath();
    ctx.fillStyle = '#fbfaf7';
    ctx.fill();

    // Clip iris inside sclera
    ctx.save();
    ctx.clip();

    // Cool slate shadow along upper lid
    const sGrad = ctx.createLinearGradient(0, -60, 0, 6);
    sGrad.addColorStop(0, 'rgba(42, 54, 62, 0.48)');
    sGrad.addColorStop(1, 'rgba(42, 54, 62, 0)');
    ctx.fillStyle = sGrad;
    ctx.fillRect(-74, -68, 148, 76);

    // Outer dark abyss-teal iris ring
    const ix = 6 * side;
    const iy = 3;
    ctx.beginPath();
    ctx.ellipse(ix, iy, 46, 51, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#032930';
    ctx.fill();

    // Vibrant deep-teal to luminous cyan iris gradient
    const iGrad = ctx.createLinearGradient(ix, iy - 46, ix, iy + 48);
    iGrad.addColorStop(0, '#043a44');
    iGrad.addColorStop(0.32, '#007d8c');
    iGrad.addColorStop(0.68, '#00dfd2');
    iGrad.addColorStop(1, '#68fff0');
    ctx.beginPath();
    ctx.ellipse(ix, iy, 40, 45, 0, 0, Math.PI * 2);
    ctx.fillStyle = iGrad;
    ctx.fill();

    // Bright lower crescent glow
    ctx.beginPath();
    ctx.ellipse(ix, iy + 20, 29, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(135, 255, 245, 0.72)';
    ctx.fill();

    // Deep upper crescent shadow
    ctx.beginPath();
    ctx.ellipse(ix, iy - 24, 41, 23, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 26, 34, 0.66)';
    ctx.fill();

    // Sharp dark pupil
    ctx.beginPath();
    ctx.ellipse(ix, iy - 2, 18, 21, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#061a20';
    ctx.fill();

    // Bold glossy white catchlight
    ctx.beginPath();
    ctx.ellipse(ix - 16 * side, iy - 17, 12.5, 14.5, -0.25 * side, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Small secondary turquoise-white sparkle dot
    ctx.beginPath();
    ctx.arc(ix + 16 * side, iy + 18, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ecffff';
    ctx.fill();

    ctx.restore(); // end sclera clip

    // Thick sharp dark charcoal-brown upper lash line
    ctx.strokeStyle = '#1b1414';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14.5;
    ctx.beginPath();
    ctx.moveTo(-72 * side, 6);
    ctx.bezierCurveTo(-50 * side, -64, 30 * side, -66, 70 * side, -16);
    ctx.stroke();

    // Crisp outer lash wing
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(-64 * side, 3);
    ctx.lineTo(-78 * side, -12);
    ctx.stroke();

    // Clean lower lash contour
    ctx.strokeStyle = '#3c2c26';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-46 * side, 40);
    ctx.quadraticCurveTo(6 * side, 53, 44 * side, 32);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(164, 272, 1);
  drawEye(348, 272, -1);

  // Determined crisp ash-brown angled eyebrows
  const drawBrow = (side: -1 | 1) => {
    ctx.save();
    ctx.strokeStyle = '#5c4e46';
    ctx.lineWidth = 10.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(256 + side * 42, 200);
    ctx.quadraticCurveTo(256 + side * 108, 174, 256 + side * 164, 188);
    ctx.stroke();

    ctx.strokeStyle = '#b4a99d';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(256 + side * 52, 196);
    ctx.quadraticCurveTo(256 + side * 108, 173, 256 + side * 152, 185);
    ctx.stroke();
    ctx.restore();
  };
  drawBrow(-1);
  drawBrow(1);

  // Warm delicate nose bridge shadow & crisp nose tip
  ctx.fillStyle = 'rgba(156, 102, 74, 0.58)';
  ctx.beginPath();
  ctx.ellipse(256, 352, 5.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Confident slight smile / smirk
  ctx.strokeStyle = '#7e4e3d';
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(224, 408);
  ctx.quadraticCurveTo(258, 422, 294, 400);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createHeroHairTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#f2f0eb');
  g.addColorStop(0.55, '#dcd9d2');
  g.addColorStop(1, '#b5b1a8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Silky brushed anime hair strand sheen with richer soft depth
  const rand = seededRand(303);
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const w = 1.2 + rand() * 3.8;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(255,255,255,0.42)' : 'rgba(128,124,116,0.28)';
    ctx.fillRect(x, 0, w, size);
  }
  // Glossy anime hair halo band
  const halo = ctx.createLinearGradient(0, size * 0.22, 0, size * 0.45);
  halo.addColorStop(0, 'rgba(255,255,255,0)');
  halo.addColorStop(0.5, 'rgba(255,255,255,0.58)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, size * 0.22, size, size * 0.23);

  return setupTex(c, true, maxAnisotropy, 1, 1);
}

function createHeroSwordBladeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Base champagne-gold luminous bevel edges
  const edgeGrad = ctx.createLinearGradient(0, 0, w, 0);
  edgeGrad.addColorStop(0, '#fff4cc');
  edgeGrad.addColorStop(0.08, '#ebd184');
  edgeGrad.addColorStop(0.18, '#cbb06a');
  edgeGrad.addColorStop(0.5, '#ebd184');
  edgeGrad.addColorStop(0.82, '#cbb06a');
  edgeGrad.addColorStop(0.92, '#ebd184');
  edgeGrad.addColorStop(1, '#fff4cc');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical luminous highlight toward the tip (top of canvas = blade tip)
  const tipGlow = ctx.createLinearGradient(0, 0, 0, h * 0.22);
  tipGlow.addColorStop(0, 'rgba(255, 250, 224, 0.85)');
  tipGlow.addColorStop(1, 'rgba(255, 240, 190, 0)');
  ctx.fillStyle = tipGlow;
  ctx.fillRect(0, 0, w, h * 0.22);

  // Dark obsidian-charcoal central blade core (follows tapered spearpoint silhouette!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h * 0.99);
  ctx.lineTo(w * 0.84, h * 0.99);
  ctx.lineTo(w * 0.81, h * 0.24);
  ctx.lineTo(w * 0.50, h * 0.09);
  ctx.lineTo(w * 0.19, h * 0.24);
  ctx.closePath();

  const coreGrad = ctx.createLinearGradient(w * 0.16, 0, w * 0.84, 0);
  coreGrad.addColorStop(0, '#1e1c1d');
  coreGrad.addColorStop(0.32, '#3d393a');
  coreGrad.addColorStop(0.5, '#4c4748');
  coreGrad.addColorStop(0.68, '#2d2a2c');
  coreGrad.addColorStop(1, '#1c1a1b');
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Crisp gold pinstripe bordering the obsidian core
  ctx.strokeStyle = '#d8be74';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  // Exact ornate golden curling filigree/scroll emblem near base of blade (matching screenshot!)
  ctx.save();
  ctx.translate(w * 0.5, h * 0.78);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft gold aura behind rune
  ctx.strokeStyle = 'rgba(255, 222, 130, 0.35)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(-58, 36);
  ctx.bezierCurveTo(-110, 4, -52, -74, 8, -42);
  ctx.bezierCurveTo(64, -12, 12, 74, -18, 12);
  ctx.bezierCurveTo(-36, -24, 48, -58, 66, -12);
  ctx.stroke();

  // Crisp metallic gold rune scroll (resembles the stylized ornate golden scroll/glyph in the image)
  ctx.strokeStyle = '#f3d98b';
  ctx.lineWidth = 14;
  ctx.beginPath();
  // Upper curl curving smoothly into center S-arc
  ctx.moveTo(-50, -48);
  ctx.bezierCurveTo(-84, -108, 32, -110, 26, -34);
  ctx.bezierCurveTo(20, 24, -68, 48, -42, 92);
  ctx.bezierCurveTo(-20, 128, 64, 108, 48, 62);
  ctx.stroke();

  // Inner bright highlight ridge on rune
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Decorative side crossbar flourish & droplet
  ctx.strokeStyle = '#efd482';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-48, 10);
  ctx.quadraticCurveTo(0, -18, 56, 8);
  ctx.stroke();

  ctx.fillStyle = '#f8e39d';
  ctx.beginPath();
  ctx.arc(48, 58, 11, 0, Math.PI * 2);
  ctx.arc(-50, -46, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createHeroTunicTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Rich charcoal-black tunic fabric
  ctx.fillStyle = '#1b1a1e';
  ctx.fillRect(0, 0, size, size);

  // Subtle fabric weave
  const rand = seededRand(515);
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 8, 2);
  }

  // White-silver vertical shoulder lapels & gold edge trim
  ctx.fillStyle = '#e6e4dc';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(68, 0);
  ctx.lineTo(94, size);
  ctx.lineTo(0, size);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(size - 68, 0);
  ctx.lineTo(size - 94, size);
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();

  // Warm gold piping framing the black chest V-panel
  ctx.strokeStyle = '#d4b872';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(68, 0);
  ctx.lineTo(94, size);
  ctx.moveTo(size - 68, 0);
  ctx.lineTo(size - 94, size);
  ctx.stroke();

  // Warm bronze-gold criss-cross lacing down the chest
  ctx.strokeStyle = '#a8844c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (let y = 34; y < size - 24; y += 44) {
    ctx.beginPath();
    ctx.moveTo(86, y);
    ctx.lineTo(size - 86, y + 32);
    ctx.moveTo(size - 86, y);
    ctx.lineTo(86, y + 32);
    ctx.stroke();
  }

  // Bottom pale-gold hem border
  ctx.fillStyle = '#d8be76';
  ctx.fillRect(0, size - 16, size, 16);

  return setupTex(c, true, maxAnisotropy, 1, 1);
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
  const heroFace = createHeroFaceTexture(maxAnisotropy);
  const heroHair = createHeroHairTexture(maxAnisotropy);
  const heroSwordBlade = createHeroSwordBladeTexture(maxAnisotropy);
  const heroTunic = createHeroTunicTexture(maxAnisotropy);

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
    heroFace,
    heroHair,
    heroSwordBlade,
    heroTunic,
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
      heroFace.dispose();
      heroHair.dispose();
      heroSwordBlade.dispose();
      heroTunic.dispose();
    },
  };
}
