import * as THREE from 'three';
import { EnemyKind, EquipmentState } from './types';
import { ProceduralTextureSet } from './textures';

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  rightLeg: THREE.Group;
  leftLeg: THREE.Group;
  ponytail: THREE.Group;
  leftHandFireball: THREE.Group;
  flameLight: THREE.PointLight;
  cape?: THREE.Mesh;
  swordBlade: THREE.Mesh;
  swordGlow: THREE.Mesh;
  swordMat: THREE.MeshToonMaterial;
  armorMat: THREE.MeshToonMaterial;
  trimMat: THREE.MeshToonMaterial;
  stoneShell: THREE.Mesh;
  contactShadow: THREE.Mesh;
  allMeshes: THREE.Mesh[];
  updateEquipmentVisuals: (eq: EquipmentState) => void;
}

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  rightArm?: THREE.Group;
  leftArm?: THREE.Group;
  rightLeg?: THREE.Group;
  leftLeg?: THREE.Group;
  extraHeads?: THREE.Group[]; // Cerberus 3 heads
  snakes?: THREE.Group[]; // Medusa snake crown
  gazeCone?: THREE.Mesh; // Medusa petrifying telegraph beam/cone
  gazeMat?: THREE.MeshBasicMaterial;
  weaponPivot?: THREE.Group;
  cape?: THREE.Mesh;
  contactShadow: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  baseEmissive: THREE.Color[];
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  isBoss: boolean;
  radius: number;
  height: number;
}

