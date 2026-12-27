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
  cape: THREE.Mesh;
  swordBlade: THREE.Mesh;
  swordGlow: THREE.Mesh;
  swordMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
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

const SWORD_TIERS = [
  { color: 0x9aa2ab, emissive: 0x000000, eInt: 0, glow: 0x8090a0, metal: 0.85, rough: 0.35 },
  { color: 0xc2cbd4, emissive: 0x162233, eInt: 0.15, glow: 0x7cb8ff, metal: 0.92, rough: 0.24 },
  { color: 0xd8c38a, emissive: 0x5c3c0e, eInt: 0.35, glow: 0xf4c76a, metal: 0.95, rough: 0.2 },
  { color: 0x8ad8f0, emissive: 0x1e6091, eInt: 0.55, glow: 0x62d4ff, metal: 0.94, rough: 0.18 },
  { color: 0xf08c46, emissive: 0xc43b0e, eInt: 0.85, glow: 0xff7b2e, metal: 0.9, rough: 0.2 },
  { color: 0xfff0d0, emissive: 0xe69f38, eInt: 1.25, glow: 0xffd570, metal: 0.96, rough: 0.14 },
];

const ARMOR_TIERS = [
  { color: 0x454b54, trim: 0x7f6c4a },
  { color: 0x59626e, trim: 0x9b8252 },
  { color: 0x6a707c, trim: 0xc09b52 },
  { color: 0x2d313c, trim: 0xd4aa5a },
  { color: 0x4b2126, trim: 0xdfad5c },
  { color: 0x2a2f3a, trim: 0xf5c976 },
];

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