function createContactShadowMesh(tex: THREE.CanvasTexture, radius: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2.2, radius * 2.2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

function normalizePlanarUVs(
  geo: THREE.BufferGeometry,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;
  const spanX = Math.max(0.0001, maxX - minX);
  const spanY = Math.max(0.0001, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp((pos.getX(i) - minX) / spanX, 0, 1);
    const v = THREE.MathUtils.clamp((pos.getY(i) - minY) / spanY, 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function createHairLock(
  width: number,
  length: number,
  depth: number,
  bendZ: number,
  curveX: number,
  mat: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.quadraticCurveTo(-width * 0.55, -length * 0.45, curveX, -length);
  shape.quadraticCurveTo(width * 0.55, -length * 0.45, width * 0.5, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.42,
    bevelSize: Math.min(0.022, width * 0.16),
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Gently arc lock forward/back so it hugs head curvature cleanly
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(-y / Math.max(0.01, length), 0, 1);
    const zOffset = Math.sin(t * Math.PI * 0.85) * bendZ - t * t * bendZ * 0.65;
    pos.setZ(i, pos.getZ(i) + zOffset);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

let cachedToonRamp: THREE.DataTexture | null = null;
function getToonRampTexture(): THREE.DataTexture {
  if (cachedToonRamp) return cachedToonRamp;
  // Crisp 4-band anime cel-shading gradient map (cool shadow -> soft midtone -> bright -> crisp highlight)
  const data = new Uint8Array([
    132, 128, 148, 255,
    194, 190, 204, 255,
    240, 238, 242, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonRamp = tex;
  return tex;
}

const OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: 0x221a1e,
  side: THREE.BackSide,
});

function addOutline(mesh: THREE.Mesh, thickness = 1.032): THREE.Mesh {
  const out = new THREE.Mesh(mesh.geometry, OUTLINE_MAT);
  out.scale.setScalar(thickness);
  out.userData.isOutline = true;
  mesh.add(out);
  return mesh;
}

function createSharpStrand(
  width: number,
  length: number,
  depth: number,
  bendZ: number,
  curveX: number,
  mat: THREE.Material,
  outlineScale = 1.055,
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.52, 0.01);
  shape.quadraticCurveTo(-width * 0.54, -length * 0.36, -width * 0.24 + curveX * 0.4, -length * 0.72);
  shape.quadraticCurveTo(curveX * 0.85, -length * 0.94, curveX, -length);
  shape.quadraticCurveTo(width * 0.24 + curveX * 0.45, -length * 0.72, width * 0.54, -length * 0.36);
  shape.lineTo(width * 0.52, 0.01);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: Math.min(0.014, width * 0.1),
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);

  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(-y / Math.max(0.01, length), 0, 1);
    const zOffset = Math.sin(t * Math.PI * 0.82) * bendZ - t * t * bendZ * 0.55;
    // Taper thickness toward the sharp anime tip
    const zScale = 1.0 - t * 0.78;
    pos.setZ(i, pos.getZ(i) * zScale + zOffset);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  if (outlineScale > 1.0) {
    const out = new THREE.Mesh(geo, OUTLINE_MAT);
    // Slightly thicken outward along position keeping base neat
    out.scale.set(outlineScale, 1.02, outlineScale * 1.06);
    out.userData.isOutline = true;
    mesh.add(out);
  }
  return mesh;
}

/**
 * Deforms a unit sphere into a TRUE angular sculpted anime humanoid head
 * (flat cheek planes, distinct gonion jaw corner, sharp delicate V-chin,
 *  crisp brow plane, subtle anime nose bridge/tip — NOT a sphere/circle!).
 */
function deformAnimeHeadPoint(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  let sx = x * 0.215;
  let sy = y * 0.258;
  let sz = z * 0.228;

  // Tapered anime humanoid face: wide at temples, angular cheek plane, sharp V-chin!
  if (y < 0.08) {
    const t = THREE.MathUtils.clamp((0.08 - y) / 1.08, 0, 1); // 0 brow/eye -> 1 chin tip
    // Distinct angular taper (gentle down to jaw corner t=0.45, sharper to chin t=1.0)
    const jawTaper =
      t < 0.45 ? 1.0 - t * 0.36 : 0.838 - Math.pow((t - 0.45) / 0.55, 1.12) * 0.56;
    sx *= jawTaper;

    if (z > 0) {
      // Flat angled cheek plane so cel-shading breaks cleanly along cheek edge
      const frontFlat = Math.min(1, z * 1.5);
      sz -= frontFlat * 0.022 * Math.sin(t * Math.PI);
      // Forward chin projection + sharp V-point
      const centerMask = Math.exp(-(x * x) * 7.5);
      sy -= t * t * 0.036 * centerMask;
      sz += Math.pow(t, 1.8) * 0.026 * centerMask;
    } else {
      // Tucked clean skull base leading right into the neck
      sz *= 1.0 - Math.pow(t, 1.15) * 0.46;
    }
  } else {
    // Slightly narrower sleek upper cranium (not a big round dome!)
    const u = THREE.MathUtils.clamp((y - 0.08) / 0.92, 0, 1);
    sx *= 1.0 - u * u * 0.08;
    sz *= 1.0 - u * u * 0.06;
  }

  // Subtle planar flattening across the orbital eye band so anime eyes look sharp & embedded
  if (z > 0.1) {
    const eyeBand = Math.exp(-Math.pow((y - 0.02) / 0.38, 2)) * Math.exp(-Math.pow(x / 0.72, 2));
    sz -= eyeBand * 0.018 * Math.min(1, (z - 0.1) * 1.4);
  }

  // Crisp subtle anime triangular nose bridge & tip down centerline
  if (z > 0.42 && y < 0.05 && y > -0.46) {
    const bridge =
      Math.exp(-Math.pow(x / 0.095, 2)) * Math.exp(-Math.pow((y + 0.18) / 0.16, 2));
    const tip =
      Math.exp(-Math.pow(x / 0.08, 2)) * Math.exp(-Math.pow((y + 0.32) / 0.065, 2));
    sz += bridge * 0.022 + tip * 0.018;
  }

  return out.set(sx, sy, sz);
}

function createSculptedHeadGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    deformAnimeHeadPoint(pos.getX(i), pos.getY(i), pos.getZ(i), v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedFacePatchGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(
    1,
    30,
    24,
    Math.PI * 0.5 - 0.84,
    1.68,
    Math.PI * 0.5 - 0.52,
    1.18,
  );
  const pos = geo.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    deformAnimeHeadPoint(pos.getX(i), pos.getY(i), pos.getZ(i), v);
    v.multiplyScalar(1.015);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createHeroRig(textures: ProceduralTextureSet): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const ramp = getToonRampTexture();

  // Crisp Cel-Shaded Anime Toon Materials (exact commercial 3D JRPG/ARPG look!)
  const skinMat = new THREE.MeshToonMaterial({
    color: 0xf2c6a0,
    gradientMap: ramp,
  });
  const faceOverlayMat = new THREE.MeshToonMaterial({
    map: textures.heroFace,
    gradientMap: ramp,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const hairMat = new THREE.MeshToonMaterial({
    map: textures.heroHair,
    color: 0xefede8,
    gradientMap: ramp,
  });
  const armorMat = new THREE.MeshToonMaterial({
    color: 0xdfdfd8,
    gradientMap: ramp,
  });
  const trimMat = new THREE.MeshToonMaterial({
    color: 0xdcb45c,
    gradientMap: ramp,
  });
  const clothBlackMat = new THREE.MeshToonMaterial({
    color: 0x262228,
    gradientMap: ramp,
    side: THREE.DoubleSide,
  });
  const tunicMat = new THREE.MeshToonMaterial({
    map: textures.heroTunic,
    gradientMap: ramp,
  });
  const whiteClothMat = new THREE.MeshToonMaterial({
    color: 0xe6e3dc,
    gradientMap: ramp,
    side: THREE.DoubleSide,
  });
  const leatherMat = new THREE.MeshToonMaterial({
    color: 0x523929,
    gradientMap: ramp,
  });
  const rivetMat = new THREE.MeshToonMaterial({
    color: 0xc2c8ce,
    gradientMap: ramp,
  });
  const swordMat = new THREE.MeshToonMaterial({
    map: textures.heroSwordBlade,
    color: 0xffffff,
    gradientMap: ramp,
  });
  const guardMetalMat = new THREE.MeshToonMaterial({
    color: 0x8a8c90,
    gradientMap: ramp,
  });

  // ---- ATHLETIC HUMANOID TORSO (~2.02m total hero height, sleek proportions!) ----
  const torsoPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.84),
    new THREE.Vector2(0.158, 0.86), // Hips
    new THREE.Vector2(0.138, 0.96), // Defined athletic waist
    new THREE.Vector2(0.172, 1.09), // Tapered ribcage
    new THREE.Vector2(0.218, 1.22), // Sculpted chest / shoulders
    new THREE.Vector2(0.222, 1.32), // Broad shoulder cap line
    new THREE.Vector2(0.155, 1.38), // Trapezius
    new THREE.Vector2(0.09, 1.41),  // Neck base
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 24);
  torsoGeo.scale(1.06, 1.0, 0.72);
  torsoGeo.computeVertexNormals();
  const torso = addOutline(new THREE.Mesh(torsoGeo, clothBlackMat), 1.04);
  torso.castShadow = true;
  body.add(torso);

  // Curved front chest tunic overlay hugging ribcage & chest
  const chestArcGeo = new THREE.CylinderGeometry(0.22, 0.156, 0.42, 20, 6, true, -0.82, 1.64);
  const cPos = chestArcGeo.getAttribute('position');
  for (let i = 0; i < cPos.count; i++) {
    const cy = cPos.getY(i);
    const bulge = 1.0 + Math.cos((cy / 0.21) * Math.PI * 0.45) * 0.08;
    cPos.setX(i, cPos.getX(i) * 1.07 * bulge);
    cPos.setZ(i, cPos.getZ(i) * 0.76 * bulge + 0.01);
  }
  chestArcGeo.computeVertexNormals();
  const chestFront = new THREE.Mesh(chestArcGeo, tunicMat);
  chestFront.position.set(0, 1.15, 0.0);
  body.add(chestFront);

  // White-silver back jacket panel wrapping around shoulder blades
  const backArcGeo = new THREE.CylinderGeometry(0.218, 0.155, 0.42, 20, 6, true, Math.PI - 0.88, 1.76);
  backArcGeo.scale(1.07, 1.0, 0.77);
  backArcGeo.computeVertexNormals();
  const chestBack = addOutline(new THREE.Mesh(backArcGeo, whiteClothMat), 1.035);
  chestBack.position.set(0, 1.15, -0.006);
  body.add(chestBack);

  // Raised champagne-gold chest V-chevron emblem & diamond center gem
  const chestChevronCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, 1.32, 0.115),
    new THREE.Vector3(-0.075, 1.18, 0.172),
    new THREE.Vector3(0.0, 1.09, 0.18),
    new THREE.Vector3(0.075, 1.18, 0.172),
    new THREE.Vector3(0.155, 1.32, 0.115),
  ]);
  const chestChevron = addOutline(
    new THREE.Mesh(new THREE.TubeGeometry(chestChevronCurve, 20, 0.013, 8, false), trimMat),
    1.15,
  );
  const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), armorMat);
  chestCrest.scale.set(0.85, 1.15, 0.55);
  chestCrest.position.set(0, 1.24, 0.168);
  body.add(chestChevron, chestCrest);

  // Crisp high mandarin armor collar + gold rim framing neck cleanly
  const collarPts = [
    new THREE.Vector2(0.148, 1.32),
    new THREE.Vector2(0.118, 1.365),
    new THREE.Vector2(0.112, 1.39),
  ];
  const collarGeo = new THREE.LatheGeometry(collarPts, 20);
  collarGeo.scale(1.0, 1.0, 0.9);
  const collar = addOutline(new THREE.Mesh(collarGeo, clothBlackMat), 1.045);
  body.add(collar);

  const collarTrim = addOutline(
    new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.013, 8, 22), trimMat),
    1.08,
  );
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.scale.set(1.0, 0.9, 1.0);
  collarTrim.position.set(0, 1.39, 0.0);
  body.add(collarTrim);

  // Sturdy, solidly seated warm-peach humanoid neck connecting collar seamlessly into skull base!
  const neckPts = [
    new THREE.Vector2(0.092, 1.30),
    new THREE.Vector2(0.076, 1.40),
    new THREE.Vector2(0.078, 1.54),
  ];
  const neck = addOutline(new THREE.Mesh(new THREE.LatheGeometry(neckPts, 18), skinMat), 1.055);
  neck.position.set(0, 0, 0.006);
  neck.castShadow = true;
  body.add(neck);

  // Subtle dark chin shadow band on top of neck for anime 3D depth (like Image 4!)
  const neckShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.079, 0.076, 0.055, 16),
    new THREE.MeshBasicMaterial({ color: 0xc28a6b }),
  );
  neckShade.position.set(0, 1.44, 0.008);
  body.add(neckShade);

  // Detailed brown leather belt + beveled gold buckle + side leather pouch!
  const beltPts = [
    new THREE.Vector2(0.15, 0.915),
    new THREE.Vector2(0.16, 0.955),
    new THREE.Vector2(0.148, 0.995),
  ];
  const beltGeo = new THREE.LatheGeometry(beltPts, 24);
  beltGeo.scale(1.12, 1.0, 0.78);
  const belt = addOutline(new THREE.Mesh(beltGeo, leatherMat), 1.045);
  body.add(belt);

  const buckleShape = new THREE.Shape();
  buckleShape.moveTo(-0.044, -0.032);
  buckleShape.quadraticCurveTo(0, -0.04, 0.044, -0.032);
  buckleShape.lineTo(0.044, 0.032);
  buckleShape.quadraticCurveTo(0, 0.04, -0.044, 0.032);
  buckleShape.closePath();
  const buckleGeo = new THREE.ExtrudeGeometry(buckleShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  buckleGeo.translate(0, 0, -0.011);
  const buckle = addOutline(new THREE.Mesh(buckleGeo, trimMat), 1.08);
  buckle.position.set(0, 0.955, 0.132);
  body.add(buckle);

  // Small detailed hip leather pouch (adds authentic JRPG adventurer silhouette!)
  const pouch = addOutline(
    new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), leatherMat),
    1.08,
  );
  pouch.scale.set(0.75, 1.15, 1.05);
  pouch.position.set(0.175, 0.905, 0.04);
  pouch.rotation.z = 0.22;
  body.add(pouch);

  // Flared white-ivory armored coat-tail skirt panels with gold hem trim & dark ink outline
  const makeCurvedSkirtPanel = (
    thetaStart: number,
    thetaLen: number,
    topR: number,
    botR: number,
    height: number,
  ): THREE.Group => {
    const g = new THREE.Group();
    const outerGeo = new THREE.CylinderGeometry(topR, botR, height, 12, 2, true, thetaStart, thetaLen);
    outerGeo.scale(1.12, 1.0, 0.79);
    const outer = addOutline(new THREE.Mesh(outerGeo, whiteClothMat), 1.03);
    outer.position.y = -height * 0.5;
    outer.castShadow = true;

    const innerGeo = new THREE.CylinderGeometry(
      topR * 0.95,
      botR * 0.95,
      height * 0.96,
      12,
      1,
      true,
      thetaStart + 0.03,
      thetaLen - 0.06,
    );
    innerGeo.scale(1.12, 1.0, 0.79);
    const inner = new THREE.Mesh(innerGeo, clothBlackMat);
    inner.position.y = -height * 0.49;

    const hemPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = thetaStart + (thetaLen * i) / 10;
      hemPts.push(new THREE.Vector3(Math.sin(a) * botR * 1.12, -height, Math.cos(a) * botR * 0.79));
    }
    const hem = addOutline(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hemPts), 14, 0.015, 7, false), trimMat),
      1.15,
    );
    g.add(outer, inner, hem);
    return g;
  };

  const skirtFrontL = makeCurvedSkirtPanel(0.16, 0.96, 0.158, 0.258, 0.30);
  skirtFrontL.position.y = 0.92;
  const skirtFrontR = makeCurvedSkirtPanel(-1.12, 0.96, 0.158, 0.258, 0.30);
  skirtFrontR.position.y = 0.92;
  const skirtSideL = makeCurvedSkirtPanel(1.18, 0.88, 0.156, 0.252, 0.28);
  skirtSideL.position.y = 0.92;
  const skirtSideR = makeCurvedSkirtPanel(-2.06, 0.88, 0.156, 0.252, 0.28);
  skirtSideR.position.y = 0.92;
  const skirtBack = makeCurvedSkirtPanel(Math.PI - 0.96, 1.92, 0.162, 0.30, 0.37);
  skirtBack.position.y = 0.92;
  body.add(skirtFrontL, skirtFrontR, skirtSideL, skirtSideR, skirtBack);

  // ---- SCULPTED ANGULAR ANIME HUMANOID HEAD (Image 4 structure + Image 6 face!) ----
  const head = new THREE.Group();
  head.position.set(0, 1.685, 0.018);
  body.add(head);

  const headGeo = createSculptedHeadGeo();
  const headMesh = addOutline(new THREE.Mesh(headGeo, skinMat), 1.036);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Subtle sculpted anime ears angled delicately beside the jawline
  const earShape = new THREE.Shape();
  earShape.moveTo(0, 0.052);
  earShape.quadraticCurveTo(0.036, 0.044, 0.032, -0.008);
  earShape.quadraticCurveTo(0.022, -0.05, 0.0, -0.042);
  earShape.closePath();
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  earGeo.translate(0, 0, -0.006);
  const earL = addOutline(new THREE.Mesh(earGeo, skinMat), 1.08);
  earL.position.set(0.205, -0.02, -0.02);
  earL.rotation.set(0.05, -0.28, 0.12);
  const earR = earL.clone();
  earR.position.x = -0.205;
  earR.scale.x = -1;
  earR.rotation.set(0.05, 0.28, -0.12);
  head.add(earR, earL);

  // Mapped face patch (vivid cyan-turquoise anime eyes, thick dark lashes, brows & confident smirk)
  const faceGeo = createSculptedFacePatchGeo();
  const facePatch = new THREE.Mesh(faceGeo, faceOverlayMat);
  facePatch.renderOrder = 2;
  head.add(facePatch);

  // ---- LAYERED SHARP CEL-SHADED ANIME HAIR (NO bulbous circular cap!) ----
  // Tight sculpted inner skull liner just behind the hairline so zero skin gaps show between strands
  const hairBaseGeo = new THREE.SphereGeometry(0.242, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairBaseGeo.scale(0.94, 1.04, 1.0);
  const hairBase = new THREE.Mesh(hairBaseGeo, hairMat);
  hairBase.position.set(0, 0.042, -0.028);
  hairBase.rotation.x = -0.52;
  head.add(hairBase);

  const hairBackCore = addOutline(
    new THREE.Mesh(new THREE.SphereGeometry(0.232, 20, 16), hairMat),
    1.032,
  );
  hairBackCore.scale.set(0.92, 0.98, 0.9);
  hairBackCore.position.set(0, 0.02, -0.088);
  head.add(hairBackCore);

  // Sculpted sharp crown-to-back overlapping anime hair ribbons (looks gorgeous from 45° ARPG camera!)
  const crownStrands: Array<[number, number, number, number, number, number, number, number, number, number]> = [
    // [x, y, z, rx, ry, rz, width, length, depth, bendZ]
    // Top-crown strands: positive rx tilts tip toward -Z; negative bendZ bows UP over the skull!
    [0.0, 0.275, -0.02, 1.18, 0.0, 0.0, 0.14, 0.34, 0.044, -0.07],
    [-0.1, 0.262, -0.015, 1.08, -0.28, -0.18, 0.14, 0.35, 0.044, -0.075],
    [0.1, 0.262, -0.015, 1.08, 0.28, 0.18, 0.14, 0.35, 0.044, -0.075],
    [-0.175, 0.225, -0.03, 0.85, -0.68, -0.28, 0.135, 0.35, 0.042, -0.07],
    [0.175, 0.225, -0.03, 0.85, 0.68, 0.28, 0.135, 0.35, 0.042, -0.07],
    // Rear skull strands (ry≈PI flips local X/Z): negative rx flares tips BACKWARD away from neck!
    [-0.155, 0.185, -0.16, -0.42, Math.PI + 0.45, -0.16, 0.135, 0.34, 0.042, 0.055],
    [0.155, 0.185, -0.16, -0.42, Math.PI - 0.45, 0.16, 0.135, 0.34, 0.042, 0.055],
    [0.0, 0.195, -0.19, -0.38, Math.PI, 0.0, 0.15, 0.36, 0.044, 0.055],
  ];
  for (const [x, y, z, rx, ry, rz, w, l, d, b] of crownStrands) {
    const s = createSharpStrand(w, l, d, b, 0, hairMat, 1.045);
    s.position.set(x, y, z);
    s.rotation.set(rx, ry, rz);
    head.add(s);
  }

  // Signature sharp swept anime FRONT BANGS (Image 4 detail + Image 6 platinum sweep!)
  const bangsGroup = new THREE.Group();
  bangsGroup.position.set(0, 0.245, 0.115);
  head.add(bangsGroup);

  const bangSpecs: Array<[number, number, number, number, number, number, number, number, number, number]> = [
    // Center V-lock sweeping gracefully toward brow line without blocking cyan eyes!
    [0.012, 0.032, 0.112, -0.26, 0.06, 0.16, 0.095, 0.205, 0.032, 0.065],
    // Inner left & right framing bangs
    [-0.088, 0.025, 0.092, -0.22, -0.32, -0.22, 0.118, 0.22, 0.034, 0.07],
    [0.1, 0.025, 0.085, -0.22, 0.32, 0.22, 0.115, 0.21, 0.034, 0.068],
    // Outer brow/temple sweeping sharp spikes
    [-0.175, 0.018, 0.032, -0.12, -0.78, -0.2, 0.125, 0.28, 0.036, 0.065],
    [0.175, 0.018, 0.032, -0.12, 0.78, 0.2, 0.122, 0.27, 0.036, 0.065],
    // Flared cheek/jaw sideburns framing face (Image 4 signature silhouette!)
    [-0.215, -0.04, -0.048, -0.04, -1.06, -0.18, 0.11, 0.32, 0.032, 0.05],
    [0.215, -0.04, -0.048, -0.04, 1.06, 0.18, 0.11, 0.31, 0.032, 0.05],
  ];
  for (const [x, y, z, rx, ry, rz, w, l, d, b] of bangSpecs) {
    const strand = createSharpStrand(w, l, d, b, x > 0 ? 0.025 : -0.025, hairMat, 1.055);
    strand.position.set(x, y, z);
    strand.rotation.set(rx, ry, rz);
    bangsGroup.add(strand);
  }

  // Lower nape flared anime hair spikes curving smoothly outward behind neck
  for (let i = -2; i <= 2; i++) {
    const spike = createSharpStrand(0.105, 0.23, 0.032, 0.045, i * 0.012, hairMat, 1.055);
    const a = i * 0.48;
    spike.position.set(Math.sin(a) * 0.205, -0.075, -Math.cos(a) * 0.205);
    spike.rotation.set(-0.32, Math.PI - a, i * 0.08);
    head.add(spike);
  }

  // Signature low side ponytail on character's RIGHT side (-X) with 4 sharp layered strands
  const ponytail = new THREE.Group();
  ponytail.position.set(-0.14, -0.11, -0.21);
  ponytail.rotation.set(0.32, -0.52, -0.45);
  head.add(ponytail);

  const hairTie = addOutline(
    new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.016, 8, 14), leatherMat),
    1.1,
  );
  hairTie.rotation.x = Math.PI / 2;
  ponytail.add(hairTie);
  const hairTieGold = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 14), trimMat);
  hairTieGold.rotation.x = Math.PI / 2;
  hairTieGold.position.y = -0.012;
  ponytail.add(hairTieGold);

  const tailMain = createSharpStrand(0.145, 0.44, 0.048, -0.11, -0.04, hairMat, 1.055);
  tailMain.rotation.x = -0.48;
  ponytail.add(tailMain);
  const tailSide1 = createSharpStrand(0.095, 0.34, 0.034, -0.09, -0.06, hairMat, 1.055);
  tailSide1.position.set(-0.042, 0.01, 0.015);
  tailSide1.rotation.set(-0.62, 0.22, -0.3);
  ponytail.add(tailSide1);
  const tailSide2 = createSharpStrand(0.09, 0.32, 0.032, -0.085, 0.05, hairMat, 1.055);
  tailSide2.position.set(0.042, 0.01, 0.01);
  tailSide2.rotation.set(-0.52, -0.22, 0.28);
  ponytail.add(tailSide2);

  // ---- Shared Humanoid Tapered Arm & Armored Gauntlet Builder ----
  const upperArmPts = [
    new THREE.Vector2(0.0, 0.05),
    new THREE.Vector2(0.072, 0.03),
    new THREE.Vector2(0.076, -0.04),
    new THREE.Vector2(0.062, -0.17),
    new THREE.Vector2(0.054, -0.27),
  ];
  const upperArmGeo = new THREE.LatheGeometry(upperArmPts, 16);

  const gauntletPts = [
    new THREE.Vector2(0.07, -0.26),
    new THREE.Vector2(0.064, -0.34),
    new THREE.Vector2(0.054, -0.48),
    new THREE.Vector2(0.046, -0.55),
  ];
  const gauntletGeo = new THREE.LatheGeometry(gauntletPts, 16);

  const buildPauldronPlate = (
    radius: number,
    scaleX: number,
    scaleY: number,
    xOff: number,
    yOff: number,
    zTilt: number,
  ) => {
    const g = new THREE.Group();
    const dome = addOutline(
      new THREE.Mesh(
        new THREE.SphereGeometry(radius, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
        armorMat,
      ),
      1.05,
    );
    dome.scale.set(scaleX, scaleY, 1.16);
    dome.castShadow = true;
    const goldRim = addOutline(
      new THREE.Mesh(new THREE.TorusGeometry(radius * 0.96, 0.016, 8, 20), trimMat),
      1.08,
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.scale.set(scaleX * 1.02, 1.16, 1);
    goldRim.position.y = -radius * 0.14 * scaleY;
    g.add(dome, goldRim);
    g.position.set(xOff, yOff, 0);
    g.rotation.z = zTilt;
    return g;
  };

  const buildGlovedHand = (side: -1 | 1): THREE.Group => {
    const hg = new THREE.Group();
    const palm = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 10), whiteClothMat), 1.07);
    palm.scale.set(0.84, 1.14, 0.96);
    const fingers = addOutline(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.046, 6, 8), whiteClothMat),
      1.09,
    );
    fingers.rotation.z = Math.PI / 2;
    fingers.position.set(0, -0.048, 0.015);
    const thumb = addOutline(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.036, 6, 8), whiteClothMat),
      1.09,
    );
    thumb.position.set(-side * 0.042, -0.018, 0.032);
    thumb.rotation.set(0.35, 0, side * 0.42);
    hg.add(palm, fingers, thumb);
    return hg;
  };

  // ---- RIGHT ARM (-X = viewer's LEFT) with 3-Layer Pauldron & Black-Gold Rune Sword ----
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.275, 1.31, 0);
  body.add(rightArm);

  rightArm.add(buildPauldronPlate(0.168, 1.16, 0.62, -0.025, 0.068, 0.34));
  rightArm.add(buildPauldronPlate(0.15, 1.08, 0.56, -0.03, -0.015, 0.44));
  rightArm.add(buildPauldronPlate(0.128, 1.0, 0.5, -0.034, -0.088, 0.5));

  const upperArmR = addOutline(new THREE.Mesh(upperArmGeo, clothBlackMat), 1.06);
  upperArmR.castShadow = true;
  const cuffGoldR = addOutline(
    new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 16), trimMat),
    1.1,
  );
  cuffGoldR.rotation.x = Math.PI / 2;
  cuffGoldR.position.set(0, -0.265, 0);
  const cuffBlackR = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.06, 0.048, 14), clothBlackMat);
  cuffBlackR.position.set(0, -0.295, 0);
  const gloveArmR = addOutline(new THREE.Mesh(gauntletGeo, whiteClothMat), 1.065);
  gloveArmR.castShadow = true;
  const handR = buildGlovedHand(-1);
  handR.position.set(0, -0.585, 0.015);
  rightArm.add(upperArmR, cuffGoldR, cuffBlackR, gloveArmR, handR);

  // ---- EXACT SIGNATURE BLACK-AND-GOLD RUNE SWORD ----
  const swordGroup = new THREE.Group();
  swordGroup.position.set(-0.01, -0.59, 0.06);
  swordGroup.rotation.x = Math.PI * 0.44;
  rightArm.add(swordGroup);

  const pommel = addOutline(new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), clothBlackMat), 1.1);
  pommel.scale.set(1.1, 0.9, 0.8);
  pommel.position.y = -0.22;
  const pommelTrim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 8, 12), trimMat);
  pommelTrim.rotation.x = Math.PI / 2;
  pommelTrim.position.y = -0.172;
  swordGroup.add(pommel, pommelTrim);

  const grip = addOutline(
    new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.34, 12), clothBlackMat),
    1.1,
  );
  grip.position.y = -0.02;
  swordGroup.add(grip);

  const ferrule = addOutline(
    new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.04, 0.14, 8), guardMetalMat),
    1.08,
  );
  ferrule.scale.set(1.24, 1, 0.72);
  ferrule.position.y = 0.16;
  swordGroup.add(ferrule);

  const guardShape = new THREE.Shape();
  guardShape.moveTo(0, 0.02);
  guardShape.lineTo(0.24, 0.22);
  guardShape.lineTo(0.2, 0.27);
  guardShape.lineTo(0.11, 0.18);
  guardShape.lineTo(0, 0.1);
  guardShape.lineTo(-0.11, 0.18);
  guardShape.lineTo(-0.2, 0.27);
  guardShape.lineTo(-0.24, 0.22);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.054,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, -0.027);
  const guardMesh = addOutline(new THREE.Mesh(guardGeo, trimMat), 1.055);
  guardMesh.position.y = 0.12;
  guardMesh.castShadow = true;
  swordGroup.add(guardMesh);

  const bladeLen = 1.54;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.155, 0.0);
  bladeShape.lineTo(0.155, 0.0);
  bladeShape.lineTo(0.14, 1.16);
  bladeShape.lineTo(0, bladeLen);
  bladeShape.lineTo(-0.14, 1.16);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.009,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.013);
  normalizePlanarUVs(bladeGeo, -0.165, 0.165, 0.0, bladeLen + 0.01);

  const swordBlade = addOutline(new THREE.Mesh(bladeGeo, swordMat), 1.032);
  swordBlade.position.y = 0.22;
  swordBlade.castShadow = true;
  swordGroup.add(swordBlade);

  const swordGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf4d87e,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const swordGlow = new THREE.Mesh(bladeGeo, swordGlowMat);
  swordGlow.scale.set(1.16, 1.02, 2.2);
  swordGlow.position.y = 0.215;
  swordGroup.add(swordGlow);

  // ---- LEFT ARM (+X = viewer's RIGHT) — sleek layered silver-gold shoulder guard & Flame Palm ----
  const leftArm = new THREE.Group();
  leftArm.position.set(0.275, 1.31, 0);
  body.add(leftArm);

  leftArm.add(buildPauldronPlate(0.15, 1.08, 0.6, 0.024, 0.062, -0.34));
  leftArm.add(buildPauldronPlate(0.132, 1.0, 0.52, 0.028, -0.016, -0.44));

  const upperArmL = addOutline(new THREE.Mesh(upperArmGeo, clothBlackMat), 1.06);
  upperArmL.castShadow = true;
  const cuffGoldL = cuffGoldR.clone();
  const cuffBlackL = cuffBlackR.clone();
  const gloveArmL = addOutline(new THREE.Mesh(gauntletGeo, whiteClothMat), 1.065);
  gloveArmL.castShadow = true;
  const handL = buildGlovedHand(1);
  handL.position.set(0, -0.585, 0.015);
  leftArm.add(upperArmL, cuffGoldL, cuffBlackL, gloveArmL, handL);

  // Swirling palm-charged Flame Magic orb (visible while charging/casting Flame Power or on Title screen)
  const leftHandFireball = createFireballProjectileMesh(1.05);
  leftHandFireball.position.set(0.02, -0.64, 0.175);
  leftHandFireball.visible = false;
  const flameLight = new THREE.PointLight(0xff8424, 0, 9.5, 1.7);
  leftHandFireball.add(flameLight);
  leftArm.add(leftHandFireball);

  // ---- ATHLETIC HUMANOID LEGS (Longer sleek proportions, grounded at y = 0.00!) ----
  const thighPts = [
    new THREE.Vector2(0.0, 0.02),
    new THREE.Vector2(0.092, -0.02),
    new THREE.Vector2(0.094, -0.11),
    new THREE.Vector2(0.075, -0.30),
    new THREE.Vector2(0.066, -0.41),
  ];
  const thighGeo = new THREE.LatheGeometry(thighPts, 18);

  const shinPts = [
    new THREE.Vector2(0.075, -0.38),
    new THREE.Vector2(0.082, -0.49),
    new THREE.Vector2(0.068, -0.65),
    new THREE.Vector2(0.056, -0.78),
  ];
  const shinGeo = new THREE.LatheGeometry(shinPts, 18);

  const kneeShape = new THREE.Shape();
  kneeShape.moveTo(0, 0.078);
  kneeShape.quadraticCurveTo(0.076, 0.042, 0.068, -0.018);
  kneeShape.quadraticCurveTo(0.045, -0.074, 0, -0.084);
  kneeShape.quadraticCurveTo(-0.045, -0.074, -0.068, -0.018);
  kneeShape.quadraticCurveTo(-0.076, 0.042, 0, 0.078);
  kneeShape.closePath();
  const kneeGeo = new THREE.ExtrudeGeometry(kneeShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.012,
    bevelSegments: 3,
  });
  kneeGeo.translate(0, 0, -0.018);

  const bootShape = new THREE.Shape();
  bootShape.moveTo(-0.085, 0.0);
  bootShape.lineTo(0.19, 0.0);
  bootShape.quadraticCurveTo(0.225, 0.036, 0.148, 0.072);
  bootShape.quadraticCurveTo(0.05, 0.098, 0.036, 0.148);
  bootShape.lineTo(-0.065, 0.148);
  bootShape.quadraticCurveTo(-0.1, 0.07, -0.085, 0.0);
  bootShape.closePath();
  const bootGeo = new THREE.ExtrudeGeometry(bootShape, {
    depth: 0.116,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.01,
    bevelSegments: 3,
  });
  bootGeo.translate(0, 0, -0.058);
  bootGeo.rotateY(-Math.PI / 2);

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.132, 0.86, 0);

    const thigh = addOutline(new THREE.Mesh(thighGeo, clothBlackMat), 1.055);
    thigh.castShadow = true;
    leg.add(thigh);

    const knee = addOutline(new THREE.Mesh(kneeGeo, armorMat), 1.07);
    knee.position.set(0, -0.405, 0.055);
    knee.rotation.x = -0.14;
    const kneeGold = addOutline(
      new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.013, 8, 16, Math.PI), trimMat),
      1.1,
    );
    kneeGold.position.set(0, -0.378, 0.056);
    kneeGold.rotation.set(0.18, 0, 0);
    leg.add(knee, kneeGold);

    const shin = addOutline(new THREE.Mesh(shinGeo, armorMat), 1.058);
    shin.castShadow = true;
    leg.add(shin);

    // Subtle crisp shin armor ridge down front centerline + outer silver rivet stud
    const shinRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.25, 4, 6), trimMat);
    shinRidge.position.set(0, -0.58, 0.072);
    const rivet = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), rivetMat), 1.2);
    rivet.position.set(side * 0.073, -0.49, 0.018);
    leg.add(shinRidge, rivet);

    const ankleTrim = addOutline(
      new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 8, 18), trimMat),
      1.1,
    );
    ankleTrim.rotation.x = Math.PI / 2;
    ankleTrim.position.set(0, -0.745, 0.008);
    leg.add(ankleTrim);

    const bootMesh = addOutline(new THREE.Mesh(bootGeo, armorMat), 1.055);
    bootMesh.position.set(0, -0.85, 0.012);
    bootMesh.castShadow = true;

    const toeCap = addOutline(new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 10), trimMat), 1.07);
    toeCap.scale.set(0.98, 0.56, 1.32);
    toeCap.position.set(0, -0.825, 0.145);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.15, 6, 12), leatherMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.18, 1.0, 0.28);
    sole.position.set(0, -0.845, 0.072);

    leg.add(bootMesh, toeCap, sole);
    return leg;
  };

  const rightLeg = buildLeg(-1);
  const leftLeg = buildLeg(1);
  body.add(rightLeg, leftLeg);

  // Stone petrify shell
  const stoneShellMat = new THREE.MeshStandardMaterial({
    map: textures.petrifyCracks,
    color: 0x8f9694,
    roughness: 0.96,
    metalness: 0.04,
    transparent: true,
    opacity: 0.82,
  });
  const stoneShell = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.7, 2.2, 7), stoneShellMat);
  stoneShell.position.y = 1.1;
  stoneShell.visible = false;
  root.add(stoneShell);

  const contactShadow = createContactShadowMesh(textures.contactShadow, 0.68);
  root.add(contactShadow);

  const allMeshes: THREE.Mesh[] = [];
  body.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isOutline) allMeshes.push(obj);
  });

  // Preserve the exact signature appearance & black-and-gold rune blade across all upgrade tiers!
  const updateEquipmentVisuals = (eq: EquipmentState) => {
    swordMat.color.setHex(0xffffff);
    swordMat.emissive.setHex(eq.weapon >= 3 ? 0x6b5114 : 0x000000);
    swordMat.emissiveIntensity = eq.weapon >= 3 ? 0.08 + (eq.weapon - 2) * 0.05 : 0;
    (swordGlow.material as THREE.MeshBasicMaterial).color.setHex(0xf8de86);
    (swordGlow.material as THREE.MeshBasicMaterial).opacity = eq.weapon >= 2 ? 0.06 + eq.weapon * 0.03 : 0;

    armorMat.color.setHex(0xdfdfd8);
    trimMat.color.setHex(eq.armor >= 4 ? 0xebd07a : 0xdcb45c);
  };

  return {
    root,
    body,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    ponytail,
    leftHandFireball,
    flameLight,
    swordBlade,
    swordGlow,
    swordMat,
    armorMat,
    trimMat,
    stoneShell,
    contactShadow,
    allMeshes,
    updateEquipmentVisuals,
  };
}