export function createHeroRig(textures: ProceduralTextureSet): HeroRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x4e5662,
    metalness: 0.78,
    roughness: 0.32,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xb9944c,
    metalness: 0.9,
    roughness: 0.22,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x6b1f26,
    metalness: 0.08,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x2c201a,
    metalness: 0.1,
    roughness: 0.82,
  });
  const swordMat = new THREE.MeshStandardMaterial({
    color: 0xbac4cf,
    metalness: 0.92,
    roughness: 0.22,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    metalness: 0.2,
    roughness: 0.9,
  });
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xffb84d,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Torso cuirass
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.42), armorMat);
  torso.position.y = 1.2;
  torso.castShadow = true;
  body.add(torso);

  // Chest crest & waist belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.45), leatherMat);
  belt.position.y = 0.88;
  body.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), trimMat);
  buckle.position.set(0, 0.88, 0.23);
  body.add(buckle);

  const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.06), clothMat);
  tabard.position.set(0, 0.65, 0.19);
  body.add(tabard);

  // Tattered medieval cloak
  const capeGeo = new THREE.PlaneGeometry(0.74, 1.15, 2, 4);
  capeGeo.translate(0, -0.55, 0);
  const cape = new THREE.Mesh(capeGeo, clothMat);
  cape.position.set(0, 1.48, -0.22);
  cape.rotation.x = 0.18;
  cape.castShadow = true;
  body.add(cape);

  // Head + Knight Helmet + Plume
  const head = new THREE.Group();
  head.position.set(0, 1.64, 0);
  body.add(head);

  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 8), armorMat);
  helm.position.y = 0.18;
  helm.castShadow = true;
  head.add(helm);

  const helmDome = new THREE.Mesh(new THREE.SphereGeometry(0.225, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), armorMat);
  helmDome.position.y = 0.36;
  head.add(helmDome);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.08), visorMat);
  visor.position.set(0, 0.2, 0.21);
  head.add(visor);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.03), eyeGlowMat);
  eyeL.position.set(-0.075, 0.2, 0.255);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.075;
  head.add(eyeL, eyeR);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 0.44), trimMat);
  crest.position.set(0, 0.56, -0.02);
  head.add(crest);

  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.46, 6), clothMat);
  plume.position.set(0, 0.5, -0.32);
  plume.rotation.x = -1.1;
  head.add(plume);

  // Arms & Pauldrons
  const rightArm = new THREE.Group();
  rightArm.position.set(0.45, 1.46, 0);
  body.add(rightArm);

  const pauldronR = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65), armorMat);
  pauldronR.scale.set(1.15, 0.9, 1.1);
  pauldronR.rotation.z = -0.3;
  pauldronR.castShadow = true;
  rightArm.add(pauldronR);

  const pauldronTrimR = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 6, 12), trimMat);
  pauldronTrimR.rotation.x = Math.PI / 2;
  pauldronTrimR.position.y = -0.04;
  rightArm.add(pauldronTrimR);

  const armUpperR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.56, 7), armorMat);
  armUpperR.position.y = -0.26;
  armUpperR.castShadow = true;
  rightArm.add(armUpperR);

  // Greatsword attached to right arm
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.02, -0.52, 0.08);
  swordGroup.rotation.x = Math.PI * 0.42;
  rightArm.add(swordGroup);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.065), trimMat);
  pommel.position.y = -0.22;
  swordGroup.add(pommel);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 6), leatherMat);
  grip.position.y = -0.02;
  swordGroup.add(grip);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.1), trimMat);
  guard.position.y = 0.18;
  swordGroup.add(guard);

  // Beveled blade geometry using ExtrudeGeometry
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.075, 0);
  bladeShape.lineTo(0.075, 0);
  bladeShape.lineTo(0.055, 1.25);
  bladeShape.lineTo(0, 1.52);
  bladeShape.lineTo(-0.055, 1.25);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  bladeGeo.center();
  const swordBlade = new THREE.Mesh(bladeGeo, swordMat);
  swordBlade.position.y = 0.96;
  swordBlade.castShadow = true;
  swordGroup.add(swordBlade);

  const swordGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffd07a,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const swordGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.09), swordGlowMat);
  swordGlow.position.y = 0.96;
  swordGroup.add(swordGlow);

  // Left arm + Shield
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.45, 1.46, 0);
  body.add(leftArm);

  const pauldronL = pauldronR.clone();
  pauldronL.rotation.z = 0.3;
  leftArm.add(pauldronL);
  const pauldronTrimL = pauldronTrimR.clone();
  leftArm.add(pauldronTrimL);

  const armUpperL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.56, 7), armorMat);
  armUpperL.position.y = -0.26;
  armUpperL.castShadow = true;
  leftArm.add(armUpperL);

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(-0.14, -0.34, 0.14);
  shieldGroup.rotation.y = -0.35;
  leftArm.add(shieldGroup);

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(-0.26, 0.32);
  shieldShape.lineTo(0.26, 0.32);
  shieldShape.lineTo(0.24, -0.1);
  shieldShape.lineTo(0, -0.4);
  shieldShape.lineTo(-0.24, -0.1);
  shieldShape.closePath();
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  const shieldMesh = new THREE.Mesh(shieldGeo, armorMat);
  shieldMesh.castShadow = true;
  shieldGroup.add(shieldMesh);

  const shieldEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.03), trimMat);
  shieldEmblem.position.set(0, 0.0, 0.06);
  const shieldCross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.03), trimMat);
  shieldCross.position.set(0, 0.08, 0.06);
  shieldGroup.add(shieldEmblem, shieldCross);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.19, 0.8, 0);
  body.add(leftLeg);
  const legLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.68, 7), armorMat);
  legLMesh.position.y = -0.36;
  legLMesh.castShadow = true;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.3), leatherMat);
  bootL.position.set(0, -0.72, 0.05);
  leftLeg.add(legLMesh, bootL);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.19, 0.8, 0);
  body.add(rightLeg);
  const legRMesh = legLMesh.clone();
  const bootR = bootL.clone();
  rightLeg.add(legRMesh, bootR);

  // Stone petrification encasing shell (visible when petrified by Medusa!)
  const stoneShellMat = new THREE.MeshStandardMaterial({
    map: textures.petrifyCracks,
    color: 0x8f9694,
    roughness: 0.96,
    metalness: 0.04,
    transparent: true,
    opacity: 0.82,
  });
  const stoneShell = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 2.25, 7), stoneShellMat);
  stoneShell.position.y = 1.12;
  stoneShell.visible = false;
  root.add(stoneShell);

  const contactShadow = createContactShadowMesh(textures.contactShadow, 0.68);
  root.add(contactShadow);

  const allMeshes: THREE.Mesh[] = [];
  body.traverse((obj) => {
    if (obj instanceof THREE.Mesh) allMeshes.push(obj);
  });

  const updateEquipmentVisuals = (eq: EquipmentState) => {
    const sTier = SWORD_TIERS[Math.min(5, Math.max(0, eq.weapon))];
    swordMat.color.setHex(sTier.color);
    swordMat.emissive.setHex(sTier.emissive);
    swordMat.emissiveIntensity = sTier.eInt;
    swordMat.metalness = sTier.metal;
    swordMat.roughness = sTier.rough;
    (swordGlow.material as THREE.MeshBasicMaterial).color.setHex(sTier.glow);
    (swordGlow.material as THREE.MeshBasicMaterial).opacity = eq.weapon >= 2 ? 0.14 + eq.weapon * 0.05 : 0;

    const aTier = ARMOR_TIERS[Math.min(5, Math.max(0, eq.armor))];
    armorMat.color.setHex(aTier.color);
    trimMat.color.setHex(aTier.trim);
  };

  return {
    root,
    body,
    head,
    rightArm,
    leftArm,
    rightLeg,
    leftLeg,
    cape,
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