export function createFireballProjectileMesh(scale = 1.0): THREE.Group {
  const group = new THREE.Group();

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.19 * scale, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xfff7c8,
      depthWrite: false,
    }),
  );
  const plasma = new THREE.Mesh(
    new THREE.SphereGeometry(0.32 * scale, 14, 12),
    new THREE.MeshBasicMaterial({
      color: 0xff7b1a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.46 * scale, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xff3b00,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  // Swirling flame ribbon arcs echoing the spiral vortex in the reference images
  const ribbonMat1 = new THREE.MeshBasicMaterial({
    color: 0xffd23a,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ribbonMat2 = new THREE.MeshBasicMaterial({
    color: 0xff5a08,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const arc1 = new THREE.Mesh(new THREE.TorusGeometry(0.42 * scale, 0.048 * scale, 6, 18, Math.PI * 1.25), ribbonMat1);
  arc1.rotation.set(0.65, 0.25, 0.4);
  const arc2 = new THREE.Mesh(new THREE.TorusGeometry(0.5 * scale, 0.042 * scale, 6, 18, Math.PI * 1.1), ribbonMat2);
  arc2.rotation.set(-0.7, 1.35, -0.5);
  const arc3 = new THREE.Mesh(new THREE.TorusGeometry(0.38 * scale, 0.036 * scale, 6, 16, Math.PI * 1.15), ribbonMat1);
  arc3.rotation.set(1.25, -0.8, 0.9);

  group.add(core, plasma, halo, arc1, arc2, arc3);
  return group;
}

function createHpBar(width: number, y: number): { group: THREE.Group; fill: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(0, y, 0);

  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.08, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x0a0b0e, side: THREE.DoubleSide }),
  );
  const fillGeo = new THREE.PlaneGeometry(width, 0.085);
  fillGeo.translate(width / 2, 0, 0);
  const fill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({ color: 0xc93b32, side: THREE.DoubleSide }),
  );
  fill.position.set(-width / 2, 0, 0.01);

  group.add(bg, fill);
  return { group, fill };
}

function collectHitMaterials(root: THREE.Object3D): {
  hitMaterials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  baseEmissive: THREE.Color[];
} {
  const set = new Set<THREE.MeshStandardMaterial>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
      set.add(o.material);
    }
  });
  const hitMaterials = Array.from(set);
  return {
    hitMaterials,
    baseColors: hitMaterials.map((m) => m.color.clone()),
    baseEmissive: hitMaterials.map((m) => m.emissive.clone()),
  };
}

function createSkeletonRig(textures: ProceduralTextureSet, isBoss: boolean): EnemyRig {
  const scale = isBoss ? 1.85 : 1.0;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);

  const boneMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0xd8cbb2 : 0xcfc4ac,
    roughness: 0.78,
    metalness: 0.06,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: isBoss ? 0x262932 : 0x3b4048,
    roughness: 0.4,
    metalness: 0.82,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc99c42,
    roughness: 0.28,
    metalness: 0.9,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0xff4d2e : 0x62f5a8,
    emissive: isBoss ? 0xff3b1f : 0x3fe08a,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: 0x5c1118,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  // Spine & ribcage
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 6), boneMat);
  spine.position.y = 1.08;
  body.add(spine);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.26), boneMat);
  pelvis.position.y = 0.74;
  body.add(pelvis);

  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.02, 0.032, 5, 10), boneMat);
    rib.rotation.x = Math.PI / 2;
    rib.scale.set(1.15, 0.72, 1);
    rib.position.y = 1.1 + i * 0.13;
    rib.castShadow = true;
    body.add(rib);
  }

  if (isBoss) {
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.34), darkMetal);
    chestPlate.position.y = 1.24;
    chestPlate.castShadow = true;
    body.add(chestPlate);
  }

  let cape: THREE.Mesh | undefined;
  if (isBoss) {
    const cGeo = new THREE.PlaneGeometry(0.95, 1.45, 2, 4);
    cGeo.translate(0, -0.7, 0);
    cape = new THREE.Mesh(cGeo, capeMat);
    cape.position.set(0, 1.45, -0.22);
    cape.rotation.x = 0.15;
    body.add(cape);
  }

  // Head (Skull)
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 7), boneMat);
  skull.scale.set(0.95, 1.05, 1.05);
  skull.position.y = 0.14;
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.18), boneMat);
  jaw.position.set(0, 0.0, 0.08);
  head.add(jaw);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), eyeMat);
  eyeL.position.set(-0.075, 0.16, 0.18);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.075;
  head.add(eyeL, eyeR);

  if (isBoss) {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.16, 8), goldMat);
    crown.position.y = 0.34;
    head.add(crown);
    for (let i = 0; i < 4; i++) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24, 5), goldMat);
      const a = (i / 4) * Math.PI * 2;
      horn.position.set(Math.cos(a) * 0.19, 0.48, Math.sin(a) * 0.19);
      horn.rotation.z = -Math.cos(a) * 0.35;
      head.add(horn);
    }
  } else {
    const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.028, 5, 10), darkMetal);
    helmBand.rotation.x = Math.PI / 2;
    helmBand.position.y = 0.25;
    head.add(helmBand);
  }

  // Right arm & weapon
  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 1.4, 0);
  body.add(rightArm);
  const rBone = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.62, 6), boneMat);
  rBone.position.y = -0.3;
  rBone.castShadow = true;
  rightArm.add(rBone);

  if (isBoss) {
    const pR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), darkMetal);
    rightArm.add(pR);
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 5), goldMat);
    sp.position.set(0.16, 0.18, 0);
    sp.rotation.z = -0.4;
    rightArm.add(sp);
  }

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.58, 0.08);
  weaponPivot.rotation.x = Math.PI * 0.42;
  rightArm.add(weaponPivot);

  const bladeLen = isBoss ? 1.55 : 0.98;
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(isBoss ? 0.18 : 0.09, bladeLen, 0.04),
    isBoss ? goldMat : darkMetal,
  );
  blade.position.y = bladeLen * 0.5 + 0.1;
  blade.castShadow = true;
  const wGuard = new THREE.Mesh(new THREE.BoxGeometry(isBoss ? 0.48 : 0.28, 0.06, 0.08), darkMetal);
  wGuard.position.y = 0.1;
  weaponPivot.add(blade, wGuard);

  // Left arm & battered shield
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 1.4, 0);
  body.add(leftArm);
  const lBone = rBone.clone();
  leftArm.add(lBone);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(isBoss ? 0.36 : 0.26, isBoss ? 0.36 : 0.26, 0.05, 8), darkMetal);
  sh.rotation.x = Math.PI / 2;
  sh.rotation.z = 0.4;
  sh.position.set(-0.1, -0.32, 0.12);
  leftArm.add(sh);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.72, 0);
  body.add(leftLeg);
  const lLegBone = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.72, 6), boneMat);
  lLegBone.position.y = -0.36;
  lLegBone.castShadow = true;
  leftLeg.add(lLegBone);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.72, 0);
  body.add(rightLeg);
  rightLeg.add(lLegBone.clone());

  const { hitMaterials, baseColors, baseEmissive } = collectHitMaterials(body);
  const contactShadow = createContactShadowMesh(textures.contactShadow, isBoss ? 1.35 : 0.65);
  root.add(contactShadow);

  const hp = createHpBar(isBoss ? 0 : 1.1, isBoss ? 4.2 : 2.35);
  if (!isBoss) root.add(hp.group);

  return {
    root,
    body,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    weaponPivot,
    cape,
    contactShadow,
    hitMaterials,
    baseColors,
    baseEmissive,
    hpBarGroup: hp.group,
    hpBarFill: hp.fill,
    isBoss,
    radius: isBoss ? 1.25 : 0.62,
    height: isBoss ? 3.5 : 1.95,
  };
}

function createCerberusRig(textures: ProceduralTextureSet, isBoss: boolean): EnemyRig {
  const scale = isBoss ? 1.65 : 1.0;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);

  const hideMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0x1e1314 : 0x261a18,
    roughness: 0.78,
    metalness: 0.14,
  });
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xff6a24,
    emissive: 0xff4500,
    emissiveIntensity: isBoss ? 2.2 : 1.4,
    roughness: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3b3e45,
    roughness: 0.35,
    metalness: 0.85,
  });
  const fangMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc7,
    roughness: 0.4,
  });

  // Muscular torso
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 1.35), hideMat);
  chest.position.set(0, 0.86, 0);
  chest.castShadow = true;
  body.add(chest);

  const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.62, 0.75), hideMat);
  haunch.position.set(0, 0.82, -0.58);
  haunch.castShadow = true;
  body.add(haunch);

  // Glowing magma spine ridge
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 5), isBoss ? magmaMat : ironMat);
    spike.position.set(0, 1.3, 0.35 - i * 0.32);
    spike.rotation.x = -0.35;
    body.add(spike);
  }

  // Spiked collar across shoulders
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 12), ironMat);
  collar.position.set(0, 1.0, 0.62);
  body.add(collar);

  // 3 Distinct Hellhound Heads!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.08, 0.62);
  body.add(headGroup);

  const extraHeads: THREE.Group[] = [];
  const headOffsets = [
    { x: 0, y: 0.14, z: 0.16, ry: 0 },
    { x: -0.44, y: 0.02, z: 0.04, ry: 0.36 },
    { x: 0.44, y: 0.02, z: 0.04, ry: -0.36 },
  ];

  for (const off of headOffsets) {
    const h = new THREE.Group();
    h.position.set(off.x, off.y, off.z);
    h.rotation.y = off.ry;
    headGroup.add(h);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.38, 6), hideMat);
    neck.rotation.x = Math.PI * 0.38;
    neck.position.set(0, 0, 0.12);
    h.add(neck);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.32), hideMat);
    cranium.position.set(0, 0.08, 0.32);
    cranium.castShadow = true;
    h.add(cranium);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.28), hideMat);
    snout.position.set(0, 0.03, 0.56);
    h.add(snout);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.24), hideMat);
    jaw.position.set(0, -0.07, 0.52);
    jaw.rotation.x = 0.25;
    h.add(jaw);

    // Fangs
    const fL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 4), fangMat);
    fL.position.set(-0.06, -0.03, 0.66);
    fL.rotation.x = Math.PI;
    const fR = fL.clone();
    fR.position.x = 0.06;
    h.add(fL, fR);

    // Glowing ember eyes
    const eL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), magmaMat);
    eL.position.set(-0.085, 0.12, 0.46);
    const eR = eL.clone();
    eR.position.x = 0.085;
    h.add(eL, eR);

    // Pointed ears / horns
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), isBoss ? magmaMat : hideMat);
    earL.position.set(-0.11, 0.28, 0.26);
    earL.rotation.z = 0.25;
    const earR = earL.clone();
    earR.position.x = 0.11;
    earR.rotation.z = -0.25;
    h.add(earL, earR);

    extraHeads.push(h);
  }

  // 4 Articulated Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.34, 0.65, 0.42);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.34, 0.65, 0.42);
  const legGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.66, 6);
  const legMeshFL = new THREE.Mesh(legGeo, hideMat);
  legMeshFL.position.y = -0.32;
  legMeshFL.castShadow = true;
  leftLeg.add(legMeshFL);
  rightLeg.add(legMeshFL.clone());

  const backLegL = new THREE.Group();
  backLegL.position.set(-0.32, 0.65, -0.62);
  backLegL.add(legMeshFL.clone());
  const backLegR = new THREE.Group();
  backLegR.position.set(0.32, 0.65, -0.62);
  backLegR.add(legMeshFL.clone());
  body.add(leftLeg, rightLeg, backLegL, backLegR);

  // Fiery spiked tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.72, 5), magmaMat);
  tail.position.set(0, 1.0, -1.1);
  tail.rotation.x = -0.9;
  body.add(tail);

  const { hitMaterials, baseColors, baseEmissive } = collectHitMaterials(body);
  const contactShadow = createContactShadowMesh(textures.contactShadow, isBoss ? 1.7 : 0.95);
  root.add(contactShadow);

  const hp = createHpBar(isBoss ? 0 : 1.35, isBoss ? 3.2 : 2.05);
  if (!isBoss) root.add(hp.group);

  return {
    root,
    body,
    head: headGroup,
    leftLeg,
    rightLeg,
    leftArm: backLegL,
    rightArm: backLegR,
    extraHeads,
    contactShadow,
    hitMaterials,
    baseColors,
    baseEmissive,
    hpBarGroup: hp.group,
    hpBarFill: hp.fill,
    isBoss,
    radius: isBoss ? 1.55 : 0.92,
    height: isBoss ? 2.6 : 1.6,
  };
}

function createMedusaRig(textures: ProceduralTextureSet, isBoss: boolean): EnemyRig {
  const scale = isBoss ? 1.65 : 1.0;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.scale.setScalar(scale);
  root.add(body);

  const scaleMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0x1b5c49 : 0x245e4d,
    roughness: 0.44,
    metalness: 0.3,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x7ea696,
    roughness: 0.62,
    metalness: 0.08,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: isBoss ? 0xd9a848 : 0xa87c3a,
    roughness: 0.28,
    metalness: 0.88,
  });
  const jadeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x4dffbe,
    emissive: 0x1ae695,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });

  // Coiled serpentine lower body
  const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.17, 7, 14), scaleMat);
  coil1.rotation.x = Math.PI / 2;
  coil1.position.y = 0.17;
  coil1.castShadow = true;
  body.add(coil1);

  const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.145, 7, 12), scaleMat);
  coil2.rotation.x = Math.PI / 2;
  coil2.position.y = 0.44;
  body.add(coil2);

  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.58, 6), scaleMat);
  tailTip.position.set(0.35, 0.22, -0.35);
  tailTip.rotation.z = -1.2;
  body.add(tailTip);

  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.68, 8), scaleMat);
  waist.position.y = 0.78;
  waist.castShadow = true;
  body.add(waist);

  // Bronze armored torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.54, 8), bronzeMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  body.add(torso);

  // Arms with jade claws
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.32, 1.4, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.32, 1.4, 0);
  const armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.56, 6);
  const lMesh = new THREE.Mesh(armGeo, skinMat);
  lMesh.position.y = -0.26;
  leftArm.add(lMesh);
  const rMesh = lMesh.clone();
  rightArm.add(rMesh);

  const orbL = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), jadeGlowMat);
  orbL.position.set(0, -0.56, 0.05);
  const orbR = orbL.clone();
  leftArm.add(orbL);
  rightArm.add(orbR);
  body.add(leftArm, rightArm);

  // Head & Animated Snake Crown
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  body.add(head);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.195, 10, 8), skinMat);
  face.scale.set(0.92, 1.1, 0.98);
  face.position.y = 0.12;
  face.castShadow = true;
  head.add(face);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), jadeGlowMat);
  eyeL.position.set(-0.072, 0.14, 0.175);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.072;
  head.add(eyeL, eyeR);

  if (isBoss) {
    const tiara = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 12, Math.PI), bronzeMat);
    tiara.position.set(0, 0.24, 0.04);
    tiara.rotation.x = 0.35;
    head.add(tiara);
  }

  // 7 twisting snakes radiating from head!
  const snakes: THREE.Group[] = [];
  const snakeCount = isBoss ? 9 : 7;
  for (let i = 0; i < snakeCount; i++) {
    const sGroup = new THREE.Group();
    const angle = (i / snakeCount) * Math.PI * 2;
    sGroup.position.set(Math.cos(angle) * 0.15, 0.24, Math.sin(angle) * 0.12 - 0.02);
    sGroup.rotation.y = angle;
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 0.26, 5), scaleMat);
    seg1.position.set(0.08, 0.12, 0);
    seg1.rotation.z = -0.55;
    const sHead = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 4), jadeGlowMat);
    sHead.position.set(0.18, 0.24, 0);
    sHead.rotation.z = -1.25;
    sGroup.add(seg1, sHead);
    head.add(sGroup);
    snakes.push(sGroup);
  }

  // Petrification Gaze Cone Telegraph!
  const gazeLen = isBoss ? 14.5 : 10.5;
  const gazeGeo = new THREE.ConeGeometry(isBoss ? 3.8 : 2.8, gazeLen, 14, 1, true);
  gazeGeo.rotateX(-Math.PI / 2);
  gazeGeo.translate(0, 0, gazeLen / 2);
  const gazeMat = new THREE.MeshBasicMaterial({
    color: 0x3effb5,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const gazeCone = new THREE.Mesh(gazeGeo, gazeMat);
  gazeCone.position.set(0, 1.55 * scale, 0.25);
  gazeCone.visible = false;
  root.add(gazeCone);

  const { hitMaterials, baseColors, baseEmissive } = collectHitMaterials(body);
  const contactShadow = createContactShadowMesh(textures.contactShadow, isBoss ? 1.35 : 0.72);
  root.add(contactShadow);

  const hp = createHpBar(isBoss ? 0 : 1.15, isBoss ? 4.0 : 2.55);
  if (!isBoss) root.add(hp.group);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    snakes,
    gazeCone,
    gazeMat,
    contactShadow,
    hitMaterials,
    baseColors,
    baseEmissive,
    hpBarGroup: hp.group,
    hpBarFill: hp.fill,
    isBoss,
    radius: isBoss ? 1.2 : 0.68,
    height: isBoss ? 3.4 : 2.05,
  };
}

export function createEnemyRig(kind: EnemyKind, textures: ProceduralTextureSet): EnemyRig {
  switch (kind) {
    case 'skeleton':
      return createSkeletonRig(textures, false);
    case 'boss_ossario':
      return createSkeletonRig(textures, true);
    case 'cerberus':
      return createCerberusRig(textures, false);
    case 'boss_ortros':
      return createCerberusRig(textures, true);
    case 'medusa':
      return createMedusaRig(textures, false);
    case 'boss_euryale':
      return createMedusaRig(textures, true);
  }
}

export function createBrazierProp(colorHex: number): { group: THREE.Group; flame: THREE.Mesh; light: THREE.PointLight } {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262930, metalness: 0.8, roughness: 0.45 });
  const coalMat = new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 1.5, roughness: 0.5 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.24, 6), ironMat);
  base.position.y = 0.12;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.35, 6), ironMat);
  stem.position.y = 0.86;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.22, 0.36, 7), ironMat);
  bowl.position.y = 1.62;
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.12, 7), coalMat);
  coals.position.y = 1.76;

  const flameMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.65, 6), flameMat);
  flame.position.y = 2.08;

  const light = new THREE.PointLight(colorHex, 14, 16, 1.6);
  light.position.y = 2.35;

  group.add(base, stem, bowl, coals, flame, light);
  return { group, flame, light };
}

export function createRunicChest(textures: ProceduralTextureSet): {
  group: THREE.Group;
  lid: THREE.Group;
  glow: THREE.Mesh;
} {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b261b, roughness: 0.82, metalness: 0.08 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.28, metalness: 0.9 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.56, 0.72), woodMat);
  box.position.y = 0.28;
  box.castShadow = true;
  const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.76), goldMat);
  band1.position.set(-0.34, 0.28, 0);
  const band2 = band1.clone();
  band2.position.x = 0.34;
  group.add(box, band1, band2);

  const lid = new THREE.Group();
  lid.position.set(0, 0.56, -0.36);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.22, 0.74), woodMat);
  lidMesh.position.set(0, 0.11, 0.36);
  lidMesh.castShadow = true;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.08), goldMat);
  lock.position.set(0, 0.06, 0.74);
  lid.add(lidMesh, lock);
  group.add(lid);

  const glow = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24),
    new THREE.MeshBasicMaterial({ color: 0xffd272, transparent: true, opacity: 0.8 }),
  );
  glow.position.y = 1.05;
  group.add(glow);

  group.add(createContactShadowMesh(textures.contactShadow, 0.75));
  return { group, lid, glow };
}

export function createPortalGate(colorHex: number): {
  group: THREE.Group;
  ring: THREE.Mesh;
  core: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.88, metalness: 0.08 });
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.2, 0.9), stoneMat);
  pillarL.position.set(-2.1, 2.6, 0);
  pillarL.castShadow = true;
  const pillarR = pillarL.clone();
  pillarR.position.x = 2.1;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.9, 1.15), stoneMat);
  lintel.position.set(0, 5.2, 0);
  lintel.castShadow = true;
  const step = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.35, 2.2), stoneMat);
  step.position.set(0, 0.175, 0);
  group.add(pillarL, pillarR, lintel, step);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.12, 8, 28),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );
  ring.position.set(0, 2.45, 0);
  ring.visible = false;
  group.add(ring);

  const core = new THREE.Mesh(
    new THREE.CircleGeometry(1.65, 24),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  core.position.set(0, 2.45, 0);
  core.visible = false;
  group.add(core);

  const light = new THREE.PointLight(colorHex, 0, 18, 1.5);
  light.position.set(0, 2.5, 1.5);
  group.add(light);

  return { group, ring, core, light };
}
