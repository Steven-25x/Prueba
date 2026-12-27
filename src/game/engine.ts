import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EpicAudioEngine } from './audio';
import {
  createBrazierProp,
  createEnemyRig,
  createFireballProjectileMesh,
  createHeroRig,
  createPortalGate,
  createRunicChest,
  EnemyRig,
  HeroRig,
} from './models';
import {
  canUnlockSkill,
  canUpgradeFlame,
  computeDerivedStats,
  computeFlameStats,
  createDefaultSave,
  EQUIPMENT_DEFS,
  FLAME_MAX_LEVEL,
  flameXpCost,
  getUpgradeCost,
  loadSave,
  writeSave,
  xpForLevel,
} from './rpgData';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  DerivedStats,
  EnemyKind,
  EquipmentSlot,
  FloatingNumber,
  GameMode,
  HudSnapshot,
  PlatformDef,
  SaveProgress,
  SkillNodeDef,
  ZoneDef,
} from './types';
import { ZONES } from './zones';

interface ActiveEnemy {
  id: number;
  kind: EnemyKind;
  isBoss: boolean;
  rig: EnemyRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  xpReward: number;
  soulReward: number;
  shardChance: number;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'stagger' | 'gaze';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  attackDidHit: boolean;
  specialCooldown: number;
  summonedPhase: boolean;
  animTime: number;
  baseY: number;
  burnTimer: number;
  burnDps: number;
  burnTick: number;
}

interface ActiveFireball {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  damage: number;
  blastRadius: number;
  burnDps: number;
  trailTimer: number;
}

interface ActiveChest {
  id: string;
  x: number;
  y: number;
  z: number;
  souls: number;
  shards: number;
  opened: boolean;
  lid: THREE.Group;
  glow: THREE.Mesh;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
  isEnemy: boolean;
  damage: number;
  hitPlayer: boolean;
  x: number;
  y: number;
  z: number;
}

interface WorldDamageNumber {
  id: number;
  text: string;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  scale: number;
}

// Pre-allocated math helpers to avoid per-frame GC allocations
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CoronaGameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private audio: EpicAudioEngine;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private worldGroup = new THREE.Group();
  private entityGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private skyMesh!: THREE.Mesh;

  private hero!: HeroRig;
  private slashArcMesh!: THREE.Mesh;
  private slashArcTimer = 0;
  private slashArcColor = 0xffdca0;
  private healAuraMesh!: THREE.Mesh;
  private healAuraTimer = 0;

  private save: SaveProgress;
  private stats: DerivedStats;
  private mode: GameMode = 'title';
  private zoneIndex = 0;
  private zone: ZoneDef = ZONES[0];

  // Wave / encounter state
  private waveIndex = 0;
  private totalEnemiesInWave = 0;
  private bossSpawned = false;
  private portalOpen = false;
  private openedChestIds = new Set<string>();
  private portalRef: ReturnType<typeof createPortalGate> | null = null;
  private braziers: Array<{ flame: THREE.Mesh; light: THREE.PointLight; phase: number }> = [];
  private ambientPoints: THREE.Points | null = null;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 16;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = Math.PI;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBuffer = 0;
  private jumpsUsed = 0;

  private hp = 180;
  private stamina = 100;
  private mana = 100;
  private outOfCombatTimer = 0;
  private playerInvuln = 0;
  private playerHurtFlash = 0;

  // Combat state
  private attackTimer = 0;
  private attackDuration = 0;
  private attackHitDone = false;
  private attackKind: 'none' | 'light1' | 'light2' | 'light3' | 'heavy' | 'ember' | 'whirl' = 'none';
  private comboStep = 0;
  private comboResetTimer = 0;
  private comboCount = 0;
  private comboHudTimer = 0;
  private attackBuffer: 'none' | 'light' | 'heavy' | 'ember' | 'whirl' = 'none';

  // Dodge
  private dodgeTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 0;
  private dodgeCooldown = 0;

  // Petrification (Medusa mechanic!)
  private petrifyProgress = 0; // 0..1 buildup
  private petrifyTimer = 0; // >0 means frozen in stone!
  private petrifyDuration = 3.2;
  private petrifyStruggle = 0;

  // Cooldowns
  private cdEmber = 0;
  private cdWhirl = 0;
  private cdSeal = 0;
  private cdHeavy = 0;

  // Camera (elevated 3/4 ARPG angle ~45° pitch)
  private camYaw = 0;
  private camPitch = 0.78;
  private camDist = 13.6;
  private camTargetX = 0;
  private camTargetY = 1.18;
  private camTargetZ = 16;
  private shakeAmp = 0;
  private titleOrbit = 0;

  // Hitstop & timing
  private hitstopTimer = 0;
  private elapsed = 0;
  private lastTime = 0;
  private frameId = 0;
  private disposed = false;
  private snapAccum = 0;

  // Entities & pools
  private enemies: ActiveEnemy[] = [];
  private chests: ActiveChest[] = [];
  private fireballs: ActiveFireball[] = [];
  private particles: Particle[] = [];
  private particlePool: THREE.Mesh[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private damageNumbers: WorldDamageNumber[] = [];
  private nextId = 1;
  private fireballCastSpawned = false;
  private flameHintShown = false;

  // Banner / toast
  private bannerText = '';
  private bannerSub = '';
  private bannerTimer = 0;
  private bannerDuration = 2.6;
  private toastText = '';
  private toastTimer = 0;

  // Input state
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private rightDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private rightDownTime = 0;
  private rightMoved = 0;
  private camTouchId: number | null = null;
  private camTouchX = 0;
  private camTouchY = 0;

  // Bound listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onResizeBound: () => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchMoveBound: (e: TouchEvent) => void;
  private onTouchEndBound: (e: TouchEvent) => void;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.audio = new EpicAudioEngine();
    this.save = loadSave();
    this.audio.setMuted(this.save.muted);
    this.stats = computeDerivedStats(this.save);
    this.zoneIndex = Math.min(ZONES.length - 1, Math.max(0, this.save.currentZone));
    this.zone = ZONES[this.zoneIndex];
    this.isSoftwareGl = detectSoftwareGl();

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.handleBlur.bind(this);
    this.onResizeBound = this.handleResize.bind(this);
    this.onTouchStartBound = this.handleTouchStart.bind(this);
    this.onTouchMoveBound = this.handleTouchMove.bind(this);
    this.onTouchEndBound = this.handleTouchEnd.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onWheelBound = this.handleWheel.bind(this);

    this.initScene();
    this.loadZone(this.zoneIndex, true);
    this.attachListeners();
    this.emitSnapshot();

    this.lastTime = performance.now();
    this.loop();
  }

  private initScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.container.appendChild(this.renderer.domElement);

    // WebGL context loss guard
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.handleResize();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.zone.skyHorizon);
    this.scene.fog = new THREE.FogExp2(this.zone.fogColor, this.zone.fogDensity);

    // Zero-dependency PBR studio reflections for metallic armor & blades
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.25, 220);

    // 3-point atmospheric lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x5c7ca8, 0x2a241e, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd5a0, 2.0);
    this.keyLight.position.set(18, 28, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 80;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7aa4e0, 0.85);
    this.rimLight.position.set(-20, 16, -24);
    this.scene.add(this.rimLight);

    // Gradient sky dome
    const skyGeo = new THREE.SphereGeometry(140, 20, 14);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(this.zone.skyTop) },
        horizonColor: { value: new THREE.Color(this.zone.skyHorizon) },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        varying vec3 vWorld;
        void main() {
          float h = normalize(vWorld).y;
          float t = clamp(pow(max(h, 0.0), 0.6), 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, t);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.scene.add(this.worldGroup);
    this.scene.add(this.entityGroup);
    this.scene.add(this.vfxGroup);

    // Hero knight rig
    this.hero = createHeroRig(this.textures);
    this.hero.updateEquipmentVisuals(this.save.equipment);
    this.scene.add(this.hero.root);

    // Sword slash arc VFX
    const arcGeo = new THREE.RingGeometry(1.1, 3.05, 16, 1, -Math.PI * 0.65, Math.PI * 1.3);
    const arcMat = new THREE.MeshBasicMaterial({
      map: this.textures.slashArc,
      color: 0xffdca0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.slashArcMesh = new THREE.Mesh(arcGeo, arcMat);
    this.slashArcMesh.rotation.x = -Math.PI / 2;
    this.slashArcMesh.visible = false;
    this.vfxGroup.add(this.slashArcMesh);

    // Sacred seal healing aura
    this.healAuraMesh = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.14, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd778,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.healAuraMesh.rotation.x = Math.PI / 2;
    this.healAuraMesh.visible = false;
    this.vfxGroup.add(this.healAuraMesh);

    // Pre-allocate reusable particle pool
    const pGeo = new THREE.SphereGeometry(0.11, 5, 5);
    for (let i = 0; i < 65; i++) {
      const m = new THREE.Mesh(
        pGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffcc66,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.vfxGroup.add(m);
      this.particlePool.push(m);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0];
      g.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }
  }

  private loadZone(index: number, isTitleLoad = false): void {
    this.zoneIndex = Math.max(0, Math.min(ZONES.length - 1, index));
    this.zone = ZONES[this.zoneIndex];
    this.save.currentZone = this.zoneIndex;
    if (!isTitleLoad) writeSave(this.save);

    // Clear previous zone geometry & entities
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.entityGroup);
    this.enemies = [];
    this.chests = [];
    this.braziers = [];
    this.portalRef = null;
    this.ambientPoints = null;
    this.shockwaves.forEach((s) => {
      this.vfxGroup.remove(s.mesh);
      s.mesh.geometry.dispose();
      (s.mesh.material as THREE.Material).dispose();
    });
    this.shockwaves = [];
    this.fireballs.forEach((f) => {
      this.vfxGroup.remove(f.mesh);
      f.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    });
    this.fireballs = [];
    this.damageNumbers = [];

    // Update atmosphere & lighting
    this.scene.background = new THREE.Color(this.zone.skyHorizon);
    this.scene.fog = new THREE.FogExp2(this.zone.fogColor, this.zone.fogDensity);
    const skyMat = this.skyMesh.material as THREE.ShaderMaterial;
    skyMat.uniforms.topColor.value.setHex(this.zone.skyTop);
    skyMat.uniforms.horizonColor.value.setHex(this.zone.skyHorizon);

    this.keyLight.color.setHex(this.zone.keyLightColor);
    this.keyLight.intensity = this.zone.keyLightIntensity;
    this.hemiLight.color.setHex(this.zone.hemiSky);
    this.hemiLight.groundColor.setHex(this.zone.hemiGround);
    this.hemiLight.intensity = this.zone.hemiIntensity;

    // Extended outdoor ground fading naturally into horizon fog (never a floating box!)
    const groundMap = this.textures.groundMaps[this.zone.accentKind];
    const outerGeo = new THREE.PlaneGeometry(180, 180);
    const outerMat = new THREE.MeshStandardMaterial({
      color: this.zone.accentKind === 'magma' ? 0x3b170e : this.zone.accentKind === 'jade' ? 0x10211f : 0x181c20,
      roughness: 0.96,
      metalness: 0.04,
      emissive: this.zone.accentKind === 'magma' ? 0x451205 : 0x000000,
      emissiveIntensity: this.zone.accentKind === 'magma' ? 0.55 : 0,
    });
    const outerGround = new THREE.Mesh(outerGeo, outerMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -2.2;
    this.worldGroup.add(outerGround);

    // Main playable stone arena deck
    const arenaW = this.zone.halfW * 2 + 4;
    const arenaD = this.zone.halfD * 2 + 4;
    const deckGeo = new THREE.BoxGeometry(arenaW, 2.2, arenaD);
    const deckMat = new THREE.MeshStandardMaterial({
      map: groundMap,
      bumpMap: this.textures.groundBump,
      bumpScale: 0.08,
      roughnessMap: this.textures.groundRoughness,
      color: this.zone.groundTint,
      roughness: 0.88,
      metalness: 0.06,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -1.1;
    deck.receiveShadow = true;
    this.worldGroup.add(deck);

    // Subtle carved arena center medallion (raised >=0.025 to avoid Z-fighting)
    const medRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.7, 32),
      new THREE.MeshStandardMaterial({
        color: this.zone.accentColor,
        roughness: 0.45,
        metalness: 0.7,
        emissive: this.zone.accentColor,
        emissiveIntensity: 0.18,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    medRing.rotation.x = -Math.PI / 2;
    medRing.position.y = 0.03;
    this.worldGroup.add(medRing);

    // Natural cliff outcrops & gothic ruined arches framing the perimeter
    const rockMat = new THREE.MeshStandardMaterial({
      color: this.zone.stoneTint,
      map: this.textures.stoneMap,
      bumpMap: this.textures.stoneBump,
      bumpScale: 0.12,
      roughness: 0.92,
      metalness: 0.05,
    });
    const spireGeo = new THREE.DodecahedronGeometry(3.5, 0);
    const spireCount = 34;
    const spireInst = new THREE.InstancedMesh(spireGeo, rockMat, spireCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < spireCount; i++) {
      const angle = (i / spireCount) * Math.PI * 2;
      const rx = (this.zone.halfW + 4.5 + (i % 3) * 2.2) * Math.cos(angle);
      const rz = (this.zone.halfD + 4.2 + ((i + 1) % 3) * 2.2) * Math.sin(angle);
      // Leave slight visual opening behind portal
      dummy.position.set(rx, 0.8 + (i % 4) * 1.4, rz);
      dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
      const sx = 0.9 + (i % 4) * 0.35;
      const sy = 1.6 + (i % 5) * 0.7;
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      spireInst.setMatrixAt(i, dummy.matrix);
    }
    spireInst.computeBoundingSphere();
    this.worldGroup.add(spireInst);

    // Ruined gothic battlements along side borders
    const battlementGeo = new THREE.BoxGeometry(1.4, 3.8, 1.4);
    for (let i = -2; i <= 2; i++) {
      const zOff = i * 8.5;
      const bL = new THREE.Mesh(battlementGeo, rockMat);
      bL.position.set(-this.zone.halfW - 1.2, 1.9, zOff);
      bL.castShadow = true;
      const bR = bL.clone();
      bR.position.x = this.zone.halfW + 1.2;
      this.worldGroup.add(bL, bR);
    }

    // Elevated platforms & Medusa-gaze-blocking pillars
    for (const p of this.zone.platforms) {
      this.buildPlatformMesh(p, rockMat);
    }

    // Atmospheric flickering braziers
    this.zone.braziers.forEach((b, idx) => {
      const br = createBrazierProp(this.zone.brazierColor);
      br.group.position.set(b.x, b.y, b.z);
      this.worldGroup.add(br.group);
      this.braziers.push({ flame: br.flame, light: br.light, phase: idx * 1.37 });
    });

    // Runic exploration chests on elevated platforms
    for (const c of this.zone.chests) {
      const ch = createRunicChest(this.textures);
      ch.group.position.set(c.x, c.y, c.z);
      const opened = this.openedChestIds.has(c.id);
      if (opened) {
        ch.lid.rotation.x = -1.7;
        ch.glow.visible = false;
      }
      this.worldGroup.add(ch.group);
      this.chests.push({
        id: c.id,
        x: c.x,
        y: c.y,
        z: c.z,
        souls: c.souls,
        shards: c.shards,
        opened,
        lid: ch.lid,
        glow: ch.glow,
      });
    }

    // Portal del Jefe / Reino
    const portal = createPortalGate(this.zone.accentColor);
    portal.group.position.set(this.zone.portalPos.x, this.zone.portalPos.y, this.zone.portalPos.z);
    this.worldGroup.add(portal.group);
    this.portalRef = portal;

    // Ambient floating ash / embers / jade spores
    const pCount = 90;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * this.zone.halfW * 2.2;
      positions[i * 3 + 1] = 0.5 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * this.zone.halfD * 2.2;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: this.zone.accentColor,
      map: this.textures.particleGlow,
      size: 0.42,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientPoints = new THREE.Points(ptsGeo, ptsMat);
    this.worldGroup.add(this.ambientPoints);

    // Reset player at spawn
    this.px = this.zone.playerSpawn.x;
    this.py = this.zone.playerSpawn.y;
    this.pz = this.zone.playerSpawn.z;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.pYaw = Math.PI;
    this.camYaw = 0;
    this.grounded = true;
    this.jumpsUsed = 0;
    this.petrifyProgress = 0;
    this.petrifyTimer = 0;
    this.petrifyStruggle = 0;
    this.stats = computeDerivedStats(this.save);
    this.hp = this.stats.maxHp;
    this.stamina = this.stats.maxStamina;
    this.mana = this.stats.maxMana;
    this.hero.updateEquipmentVisuals(this.save.equipment);
    this.hero.stoneShell.visible = false;
    this.hero.root.position.set(this.px, this.py, this.pz);
    this.hero.root.rotation.y = this.pYaw;

    // Reset encounter progression
    this.waveIndex = 0;
    this.bossSpawned = false;
    this.portalOpen = false;
    this.spawnWave(0);

    if (!isTitleLoad) {
      this.showBanner(this.zone.name, this.zone.subtitle, 2.8);
    }
    this.emitSnapshot();
  }

  private buildPlatformMesh(p: PlatformDef, baseMat: THREE.MeshStandardMaterial): void {
    const grp = new THREE.Group();
    const isPillar = p.kind === 'pillar';

    if (isPillar) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(p.w * 0.44, p.w * 0.5, p.h, 10),
        baseMat,
      );
      col.position.set(p.x, p.h / 2, p.z);
      col.castShadow = true;
      col.receiveShadow = true;
      grp.add(col);

      const capMat = new THREE.MeshStandardMaterial({
        color: this.zone.accentColor,
        roughness: 0.45,
        metalness: 0.55,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(p.w * 1.16, 0.45, p.d * 1.16), baseMat);
      base.position.set(p.x, 0.225, p.z);
      const top = new THREE.Mesh(new THREE.BoxGeometry(p.w * 1.12, 0.34, p.d * 1.12), baseMat);
      top.position.set(p.x, p.h - 0.17, p.z);
      const trim = new THREE.Mesh(new THREE.TorusGeometry(p.w * 0.46, 0.06, 6, 12), capMat);
      trim.rotation.x = Math.PI / 2;
      trim.position.set(p.x, p.h - 0.38, p.z);
      grp.add(base, top, trim);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(p.w, Math.max(0.05, p.h - 0.03), p.d), baseMat);
      body.position.set(p.x, p.y - p.h / 2 - 0.015, p.z);
      body.castShadow = true;
      body.receiveShadow = true;
      grp.add(body);

      const rimMat = new THREE.MeshStandardMaterial({
        color: p.kind === 'altar' || p.kind === 'plinth' ? this.zone.accentColor : 0x7b7f86,
        roughness: 0.55,
        metalness: p.kind === 'altar' ? 0.5 : 0.2,
      });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.18, 0.16, p.d + 0.18), rimMat);
      slab.position.set(p.x, p.y - 0.08, p.z);
      slab.receiveShadow = true;
      grp.add(slab);
    }

    this.worldGroup.add(grp);
  }

  private spawnWave(waveIdx: number): void {
    const wave = this.zone.waves[waveIdx];
    if (!wave) return;
    this.waveIndex = waveIdx;
    this.totalEnemiesInWave = wave.length;
    for (const sp of wave) {
      this.spawnEnemy(sp.kind, sp.x, sp.y ?? 0, sp.z);
    }
  }

  private spawnEnemy(kind: EnemyKind, x: number, y: number, z: number): ActiveEnemy {
    const rig = createEnemyRig(kind, this.textures);
    const zoneScale = 1 + this.zoneIndex * 0.38;
    let maxHp = 95;
    let damage = 14;
    let speed = 4.2;
    let xpReward = 26;
    let soulReward = 14;
    let shardChance = 0.22;

    switch (kind) {
      case 'skeleton':
        maxHp = Math.round(92 * zoneScale);
        damage = Math.round(14 * zoneScale);
        speed = 4.3;
        xpReward = 24;
        soulReward = 14;
        shardChance = 0.22;
        break;
      case 'cerberus':
        maxHp = Math.round(140 * zoneScale);
        damage = Math.round(19 * zoneScale);
        speed = 6.1;
        xpReward = 38;
        soulReward = 22;
        shardChance = 0.34;
        break;
      case 'medusa':
        maxHp = Math.round(122 * zoneScale);
        damage = Math.round(16 * zoneScale);
        speed = 3.2;
        xpReward = 44;
        soulReward = 26;
        shardChance = 0.42;
        break;
      case 'boss_ossario':
        maxHp = 780;
        damage = 28;
        speed = 4.7;
        xpReward = 190;
        soulReward = 140;
        shardChance = 1.0;
        break;
      case 'boss_ortros':
        maxHp = 1120;
        damage = 34;
        speed = 6.4;
        xpReward = 260;
        soulReward = 195;
        shardChance = 1.0;
        break;
      case 'boss_euryale':
        maxHp = 1380;
        damage = 38;
        speed = 4.0;
        xpReward = 340;
        soulReward = 260;
        shardChance = 1.0;
        break;
    }

    const groundY = Math.max(y, this.getSurfaceHeightAt(x, z, y + 0.5));
    rig.root.position.set(x, groundY, z);
    this.entityGroup.add(rig.root);

    const enemy: ActiveEnemy = {
      id: this.nextId++,
      kind,
      isBoss: rig.isBoss,
      rig,
      x,
      y: groundY,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      hp: maxHp,
      maxHp,
      damage,
      speed,
      xpReward,
      soulReward,
      shardChance,
      state: 'chase',
      stateTimer: 0,
      attackCooldown: 0.9 + Math.random() * 0.8,
      hitFlash: 0,
      attackDidHit: false,
      specialCooldown: rig.isBoss ? 4.5 : 3.6 + Math.random() * 2.2,
      summonedPhase: false,
      animTime: Math.random() * 6,
      baseY: groundY,
      burnTimer: 0,
      burnDps: 0,
      burnTick: 0,
    };
    this.enemies.push(enemy);
    this.spawnBurst(x, groundY + 1.1, z, this.zone.accentColor, rig.isBoss ? 22 : 8, 4.5);
    return enemy;
  }

  private getSurfaceHeightAt(x: number, z: number, currentY: number): number {
    let best = 0;
    for (const p of this.zone.platforms) {
      const halfW = p.w / 2 + 0.35;
      const halfD = p.d / 2 + 0.35;
      if (Math.abs(x - p.x) <= halfW && Math.abs(z - p.z) <= halfD) {
        if (currentY >= p.y - 0.55 && p.y > best) {
          best = p.y;
        }
      }
    }
    return best;
  }

  // Check if a gaze ray from Medusa to Player is blocked by a solid stone pillar
  private isGazeBlockedByPillar(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 0.001) return false;

    for (const p of this.zone.platforms) {
      if (!p.blocksGaze) continue;
      // Closest point on segment AB to pillar center
      let t = ((p.x - ax) * dx + (p.z - az) * dz) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + dx * t;
      const cz = az + dz * t;
      const distSq = (cx - p.x) ** 2 + (cz - p.z) ** 2;
      const rad = p.w * 0.55;
      if (distSq <= rad * rad) return true;
    }
    return false;
  }

  // ---- Public UI / Shell Actions ----
  public startGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.updateMusicMood();
    this.showBanner(this.zone.name, this.zone.subtitle, 2.8);
    this.emitSnapshot();
  }

  public setMode(nextMode: GameMode): void {
    this.audio.unlock();
    this.mode = nextMode;
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.camTouchId = null;
    if (nextMode === 'playing') {
      this.updateMusicMood();
    }
    this.emitSnapshot();
  }

  public restartZone(): void {
    this.audio.unlock();
    this.loadZone(this.zoneIndex, false);
    this.mode = 'playing';
    this.updateMusicMood();
    this.emitSnapshot();
  }

  public restartCampaign(): void {
    this.audio.unlock();
    this.save = createDefaultSave();
    writeSave(this.save);
    this.openedChestIds.clear();
    this.stats = computeDerivedStats(this.save);
    this.loadZone(0, false);
    this.mode = 'playing';
    this.updateMusicMood();
    this.emitSnapshot();
  }

  public selectZone(zoneIdx: number): void {
    if (zoneIdx > this.save.highestZoneUnlocked) return;
    this.audio.unlock();
    this.loadZone(zoneIdx, false);
    this.mode = 'playing';
    this.updateMusicMood();
    this.emitSnapshot();
  }

  public advanceNextZone(): void {
    this.audio.unlock();
    if (this.zoneIndex + 1 < ZONES.length) {
      this.loadZone(this.zoneIndex + 1, false);
      this.mode = 'playing';
      this.updateMusicMood();
    } else {
      this.mode = 'victory';
      this.audio.setMood('victory');
    }
    this.emitSnapshot();
  }

  public unlockSkill(skill: SkillNodeDef): boolean {
    if (!canUnlockSkill(this.save, skill)) return false;
    this.audio.unlock();
    this.save.unlockedSkills[skill.id] = (this.save.unlockedSkills[skill.id] || 0) + 1;
    this.save.skillPoints -= 1;
    writeSave(this.save);
    const oldMaxHp = this.stats.maxHp;
    this.stats = computeDerivedStats(this.save);
    this.hp = Math.min(this.stats.maxHp, this.hp + Math.max(0, this.stats.maxHp - oldMaxHp));
    this.audio.playLevelUp();
    this.showToast(`Habilidad mejorada: ${skill.name}`);
    this.emitSnapshot();
    return true;
  }

  public upgradeFlameMagic(): boolean {
    if (!canUpgradeFlame(this.save)) return false;
    this.audio.unlock();
    const cost = flameXpCost(this.save.flameLevel);
    this.save.magicXp -= cost;
    this.save.flameLevel = Math.min(FLAME_MAX_LEVEL, this.save.flameLevel + 1);
    writeSave(this.save);
    this.audio.playLevelUp();
    this.audio.playSkill('ember');
    this.spawnBurst(this.px, this.py + 1.3, this.pz, 0xff8b24, 24, 6.4);
    const fStats = computeFlameStats(this.save.flameLevel, this.stats.emberRank);
    this.showToast(
      `¡Poder de las Llamas Nv.${this.save.flameLevel}! (${fStats.count} ${fStats.count === 1 ? 'bola' : 'bolas'} de fuego)`,
    );
    this.flameHintShown = false;
    this.emitSnapshot();
    return true;
  }

  public upgradeEquipment(slot: EquipmentSlot): boolean {
    const def = EQUIPMENT_DEFS.find((e) => e.slot === slot);
    if (!def) return false;
    const cur = this.save.equipment[slot];
    if (cur >= 5) return false;
    const cost = getUpgradeCost(def, cur);
    if (this.save.souls < cost.souls || this.save.shards < cost.shards) return false;

    this.audio.unlock();
    this.save.souls -= cost.souls;
    this.save.shards -= cost.shards;
    this.save.equipment[slot] = cur + 1;
    writeSave(this.save);
    const oldMaxHp = this.stats.maxHp;
    this.stats = computeDerivedStats(this.save);
    this.hp = Math.min(this.stats.maxHp, this.hp + Math.max(0, this.stats.maxHp - oldMaxHp));
    this.hero.updateEquipmentVisuals(this.save.equipment);
    this.audio.playForgeHammer();
    this.showToast(`${def.name} mejorada a +${cur + 1}`);
    this.emitSnapshot();
    return true;
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.save.muted = muted;
    writeSave(this.save);
    this.emitSnapshot();
    return muted;
  }

  public triggerSkill(which: 'ember' | 'whirl' | 'seal'): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (which === 'seal') {
      this.castSacredSeal();
    } else if (which === 'ember') {
      this.tryAttack('ember');
    } else if (which === 'whirl') {
      this.tryAttack('whirl');
    }
  }

  public setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public triggerAttack(kind: 'light' | 'heavy'): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.petrifyTimer > 0) {
      this.struggleStone();
      return;
    }
    this.tryAttack(kind);
  }

  public triggerJump(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.petrifyTimer > 0) {
      this.struggleStone();
      return;
    }
    this.jumpBuffer = 0.14;
  }

  public triggerDodge(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.petrifyTimer > 0) {
      this.struggleStone();
      return;
    }
    this.tryDodge();
  }

  public triggerInteract(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    this.tryInteract();
  }

  private updateMusicMood(): void {
    if (this.mode === 'title') {
      this.audio.setMood('title');
      return;
    }
    if (this.mode === 'victory') {
      this.audio.setMood('victory');
      return;
    }
    const bossAlive = this.enemies.some((e) => e.isBoss);
    if (bossAlive) {
      this.audio.setMood('boss');
    } else if (this.enemies.length > 0) {
      this.audio.setMood('combat');
    } else {
      this.audio.setMood('explore');
    }
  }

  // ---- Input Handling ----
  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('resize', this.onResizeBound);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    canvas.addEventListener('contextmenu', this.onContextMenuBound);
    canvas.addEventListener('wheel', this.onWheelBound, { passive: true });
    canvas.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    canvas.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    canvas.addEventListener('touchend', this.onTouchEndBound);
    canvas.addEventListener('touchcancel', this.onTouchEndBound);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  private handleBlur(): void {
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.rightDragging = false;
    this.camTouchId = null;
  }

  private handleTouchStart(e: TouchEvent): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.camTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    this.camTouchId = t.identifier;
    this.camTouchX = t.clientX;
    this.camTouchY = t.clientY;
  }

  private handleTouchMove(e: TouchEvent): void {
    if (this.mode !== 'playing' || this.camTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.camTouchId) {
        e.preventDefault();
        const dx = t.clientX - this.camTouchX;
        const dy = t.clientY - this.camTouchY;
        this.camTouchX = t.clientX;
        this.camTouchY = t.clientY;
        this.camYaw -= dx * 0.0075;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.32, 1.05);
        break;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (this.camTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.camTouchId) {
        this.camTouchId = null;
        break;
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape') {
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused' || this.mode === 'skills' || this.mode === 'forge') this.setMode('playing');
      return;
    }
    if (code === 'KeyT' || code === 'Tab') {
      if (this.mode === 'playing') this.setMode('skills');
      else if (this.mode === 'skills') this.setMode('playing');
      return;
    }
    if (code === 'KeyI' || code === 'KeyB') {
      if (this.mode === 'playing') this.setMode('forge');
      else if (this.mode === 'forge') this.setMode('playing');
      return;
    }
    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.mode !== 'playing') return;
    const wasDown = this.keys.has(code);
    this.keys.add(code);
    if (wasDown) return;

    this.audio.unlock();

    // If petrified by Medusa, mashing Space/J/Shift chips away stone to break free faster!
    if (this.petrifyTimer > 0) {
      if (code === 'Digit3') {
        this.castSacredSeal();
        return;
      }
      if (code === 'Space' || code === 'KeyJ' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.struggleStone();
      }
      return;
    }

    if (code === 'Space') this.jumpBuffer = 0.14;
    else if (code === 'KeyJ') this.tryAttack('light');
    else if (code === 'KeyK') this.tryAttack('heavy');
    else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') this.tryDodge();
    else if (code === 'Digit1') this.tryAttack('ember');
    else if (code === 'Digit2') this.tryAttack('whirl');
    else if (code === 'Digit3') this.castSacredSeal();
    else if (code === 'KeyF') this.tryInteract();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (e.button === 0) {
      if (this.petrifyTimer > 0) this.struggleStone();
      else this.tryAttack('light');
    } else if (e.button === 2) {
      this.rightDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.rightDownTime = performance.now();
      this.rightMoved = 0;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.rightDragging || this.mode !== 'playing') return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.rightMoved += Math.abs(dx) + Math.abs(dy);
    this.camYaw -= dx * 0.006;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, 0.32, 1.05);
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 2) {
      const heldMs = performance.now() - this.rightDownTime;
      if (this.rightDragging && heldMs < 210 && this.rightMoved < 8 && this.mode === 'playing') {
        if (this.petrifyTimer <= 0) this.tryAttack('heavy');
      }
      this.rightDragging = false;
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.mode !== 'playing') return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.008, 7.0, 19.0);
  }

  // ---- Combat & Actions ----
  private struggleStone(): void {
    this.petrifyStruggle += 0.19;
    this.petrifyTimer = Math.max(0, this.petrifyTimer - 0.34);
    this.shakeAmp = Math.max(this.shakeAmp, 0.14);
    this.spawnBurst(this.px, this.py + 1.2, this.pz, 0x9fa5a2, 6, 3.8);
    if (this.petrifyTimer <= 0 || this.petrifyStruggle >= 1) {
      this.breakPetrification();
    }
  }

  private breakPetrification(): void {
    this.petrifyTimer = 0;
    this.petrifyProgress = 0;
    this.petrifyStruggle = 0;
    this.hero.stoneShell.visible = false;
    this.playerInvuln = Math.max(this.playerInvuln, 0.45);
    this.audio.playStoneBreak();
    this.spawnBurst(this.px, this.py + 1.2, this.pz, 0xa8b0ad, 18, 6.2);
    this.addFloatingNumber('¡LIBRE!', this.px, this.py + 2.4, this.pz, '#e2e8e4', 1.2);
  }

  private tryInteract(): void {
    // Check nearby unopened chest
    for (const c of this.chests) {
      if (c.opened) continue;
      const dist = Math.hypot(this.px - c.x, this.pz - c.z);
      if (dist < 2.6 && Math.abs(this.py - c.y) < 2.0) {
        c.opened = true;
        this.openedChestIds.add(c.id);
        c.lid.rotation.x = -1.7;
        c.glow.visible = false;
        this.save.souls += c.souls;
        this.save.shards += c.shards;
        writeSave(this.save);
        this.audio.playChestOpen();
        this.spawnBurst(c.x, c.y + 0.9, c.z, 0xffd773, 18, 5.5);
        this.addFloatingNumber(`+${c.souls} Almas`, c.x, c.y + 1.8, c.z, '#f7cb6a', 1.15);
        this.showToast(`Cofre abierto: +${c.souls} Almas · +${c.shards} Fragmentos`);
        return;
      }
    }

    // Check Boss/Next-Zone Portal
    if (this.portalOpen && this.portalRef) {
      const dist = Math.hypot(this.px - this.zone.portalPos.x, this.pz - this.zone.portalPos.z);
      if (dist < 3.6) {
        this.advanceNextZone();
      }
    }
  }

  private castSacredSeal(): void {
    if (this.cdSeal > 0 || this.mana < 26) return;
    this.mana -= 26;
    const rank = this.stats.sealRank;
    this.cdSeal = Math.max(6.5, 11.5 - (rank - 1) * 2);
    const heal = Math.round(this.stats.maxHp * (0.28 + (rank - 1) * 0.14));
    this.hp = Math.min(this.stats.maxHp, this.hp + heal);

    if (this.petrifyTimer > 0) {
      this.breakPetrification();
    } else {
      this.petrifyProgress = 0;
    }

    this.healAuraTimer = 0.75;
    this.healAuraMesh.visible = true;
    this.healAuraMesh.position.set(this.px, this.py + 0.5, this.pz);
    this.audio.playSkill('seal');
    this.spawnBurst(this.px, this.py + 1.1, this.pz, 0xffe08a, 22, 5.2);
    this.addFloatingNumber(`+${heal}`, this.px, this.py + 2.4, this.pz, '#6bf0a8', 1.3);
  }

  private tryDodge(): void {
    if (this.dodgeTimer > 0 || this.dodgeCooldown > 0 || this.petrifyTimer > 0) return;
    if (this.stamina < this.stats.dodgeStaminaCost) return;

    this.stamina -= this.stats.dodgeStaminaCost;
    // Cancel active attack for snappy responsiveness!
    this.attackTimer = 0;
    this.attackKind = 'none';
    this.attackBuffer = 'none';

    const { ix, iz } = this.getMoveInputDir();
    if (Math.hypot(ix, iz) > 0.1) {
      this.dodgeDirX = ix;
      this.dodgeDirZ = iz;
    } else {
      this.dodgeDirX = Math.sin(this.pYaw);
      this.dodgeDirZ = Math.cos(this.pYaw);
    }
    this.pYaw = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
    this.dodgeTimer = 0.28;
    this.dodgeCooldown = 0.42;
    this.playerInvuln = Math.max(this.playerInvuln, this.stats.dodgeIframes);
    this.audio.playDodge();
    this.spawnBurst(this.px, this.py + 0.35, this.pz, 0xc9c1b2, 10, 3.6);
  }

  private tryAttack(req: 'light' | 'heavy' | 'ember' | 'whirl'): void {
    if (this.petrifyTimer > 0) return;
    if (this.dodgeTimer > 0.08) return;

    if (this.attackTimer > 0.06) {
      this.attackBuffer = req;
      return;
    }

    if (req === 'ember') {
      const fStats = computeFlameStats(this.save.flameLevel, this.stats.emberRank);
      if (this.cdEmber > 0 || this.mana < fStats.manaCost) return;
      this.mana -= fStats.manaCost;
      this.cdEmber = fStats.cooldown;
      this.startAttack('ember', 0.68, 0xff762e);
      this.audio.playSkill('ember');
      return;
    }
    if (req === 'whirl') {
      if (this.cdWhirl > 0 || this.mana < 28) return;
      this.mana -= 28;
      this.cdWhirl = Math.max(4.8, 7.8 - (this.stats.whirlRank - 1) * 1.4);
      this.startAttack('whirl', 0.56, 0x8ad8ff);
      this.audio.playSkill('whirl');
      return;
    }
    if (req === 'heavy') {
      if (this.cdHeavy > 0 || this.stamina < 24) return;
      this.stamina -= 24;
      this.cdHeavy = 1.65;
      this.startAttack('heavy', 0.52, 0xffc45c);
      this.audio.playSwordSwing(3);
      return;
    }

    // Light 3-hit combo
    if (this.comboResetTimer > 0) {
      this.comboStep = (this.comboStep % 3) + 1;
    } else {
      this.comboStep = 1;
    }
    const kind = this.comboStep === 1 ? 'light1' : this.comboStep === 2 ? 'light2' : 'light3';
    const dur = this.comboStep === 3 ? 0.44 : 0.31;
    const col = this.comboStep === 3 ? 0xffcb66 : 0xffebd0;
    this.startAttack(kind, dur, col);
    this.audio.playSwordSwing(this.comboStep);
  }

  private startAttack(
    kind: 'light1' | 'light2' | 'light3' | 'heavy' | 'ember' | 'whirl',
    duration: number,
    arcColor: number,
  ): void {
    this.attackKind = kind;
    this.attackDuration = duration;
    this.attackTimer = duration;
    this.attackHitDone = false;
    this.fireballCastSpawned = false;
    this.comboResetTimer = 0.85;
    this.outOfCombatTimer = 0;

    // Soft lock-on toward nearest enemy (longer range for Flame Power fireballs!)
    let nearest: ActiveEnemy | null = null;
    let bestDist = kind === 'ember' ? 24.0 : 7.5;
    for (const e of this.enemies) {
      const dist = Math.hypot(e.x - this.px, e.z - this.pz);
      if (dist < bestDist && Math.abs(e.y - this.py) < 4.5) {
        bestDist = dist;
        nearest = e;
      }
    }
    if (nearest) {
      this.pYaw = Math.atan2(nearest.x - this.px, nearest.z - this.pz);
    }

    if (kind === 'ember') {
      // Plant stance firmly to charge and hurl fireballs from the left palm
      this.pvx *= 0.2;
      this.pvz *= 0.2;
      this.hero.leftHandFireball.visible = true;
      this.spawnBurst(this.px, this.py + 1.25, this.pz, 0xff9a2e, 10, 3.2);
      return;
    }

    // Forward combat lunge
    const lunge = kind === 'light3' || kind === 'heavy' ? 7.8 : kind === 'whirl' ? 2.5 : 5.2;
    this.pvx = Math.sin(this.pYaw) * lunge;
    this.pvz = Math.cos(this.pYaw) * lunge;

    // Trigger sword slash arc VFX
    this.slashArcColor = arcColor;
    this.slashArcTimer = 0.24;
    this.slashArcMesh.visible = true;
    const mat = this.slashArcMesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(arcColor);
    const scale = kind === 'whirl' ? 1.55 : kind === 'heavy' ? 1.35 : kind === 'light3' ? 1.25 : 1.0;
    this.slashArcMesh.scale.set(scale, scale, 1);
  }

  private launchFireballs(): void {
    const fStats = computeFlameStats(this.save.flameLevel, this.stats.emberRank);
    this.hero.leftHandFireball.getWorldPosition(_vecB);
    const ox = _vecB.x;
    const oy = Math.max(this.py + 1.05, _vecB.y);
    const oz = _vecB.z;

    const count = fStats.count;
    const baseYaw = this.pYaw;
    const spreadStep = count === 1 ? 0 : Math.min(0.24, 0.72 / (count - 1));
    const speed = 21.5;

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep;
      const yaw = baseYaw + offset;
      const scale = 0.92 + Math.min(0.55, (this.save.flameLevel - 1) * 0.06);
      const mesh = createFireballProjectileMesh(scale);
      mesh.position.set(ox, oy, oz);
      this.vfxGroup.add(mesh);

      const crit = Math.random() < this.stats.critChance;
      const dmg = Math.round(this.stats.attack * fStats.damageMult * (crit ? 1.45 : 1));
      this.fireballs.push({
        mesh,
        x: ox,
        y: oy,
        z: oz,
        vx: Math.sin(yaw) * speed,
        vy: 0.4,
        vz: Math.cos(yaw) * speed,
        life: 0,
        maxLife: 1.85,
        damage: dmg,
        blastRadius: fStats.blastRadius,
        burnDps: fStats.burnDps,
        trailTimer: 0,
      });
    }

    this.shakeAmp = Math.max(this.shakeAmp, 0.24);
    this.spawnBurst(ox, oy, oz, 0xffaa33, 14, 5.2);
    this.audio.playHit(true, false);
  }

  private detonateFireball(fb: ActiveFireball): void {
    this.vfxGroup.remove(fb.mesh);
    fb.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });

    this.spawnShockwave(fb.x, Math.max(0.18, fb.y - 0.55), fb.z, fb.blastRadius, 0xff6a18, false, 0);
    this.spawnBurst(fb.x, fb.y, fb.z, 0xff9d2e, 18, 6.8);
    this.shakeAmp = Math.max(this.shakeAmp, 0.34);
    this.audio.playHit(true, true);

    let hitAny = false;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - fb.x;
      const dz = e.z - fb.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= fb.blastRadius + e.rig.radius && Math.abs(e.y + e.rig.height * 0.5 - fb.y) < 3.6) {
        const falloff = dist < fb.blastRadius * 0.5 ? 1.0 : 0.82;
        const dmg = Math.round(fb.damage * falloff);
        this.damageEnemy(e, dmg, dmg >= fb.damage, true, dx, dz, 7.5);
        if (fb.burnDps > 0 && e.hp > 0) {
          e.burnTimer = Math.max(e.burnTimer, 3.6);
          e.burnDps = Math.max(e.burnDps, fb.burnDps);
        }
        hitAny = true;
      }
    }
    if (hitAny) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
      this.mana = Math.min(this.stats.maxMana, this.mana + 4);
    }
  }

  private resolvePlayerHitbox(): void {
    const kind = this.attackKind;
    let range = 3.6;
    let coneDot = -0.25; // generous arc
    let mult = 1.0;
    let knock = 4.5;
    let isHeavy = false;

    if (kind === 'light2') {
      mult = 1.15;
    } else if (kind === 'light3') {
      range = 4.2;
      coneDot = -0.5;
      mult = this.stats.comboFinisherMult;
      knock = 8.5;
      isHeavy = true;
    } else if (kind === 'heavy') {
      range = 4.5;
      coneDot = -0.4;
      mult = 2.05;
      knock = 11;
      isHeavy = true;
    } else if (kind === 'ember') {
      range = 5.4;
      coneDot = -0.2;
      mult = 2.35 + (this.stats.emberRank - 1) * 0.65;
      knock = 9.5;
      isHeavy = true;
      this.spawnShockwave(this.px, this.py + 0.15, this.pz, 4.6, 0xff6a24, false, 0);
    } else if (kind === 'whirl') {
      range = 5.2 + (this.stats.whirlRank - 1) * 0.8;
      coneDot = -1.1; // full 360!
      mult = 1.55 + (this.stats.whirlRank - 1) * 0.45;
      knock = 8.0;
      isHeavy = true;
      this.spawnShockwave(this.px, this.py + 0.15, this.pz, range, 0x7fd4ff, false, 0);
    }

    const fx = Math.sin(this.pYaw);
    const fz = Math.cos(this.pYaw);
    let hitAny = false;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - this.px;
      const dz = e.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > range + e.rig.radius || Math.abs(e.y - this.py) > 2.8) continue;

      if (coneDot > -1.0 && dist > 0.3) {
        const dot = (dx * fx + dz * fz) / dist;
        if (dot < coneDot) continue;
      }

      const crit = Math.random() < this.stats.critChance;
      const dmg = Math.round(this.stats.attack * mult * (crit ? 1.65 : 1) * (0.94 + Math.random() * 0.12));
      this.damageEnemy(e, dmg, crit, isHeavy, dx, dz, knock);
      hitAny = true;
    }

    if (hitAny) {
      this.hitstopTimer = isHeavy ? 0.055 : 0.032;
      this.shakeAmp = Math.max(this.shakeAmp, isHeavy ? 0.38 : 0.16);
      this.mana = Math.min(this.stats.maxMana, this.mana + (isHeavy ? 8 : 5));
    }
  }

  private damageEnemy(
    e: ActiveEnemy,
    dmg: number,
    crit: boolean,
    heavy: boolean,
    dx: number,
    dz: number,
    knock: number,
  ): void {
    e.hp -= dmg;
    e.hitFlash = 0.16;
    this.comboCount += 1;
    this.comboHudTimer = 3.2;
    if (this.comboCount > this.save.bestCombo) {
      this.save.bestCombo = this.comboCount;
    }

    const len = Math.max(0.1, Math.hypot(dx, dz));
    const kbScale = e.isBoss ? 0.22 : 1.0;
    e.vx += (dx / len) * knock * kbScale;
    e.vz += (dz / len) * knock * kbScale;

    if (!e.isBoss && heavy && e.state !== 'gaze') {
      e.state = 'stagger';
      e.stateTimer = 0.36;
      if (e.rig.gazeCone) e.rig.gazeCone.visible = false;
    }

    // Interrupt non-boss Medusa gaze on heavy hit!
    if (e.kind === 'medusa' && e.state === 'gaze' && heavy) {
      e.state = 'stagger';
      e.stateTimer = 0.6;
      if (e.rig.gazeCone) e.rig.gazeCone.visible = false;
    }

    this.audio.playHit(heavy, crit);
    this.spawnBurst(
      e.x,
      e.y + e.rig.height * 0.55,
      e.z,
      crit ? 0xffd25a : this.zone.accentColor,
      crit ? 14 : 8,
      5.5,
    );
    this.addFloatingNumber(
      crit ? `${dmg}!` : `${dmg}`,
      e.x + (Math.random() - 0.5) * 0.5,
      e.y + e.rig.height + 0.35,
      e.z,
      crit ? '#ffd45e' : '#f4efe2',
      crit ? 1.38 : 1.05,
    );

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private killEnemy(e: ActiveEnemy): void {
    const idx = this.enemies.indexOf(e);
    if (idx >= 0) this.enemies.splice(idx, 1);

    this.entityGroup.remove(e.rig.root);
    this.spawnBurst(e.x, e.y + e.rig.height * 0.5, e.z, e.isBoss ? 0xffc85c : 0xd9cbb0, e.isBoss ? 36 : 16, 7.2);

    this.save.totalKills += 1;
    this.save.souls += e.soulReward;
    if (Math.random() < e.shardChance) {
      const gainedShards = e.isBoss ? 3 : 1;
      this.save.shards += gainedShards;
      this.addFloatingNumber(`+${gainedShards} Frag.`, e.x, e.y + 1.9, e.z, '#7fd9ff', 1.0);
    }
    const magicXpGain =
      e.kind === 'boss_euryale'
        ? 300
        : e.kind === 'boss_ortros'
          ? 220
          : e.kind === 'boss_ossario'
            ? 160
            : e.kind === 'medusa'
              ? 45
              : e.kind === 'cerberus'
                ? 40
                : 25;
    this.save.magicXp += magicXpGain;
    this.addFloatingNumber(`+${magicXpGain} EXP Llama`, e.x, e.y + 1.45, e.z, '#ffaa44', 0.96);
    if (!this.flameHintShown && canUpgradeFlame(this.save)) {
      this.flameHintShown = true;
      this.showToast('¡Puedes mejorar Poder de las Llamas en Habilidades (T)!');
    }
    this.grantXp(e.xpReward);
    writeSave(this.save);

    if (e.isBoss) {
      this.onBossDefeated();
    } else if (this.enemies.length === 0 && !this.bossSpawned) {
      if (this.waveIndex + 1 < this.zone.waves.length) {
        this.waveIndex += 1;
        this.showBanner(`Oleada ${this.waveIndex + 1}`, 'Nuevos enemigos emergen de las sombras', 2.2);
        this.spawnWave(this.waveIndex);
      } else {
        this.spawnZoneBoss();
      }
    }
    this.updateMusicMood();
  }

  private spawnZoneBoss(): void {
    this.bossSpawned = true;
    const b = this.spawnEnemy(this.zone.bossKind, this.zone.bossSpawn.x, 0, this.zone.bossSpawn.z);
    this.audio.playBossRoar();
    this.shakeAmp = 0.72;
    this.showBanner(this.zone.bossName, this.zone.bossTitle, 3.2);
    this.spawnShockwave(b.x, 0.2, b.z, 10.5, this.zone.accentColor, false, 0);
    this.updateMusicMood();
  }

  private onBossDefeated(): void {
    this.audio.playLevelUp();
    this.audio.setMood('victory');
    this.shakeAmp = 0.85;
    if (!this.save.defeatedBosses.includes(this.zoneIndex)) {
      this.save.defeatedBosses.push(this.zoneIndex);
    }
    if (this.zoneIndex + 1 > this.save.highestZoneUnlocked && this.zoneIndex + 1 < ZONES.length) {
      this.save.highestZoneUnlocked = this.zoneIndex + 1;
    }
    writeSave(this.save);

    this.portalOpen = true;
    if (this.portalRef) {
      this.portalRef.ring.visible = true;
      this.portalRef.core.visible = true;
      this.portalRef.light.intensity = 28;
    }

    if (this.zoneIndex === ZONES.length - 1) {
      this.showBanner('¡Corona Reclamada!', 'Has derrotado a los tres señores de la ceniza', 3.4);
      window.setTimeout(() => {
        if (!this.disposed) {
          this.mode = 'victory';
          this.emitSnapshot();
        }
      }, 1700);
    } else {
      this.showBanner('Jefe Derrotado', 'El portal se ha abierto · Pulsa F en el arco', 3.5);
      window.setTimeout(() => {
        if (!this.disposed && this.mode === 'playing' && this.portalOpen) {
          this.mode = 'zone_clear';
          this.emitSnapshot();
        }
      }, 1900);
    }
  }

  private grantXp(amount: number): void {
    this.save.xp += amount;
    let needed = xpForLevel(this.save.level);
    while (this.save.xp >= needed) {
      this.save.xp -= needed;
      this.save.level += 1;
      this.save.skillPoints += 1;
      this.stats = computeDerivedStats(this.save);
      this.hp = this.stats.maxHp;
      this.stamina = this.stats.maxStamina;
      this.mana = this.stats.maxMana;
      needed = xpForLevel(this.save.level);
      this.audio.playLevelUp();
      this.spawnBurst(this.px, this.py + 1.4, this.pz, 0xffdc70, 26, 6.5);
      this.showToast(`¡Nivel ${this.save.level}! +1 Punto de Habilidad (T)`);
    }
  }

  private damagePlayer(rawDmg: number, fromX: number, fromZ: number): void {
    if (this.playerInvuln > 0 || this.mode !== 'playing') return;
    //Petrified players take slightly more damage!
    const petrifyMult = this.petrifyTimer > 0 ? 1.35 : 1.0;
    const dmg = Math.max(4, Math.round(rawDmg * petrifyMult - this.stats.defense * 0.45));
    this.hp = Math.max(0, this.hp - dmg);
    this.playerInvuln = 0.55;
    this.playerHurtFlash = 0.25;
    this.outOfCombatTimer = 0;
    this.shakeAmp = Math.max(this.shakeAmp, 0.42);
    this.audio.playPlayerHurt();

    const dx = this.px - fromX;
    const dz = this.pz - fromZ;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    if (this.petrifyTimer <= 0) {
      this.pvx = (dx / len) * 6.5;
      this.pvz = (dz / len) * 6.5;
    }

    this.addFloatingNumber(`-${dmg}`, this.px, this.py + 2.15, this.pz, '#ff6859', 1.12);
    this.spawnBurst(this.px, this.py + 1.15, this.pz, 0xe84a3c, 12, 4.8);

    if (this.hp <= 0) {
      this.mode = 'gameover';
      this.keys.clear();
      this.emitSnapshot();
    }
  }

  private applyPetrify(durationBase: number): void {
    if (this.petrifyTimer > 0 || this.playerInvuln > 0) return;
    this.petrifyDuration = Math.max(1.4, durationBase * (1 - this.stats.petrifyResist));
    this.petrifyTimer = this.petrifyDuration;
    this.petrifyProgress = 1;
    this.petrifyStruggle = 0;
    this.hero.stoneShell.visible = true;
    this.attackTimer = 0;
    this.attackKind = 'none';
    this.pvx = 0;
    this.pvz = 0;
    this.audio.playPetrify();
    this.shakeAmp = Math.max(this.shakeAmp, 0.45);
    this.spawnBurst(this.px, this.py + 1.2, this.pz, 0x56f0b8, 16, 4.5);
    this.addFloatingNumber('¡PETRIFICADO!', this.px, this.py + 2.5, this.pz, '#7bf2c6', 1.3);
  }

  private getMoveInputDir(): { ix: number; iz: number } {
    let forward = this.virtualMoveY;
    let right = this.virtualMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    const mag = Math.hypot(forward, right);
    if (mag < 0.08) return { ix: 0, iz: 0 };
    if (mag > 1) {
      forward /= mag;
      right /= mag;
    }
    const sy = Math.sin(this.camYaw);
    const cy = Math.cos(this.camYaw);
    const ix = -sy * forward + cy * right;
    const iz = -cy * forward - sy * right;
    return { ix, iz };
  }

  // ---- VFX Helpers ----
  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const m = this.particlePool.pop();
      if (!m) return;
      m.visible = true;
      m.position.set(x, y, z);
      const s = 0.7 + Math.random() * 1.1;
      m.scale.setScalar(s);
      (m.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.95;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.8);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * sp,
        vy: 1.5 + Math.random() * speed * 0.75,
        vz: Math.sin(a) * sp,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.36,
        gravity: 12.5,
        scale0: s,
      });
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    maxRadius: number,
    colorHex: number,
    isEnemy: boolean,
    damage: number,
  ): void {
    const geo = new THREE.RingGeometry(0.65, 1.0, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.vfxGroup.add(mesh);
    this.shockwaves.push({
      mesh,
      life: 0,
      maxLife: isEnemy ? 0.65 : 0.42,
      maxRadius,
      isEnemy,
      damage,
      hitPlayer: false,
      x,
      y,
      z,
    });
  }

  private addFloatingNumber(text: string, wx: number, wy: number, wz: number, color: string, scale: number): void {
    this.damageNumbers.push({
      id: this.nextId++,
      text,
      wx,
      wy,
      wz,
      vy: 2.3,
      life: 0,
      maxLife: 0.95,
      color,
      scale,
    });
  }

  private showBanner(text: string, sub: string, dur: number): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerTimer = dur;
    this.bannerDuration = dur;
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 2.8;
  }

  // ---- Main Simulation Loop ----
  private loop(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    this.update(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop());
    } else {
      this.frameId = requestAnimationFrame(() => this.loop());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsed += dt;

    // Flicker braziers & animate portal/chests/ambient motes even on title screen
    this.updateEnvironmentAnim(dt);

    if (this.mode === 'title') {
      this.titleOrbit += dt * 0.42;
      // Eye-level full-body front showcase camera clearly displaying the character from head to boots with rune sword & palm fireball!
      const sway = Math.sin(this.titleOrbit) * 0.42;
      const dist = 4.35;
      const hx = this.px;
      const hy = this.py;
      const hz = this.pz;
      const frontAngle = this.pYaw + sway;
      this.camera.position.set(
        hx + Math.sin(frontAngle) * dist,
        hy + 1.28,
        hz + Math.cos(frontAngle) * dist,
      );
      this.camera.lookAt(hx, hy + 1.06, hz);

      // Gentle heroic idle pose with glowing palm fireball
      this.hero.body.position.y = Math.sin(this.elapsed * 2.1) * 0.025;
      this.hero.rightArm.rotation.set(0.18, -0.35, -0.45);
      this.hero.leftArm.rotation.set(-1.35, 0.25, 0.28);
      this.hero.leftHandFireball.visible = true;
      const pulse = 0.86 + Math.sin(this.elapsed * 6.5) * 0.08;
      this.hero.leftHandFireball.scale.setScalar(pulse);
      this.hero.leftHandFireball.rotation.y += dt * 3.8;
      this.hero.leftHandFireball.rotation.z += dt * 2.4;
      this.hero.flameLight.intensity = 10 + Math.sin(this.elapsed * 11) * 2.5;
      this.hero.ponytail.rotation.x = 0.32 + Math.sin(this.elapsed * 2.8) * 0.07;
      this.hero.ponytail.rotation.z = -0.45 + Math.cos(this.elapsed * 2.1) * 0.05;
      this.animateEnemiesIdle(dt);
      return;
    }

    if (this.mode !== 'playing') {
      this.updateCamera(dt);
      return;
    }

    // Brief hitstop freeze for weighty impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.4);
      this.updateCamera(dt);
      return;
    }

    // Timers
    this.cdEmber = Math.max(0, this.cdEmber - dt);
    this.cdWhirl = Math.max(0, this.cdWhirl - dt);
    this.cdSeal = Math.max(0, this.cdSeal - dt);
    this.cdHeavy = Math.max(0, this.cdHeavy - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.playerInvuln = Math.max(0, this.playerInvuln - dt);
    this.playerHurtFlash = Math.max(0, this.playerHurtFlash - dt);
    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    this.outOfCombatTimer += dt;
    if (this.comboHudTimer > 0) {
      this.comboHudTimer -= dt;
      if (this.comboHudTimer <= 0) this.comboCount = 0;
    }
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = '';
    }

    // Keyboard camera rotation (Q / Z or E)
    if (this.keys.has('KeyQ')) this.camYaw += dt * 2.1;
    if (this.keys.has('KeyE')) this.camYaw -= dt * 2.1;

    // Resource regen
    this.stamina = Math.min(this.stats.maxStamina, this.stamina + (this.dodgeTimer > 0 ? 0 : 28) * dt);
    this.mana = Math.min(this.stats.maxMana, this.mana + 5.5 * dt);
    if (this.outOfCombatTimer > 3.5) {
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.hpRegen * dt);
    }

    // Petrification decay / countdown
    if (this.petrifyTimer > 0) {
      this.petrifyTimer -= dt;
      this.hero.stoneShell.visible = true;
      if (this.petrifyTimer <= 0) {
        this.breakPetrification();
      }
    } else {
      this.petrifyProgress = Math.max(0, this.petrifyProgress - dt * 0.45);
      this.hero.stoneShell.visible = false;
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateVfx(dt);
    this.updateCamera(dt);

    // Throttled HUD snapshot push (~20Hz)
    this.snapAccum += dt;
    if (this.snapAccum >= 0.05) {
      this.snapAccum = 0;
      this.emitSnapshot();
    }
  }

  private updateEnvironmentAnim(dt: number): void {
    for (const b of this.braziers) {
      const f = 1 + Math.sin(this.elapsed * 9.5 + b.phase) * 0.16;
      b.flame.scale.set(0.9 + Math.cos(this.elapsed * 12 + b.phase) * 0.12, f, 0.9);
      b.light.intensity = 13 + Math.sin(this.elapsed * 8.2 + b.phase) * 2.8;
    }
    for (const c of this.chests) {
      if (!c.opened) {
        c.glow.rotation.y += dt * 1.8;
        c.glow.position.y = 1.05 + Math.sin(this.elapsed * 3.1) * 0.12;
      }
    }
    if (this.portalRef && this.portalOpen) {
      this.portalRef.ring.rotation.z += dt * 0.85;
      (this.portalRef.core.material as THREE.MeshBasicMaterial).opacity =
        0.34 + Math.sin(this.elapsed * 3.5) * 0.12;
    }
    if (this.ambientPoints) {
      const attr = this.ambientPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + dt * (this.zone.accentKind === 'magma' ? 1.6 : 0.65);
        if (y > 14.5) y = 0.5;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  private animateEnemiesIdle(dt: number): void {
    for (const e of this.enemies) {
      e.animTime += dt;
      if (e.rig.snakes) {
        e.rig.snakes.forEach((s, idx) => {
          s.rotation.z = Math.sin(e.animTime * 4 + idx * 1.1) * 0.25;
        });
      }
      if (e.rig.extraHeads) {
        e.rig.extraHeads.forEach((h, idx) => {
          h.rotation.x = Math.sin(e.animTime * 2.8 + idx * 1.5) * 0.14;
        });
      }
    }
  }

  private updatePlayer(dt: number): void {
    const { ix, iz } = this.getMoveInputDir();
    const moving = Math.hypot(ix, iz) > 0.08;

    if (this.petrifyTimer <= 0) {
      if (this.dodgeTimer > 0) {
        this.dodgeTimer -= dt;
        const dSpeed = 14.8;
        this.pvx = this.dodgeDirX * dSpeed;
        this.pvz = this.dodgeDirZ * dSpeed;
      } else if (this.attackTimer > 0) {
        this.attackTimer -= dt;
        // Decelerate lunge smoothly
        this.pvx = THREE.MathUtils.damp(this.pvx, ix * 2.2, 8, dt);
        this.pvz = THREE.MathUtils.damp(this.pvz, iz * 2.2, 8, dt);

        const prog = 1 - this.attackTimer / Math.max(0.01, this.attackDuration);
        if (this.attackKind === 'ember') {
          // Launch blazing fireballs right as the left palm thrusts forward!
          if (!this.fireballCastSpawned && prog >= 0.42) {
            this.fireballCastSpawned = true;
            this.launchFireballs();
          }
        } else if (!this.attackHitDone && prog >= 0.34) {
          this.attackHitDone = true;
          this.resolvePlayerHitbox();
        }
        // Whirlwind hits a second time near end of spin!
        if (this.attackKind === 'whirl' && prog >= 0.72 && this.attackTimer > 0.04) {
          if (Math.random() < dt * 8) {
            this.resolvePlayerHitbox();
          }
        }

        if (this.attackTimer <= 0) {
          this.attackKind = 'none';
          if (this.attackBuffer !== 'none') {
            const next = this.attackBuffer;
            this.attackBuffer = 'none';
            this.tryAttack(next);
          }
        }
      } else {
        const moveSpeed = 7.9;
        this.pvx = THREE.MathUtils.damp(this.pvx, ix * moveSpeed, 14, dt);
        this.pvz = THREE.MathUtils.damp(this.pvz, iz * moveSpeed, 14, dt);
        if (moving) {
          const targetYaw = Math.atan2(ix, iz);
          let diff = targetYaw - this.pYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.pYaw += diff * Math.min(1, dt * 13);
        }
      }

      // Coyote time & Jump Buffering
      if (this.grounded) {
        this.coyoteTimer = 0.14;
        this.jumpsUsed = 0;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (this.jumpBuffer > 0) {
        this.jumpBuffer -= dt;
        const maxJumps = this.stats.hasDoubleJump ? 2 : 1;
        if (this.coyoteTimer > 0) {
          this.pvy = 11.4;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBuffer = 0;
          this.jumpsUsed = 1;
          this.audio.playJump(false);
          this.spawnBurst(this.px, this.py + 0.1, this.pz, 0xbfb6a4, 6, 2.5);
        } else if (this.jumpsUsed < maxJumps) {
          this.pvy = 10.6;
          this.jumpBuffer = 0;
          this.jumpsUsed += 1;
          this.audio.playJump(true);
          this.spawnBurst(this.px, this.py + 0.1, this.pz, 0x99d6ff, 10, 3.2);
        }
      }
    }

    // Horizontal motion & arena bounds
    const prevX = this.px;
    const prevZ = this.pz;
    this.px += this.pvx * dt;
    this.pz += this.pvz * dt;
    this.px = THREE.MathUtils.clamp(this.px, -this.zone.halfW + 0.7, this.zone.halfW - 0.7);
    this.pz = THREE.MathUtils.clamp(this.pz, -this.zone.halfD + 0.7, this.zone.halfD - 0.7);

    // Side collision against solid pillars & high platforms
    for (const p of this.zone.platforms) {
      if (this.py >= p.y - 0.25) continue;
      const hw = p.w / 2 + 0.55;
      const hd = p.d / 2 + 0.55;
      const dx = this.px - p.x;
      const dz = this.pz - p.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        if (Math.abs(prevX - p.x) >= hw) {
          this.px = p.x + Math.sign(prevX - p.x) * hw;
        } else if (Math.abs(prevZ - p.z) >= hd) {
          this.pz = p.z + Math.sign(prevZ - p.z) * hd;
        } else {
          this.px = prevX;
          this.pz = prevZ;
        }
      }
    }

    // Vertical gravity & platform landing
    const prevY = this.py;
    this.pvy -= 28.5 * dt;
    this.py += this.pvy * dt;

    const surfaceY = this.getSurfaceHeightAt(this.px, this.pz, prevY + 0.25);
    if (this.py <= surfaceY) {
      this.py = surfaceY;
      this.pvy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    // Update Hero 3D rig transform & articulation
    this.hero.root.position.set(this.px, this.py, this.pz);
    this.hero.root.rotation.y = this.pYaw;

    const speed = Math.hypot(this.pvx, this.pvz);
    if (this.petrifyTimer > 0) {
      // Frozen stone pose
      this.hero.body.rotation.x = 0;
      this.hero.body.rotation.y = 0;
      this.hero.leftHandFireball.visible = false;
      this.hero.flameLight.intensity = 0;
    } else if (this.dodgeTimer > 0) {
      const p = 1 - this.dodgeTimer / 0.28;
      this.hero.body.rotation.x = p * Math.PI * 2;
      this.hero.body.position.y = Math.sin(p * Math.PI) * 0.35;
      this.hero.leftHandFireball.visible = false;
      this.hero.flameLight.intensity = 0;
    } else {
      this.hero.body.rotation.x = moving ? 0.14 : 0;
      if (this.attackTimer > 0) {
        const prog = 1 - this.attackTimer / Math.max(0.01, this.attackDuration);
        if (this.attackKind === 'ember') {
          // Two-phase Flame Cast animation matching the reference pose:
          // Phase 1 (0..0.42): Charge blazing vortex in raised left palm, draw sword back-right!
          // Phase 2 (0.42..1): Thrust left palm forward to launch fireballs!
          if (prog < 0.42) {
            const c = prog / 0.42;
            this.hero.body.rotation.y = THREE.MathUtils.lerp(0, -0.35, c);
            this.hero.rightArm.rotation.set(0.28 * c, -0.45 * c, -0.58 * c);
            this.hero.leftArm.rotation.set(-1.35 * c, 0.22 * c, 0.28 * c);
            this.hero.leftHandFireball.visible = true;
            this.hero.leftHandFireball.scale.setScalar(0.35 + c * 0.92);
            this.hero.flameLight.intensity = 5 + c * 15;
          } else {
            const r = (prog - 0.42) / 0.58;
            const thrust = Math.sin(Math.min(1, r * 2.1) * Math.PI * 0.5);
            this.hero.body.rotation.y = THREE.MathUtils.lerp(-0.35, 0.32, thrust);
            this.hero.body.rotation.x = 0.16 * (1 - r);
            this.hero.rightArm.rotation.set(0.32, -0.5, -0.62);
            this.hero.leftArm.rotation.set(-1.62 + r * 0.35, -0.15, 0.1);
            this.hero.leftHandFireball.visible = r < 0.45;
            this.hero.leftHandFireball.scale.setScalar(Math.max(0.05, 1.35 * (1 - r * 2.1)));
            this.hero.flameLight.intensity = Math.max(0, 18 * (1 - r * 1.9));
          }
          this.hero.leftHandFireball.rotation.y += dt * 11;
          this.hero.leftHandFireball.rotation.z += dt * 7;
        } else if (this.attackKind === 'whirl') {
          this.hero.body.rotation.y = prog * Math.PI * 4;
          this.hero.rightArm.rotation.set(-1.25, 0, 1.15);
          this.hero.leftArm.rotation.set(-0.85, -0.35, 0.4);
          this.hero.leftHandFireball.visible = false;
          this.hero.flameLight.intensity = 0;
        } else {
          const swing = Math.sin(prog * Math.PI);
          this.hero.body.rotation.y = (this.attackKind === 'light2' ? -1 : 1) * (prog - 0.5) * 1.4;
          this.hero.rightArm.rotation.set(
            -1.45 + swing * 1.8,
            0.25 * (1 - swing),
            (this.attackKind === 'light2' ? -0.82 : 0.82) * swing,
          );
          this.hero.leftArm.rotation.set(-0.6 * swing, -0.3, 0.2);
          this.hero.leftHandFireball.visible = false;
          this.hero.flameLight.intensity = 0;
        }
      } else {
        this.hero.leftHandFireball.visible = false;
        this.hero.flameLight.intensity = 0;
        this.hero.body.rotation.y = THREE.MathUtils.damp(this.hero.body.rotation.y, 0, 14, dt);

        if (speed > 0.6 && this.grounded) {
          const t = this.elapsed * 12.5;
          this.hero.leftLeg.rotation.x = Math.sin(t) * 0.72;
          this.hero.rightLeg.rotation.x = -Math.sin(t) * 0.72;
          this.hero.rightArm.rotation.x = THREE.MathUtils.damp(this.hero.rightArm.rotation.x, -0.18 + Math.sin(t) * 0.14, 12, dt);
          this.hero.rightArm.rotation.y = THREE.MathUtils.damp(this.hero.rightArm.rotation.y, 0.34, 12, dt);
          this.hero.rightArm.rotation.z = THREE.MathUtils.damp(this.hero.rightArm.rotation.z, -0.12, 12, dt);
          this.hero.leftArm.rotation.x = -Math.sin(t) * 0.52;
          this.hero.leftArm.rotation.y = THREE.MathUtils.damp(this.hero.leftArm.rotation.y, 0, 12, dt);
          this.hero.leftArm.rotation.z = THREE.MathUtils.damp(this.hero.leftArm.rotation.z, 0.12, 12, dt);
          this.hero.body.position.y = Math.abs(Math.sin(t)) * 0.08;
        } else {
          this.hero.leftLeg.rotation.x = THREE.MathUtils.damp(this.hero.leftLeg.rotation.x, 0, 12, dt);
          this.hero.rightLeg.rotation.x = THREE.MathUtils.damp(this.hero.rightLeg.rotation.x, 0, 12, dt);
          this.hero.rightArm.rotation.x = THREE.MathUtils.damp(this.hero.rightArm.rotation.x, -0.34, 12, dt);
          this.hero.rightArm.rotation.y = THREE.MathUtils.damp(this.hero.rightArm.rotation.y, 0.42, 12, dt);
          this.hero.rightArm.rotation.z = THREE.MathUtils.damp(this.hero.rightArm.rotation.z, -0.14, 12, dt);
          this.hero.leftArm.rotation.x = THREE.MathUtils.damp(this.hero.leftArm.rotation.x, -0.48, 12, dt);
          this.hero.leftArm.rotation.y = THREE.MathUtils.damp(this.hero.leftArm.rotation.y, -0.4, 12, dt);
          this.hero.leftArm.rotation.z = THREE.MathUtils.damp(this.hero.leftArm.rotation.z, 0.22, 12, dt);
          this.hero.body.position.y = Math.sin(this.elapsed * 2.5) * 0.028;
        }
      }
      this.hero.ponytail.rotation.x = 0.3 + Math.min(0.6, speed * 0.055) + Math.sin(this.elapsed * 4.8) * 0.08;
      this.hero.ponytail.rotation.z = -0.45 + Math.cos(this.elapsed * 3.6) * 0.06;
    }

    // Hero hurt emissive flash
    if (this.playerHurtFlash > 0) {
      this.hero.armorMat.emissive.setHex(0x881818);
      this.hero.armorMat.emissiveIntensity = 1.2;
    } else {
      this.hero.armorMat.emissive.setHex(0x000000);
      this.hero.armorMat.emissiveIntensity = 0;
    }

    // Slash arc follow
    if (this.slashArcTimer > 0) {
      this.slashArcTimer -= dt;
      this.slashArcMesh.position.set(this.px, this.py + 1.15, this.pz);
      this.slashArcMesh.rotation.z = -this.pYaw + Math.PI / 2;
      const mat = this.slashArcMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (this.slashArcTimer / 0.24) * 0.92);
      if (this.slashArcTimer <= 0) this.slashArcMesh.visible = false;
    }

    // Sacred seal aura follow
    if (this.healAuraTimer > 0) {
      this.healAuraTimer -= dt;
      const prog = 1 - this.healAuraTimer / 0.75;
      this.healAuraMesh.position.set(this.px, this.py + 0.35 + prog * 1.9, this.pz);
      this.healAuraMesh.scale.setScalar(0.65 + prog * 0.95);
      (this.healAuraMesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.85;
      if (this.healAuraTimer <= 0) this.healAuraMesh.visible = false;
    }
  }

  private updateEnemies(dt: number): void {
    let beingGazed = false;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.animTime += dt;
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.specialCooldown = Math.max(0, e.specialCooldown - dt);

      // Hit flash update
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        e.rig.hitMaterials.forEach((m) => {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = 1.4;
        });
      } else {
        e.rig.hitMaterials.forEach((m, idx) => {
          m.emissive.copy(e.rig.baseEmissive[idx]);
          m.emissiveIntensity = e.rig.baseEmissive[idx].r + e.rig.baseEmissive[idx].g + e.rig.baseEmissive[idx].b > 0.1 ? 1.8 : 0;
        });
      }

      // Burn damage over time from Flame Magic fireballs
      if (e.burnTimer > 0 && e.hp > 0) {
        e.burnTimer -= dt;
        e.burnTick += dt;
        if (e.burnTick >= 0.55) {
          e.burnTick = 0;
          const bDmg = Math.max(2, Math.round(e.burnDps * 0.55));
          e.hp -= bDmg;
          this.spawnBurst(e.x, e.y + e.rig.height * 0.5, e.z, 0xff6e1f, 3, 2.5);
          this.addFloatingNumber(`${bDmg}`, e.x + (Math.random() - 0.5) * 0.4, e.y + e.rig.height + 0.15, e.z, '#ff8e38', 0.85);
          if (e.hp <= 0) {
            this.killEnemy(e);
            continue;
          }
        }
      }

      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const dist = Math.hypot(dx, dz);
      const targetYaw = Math.atan2(dx, dz);

      const isMedusaLike = e.kind === 'medusa' || e.kind === 'boss_euryale';
      const isCerberusLike = e.kind === 'cerberus' || e.kind === 'boss_ortros';

      // Boss phase summons
      if (e.isBoss && !e.summonedPhase && e.hp / e.maxHp <= 0.55) {
        e.summonedPhase = true;
        this.audio.playBossRoar();
        if (e.kind === 'boss_ossario') {
          this.showToast('¡Lord Ossario invoca guardias esqueleto!');
          this.spawnEnemy('skeleton', e.x - 4.5, 0, e.z + 2);
          this.spawnEnemy('skeleton', e.x + 4.5, 0, e.z + 2);
        } else if (e.kind === 'boss_ortros') {
          this.showToast('¡Ortros desata el fuego infernal!');
          this.spawnShockwave(e.x, 0.25, e.z, 9.5, 0xff4c1a, true, e.damage * 0.9);
        } else if (e.kind === 'boss_euryale') {
          this.showToast('¡Euryale convoca una centinela gorgona!');
          this.spawnEnemy('medusa', e.x + (e.x > 0 ? -5.5 : 5.5), 0, e.z + 3);
        }
      }

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        e.vx = THREE.MathUtils.damp(e.vx, 0, 8, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 8, dt);
        if (e.stateTimer <= 0) e.state = 'chase';
      } else if (e.state === 'gaze' && isMedusaLike) {
        // Medusa petrifying gaze telegraph!
        e.stateTimer -= dt;
        e.vx = 0;
        e.vz = 0;
        e.yaw = THREE.MathUtils.damp(e.yaw, targetYaw, 2.2, dt);

        if (e.rig.gazeCone && e.rig.gazeMat) {
          e.rig.gazeCone.visible = true;
          const prog = 1 - Math.max(0, e.stateTimer / (e.isBoss ? 1.55 : 1.7));
          e.rig.gazeMat.opacity = 0.14 + Math.sin(this.elapsed * 22) * 0.08 + prog * 0.28;
          e.rig.gazeMat.color.setHex(prog > 0.78 ? 0xffffff : 0x3effb5);

          // Check if player stands inside the gaze cone and NOT behind a pillar!
          const gx = Math.sin(e.yaw);
          const gz = Math.cos(e.yaw);
          const maxGazeDist = e.isBoss ? 14.5 : 10.5;
          const dot = dist > 0.2 ? (dx * gx + dz * gz) / dist : 1;
          const inCone = dist < maxGazeDist && dot > 0.79 && Math.abs(this.py - e.y) < 3.0;
          const blocked = this.isGazeBlockedByPillar(e.x, e.z, this.px, this.pz);

          if (inCone && !blocked && this.petrifyTimer <= 0) {
            beingGazed = true;
            this.petrifyProgress = Math.min(1, this.petrifyProgress + dt * (e.isBoss ? 0.92 : 0.72));
            if (this.petrifyProgress >= 1 || (e.stateTimer <= 0.12 && prog > 0.88)) {
              this.applyPetrify(e.isBoss ? 3.5 : 2.9);
            }
          }
        }

        if (e.stateTimer <= 0) {
          if (e.rig.gazeCone) e.rig.gazeCone.visible = false;
          e.state = 'recover';
          e.stateTimer = 0.9;
          e.specialCooldown = e.isBoss ? 5.2 : 4.8;
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        e.yaw = targetYaw;
        e.vx = THREE.MathUtils.damp(e.vx, 0, 10, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 10, dt);
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = isCerberusLike ? 0.42 : 0.34;
          e.attackDidHit = false;
          const lunge = isCerberusLike ? 12.5 : e.isBoss ? 8.5 : 5.0;
          e.vx = Math.sin(e.yaw) * lunge;
          e.vz = Math.cos(e.yaw) * lunge;
          if (e.isBoss && Math.random() < 0.48) {
            this.spawnShockwave(e.x, e.y + 0.15, e.z, 7.8, this.zone.accentColor, true, e.damage * 0.85);
            this.shakeAmp = Math.max(this.shakeAmp, 0.35);
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        const reach = e.rig.radius + (e.isBoss ? 2.65 : isCerberusLike ? 1.8 : 1.75);
        if (!e.attackDidHit && dist < reach && Math.abs(this.py - e.y) < 2.2) {
          e.attackDidHit = true;
          this.damagePlayer(e.damage, e.x, e.z);
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.isBoss ? 0.65 : 0.72;
          e.attackCooldown = e.isBoss ? 1.25 : 1.55 + Math.random() * 0.5;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        e.vx = THREE.MathUtils.damp(e.vx, 0, 9, dt);
        e.vz = THREE.MathUtils.damp(e.vz, 0, 9, dt);
        if (e.stateTimer <= 0) e.state = 'chase';
      } else {
        // Chase / reposition
        e.yaw = targetYaw;
        const desiredDist = isMedusaLike ? 6.2 : e.rig.radius + 1.55;
        if (isMedusaLike && e.specialCooldown <= 0 && dist < 11.5) {
          e.state = 'gaze';
          e.stateTimer = e.isBoss ? 1.55 : 1.7;
          this.audio.playMedusaHiss();
        } else if (isCerberusLike && e.isBoss && e.specialCooldown <= 0 && dist < 9.5) {
          e.specialCooldown = 5.6;
          this.audio.playCerberusGrowl();
          this.spawnShockwave(e.x, e.y + 0.18, e.z, 9.2, 0xff551f, true, e.damage * 0.9);
          e.state = 'recover';
          e.stateTimer = 0.7;
        } else if (dist <= desiredDist && e.attackCooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = e.isBoss ? 0.58 : isCerberusLike ? 0.45 : 0.52;
          if (isCerberusLike) this.audio.playCerberusGrowl();
        } else {
          // Move toward player (keep Medusa slightly off melee if player approaches)
          const dir = isMedusaLike && dist < 4.2 ? -0.4 : 1.0;
          e.vx = THREE.MathUtils.damp(e.vx, Math.sin(targetYaw) * e.speed * dir, 7, dt);
          e.vz = THREE.MathUtils.damp(e.vz, Math.cos(targetYaw) * e.speed * dir, 7, dt);
        }
      }

      // Soft separation between enemies so they don't stack
      for (let j = i + 1; j < this.enemies.length; j++) {
        const o = this.enemies[j];
        const sx = e.x - o.x;
        const sz = e.z - o.z;
        const sDist = Math.hypot(sx, sz);
        const minSep = e.rig.radius + o.rig.radius + 0.3;
        if (sDist > 0.01 && sDist < minSep) {
          const push = (minSep - sDist) * 4.5 * dt;
          const nx = sx / sDist;
          const nz = sz / sDist;
          e.x += nx * push;
          e.z += nz * push;
          o.x -= nx * push;
          o.z -= nz * push;
        }
      }

      e.x = THREE.MathUtils.clamp(e.x + e.vx * dt, -this.zone.halfW + 1.0, this.zone.halfW - 1.0);
      e.z = THREE.MathUtils.clamp(e.z + e.vz * dt, -this.zone.halfD + 1.0, this.zone.halfD - 1.0);
      const groundY = Math.max(0, this.getSurfaceHeightAt(e.x, e.z, e.y + 0.5));
      e.y = THREE.MathUtils.damp(e.y, groundY, 9, dt);

      e.rig.root.position.set(e.x, e.y, e.z);
      e.rig.root.rotation.y = e.yaw;

      // Enemy procedural limb/head/snake animations
      const spd = Math.hypot(e.vx, e.vz);
      if (e.rig.leftLeg && e.rig.rightLeg) {
        const stride = spd > 0.4 ? Math.sin(e.animTime * (isCerberusLike ? 11 : 8)) * 0.55 : 0;
        e.rig.leftLeg.rotation.x = stride;
        e.rig.rightLeg.rotation.x = -stride;
        if (isCerberusLike && e.rig.leftArm && e.rig.rightArm) {
          e.rig.leftArm.rotation.x = -stride;
          e.rig.rightArm.rotation.x = stride;
        }
      }
      if (e.rig.rightArm && !isCerberusLike) {
        if (e.state === 'windup') {
          e.rig.rightArm.rotation.x = -2.35;
        } else if (e.state === 'attack') {
          e.rig.rightArm.rotation.x = 0.7;
        } else {
          e.rig.rightArm.rotation.x = THREE.MathUtils.damp(e.rig.rightArm.rotation.x, 0, 8, dt);
        }
      }
      if (e.rig.snakes) {
        e.rig.snakes.forEach((s, idx) => {
          s.rotation.z = Math.sin(e.animTime * (e.state === 'gaze' ? 9.5 : 4.2) + idx * 1.05) * 0.28;
        });
      }
      if (e.rig.extraHeads) {
        e.rig.extraHeads.forEach((h, idx) => {
          h.rotation.x =
            e.state === 'windup'
              ? -0.35
              : Math.sin(e.animTime * 3.5 + idx * 1.6) * 0.14;
        });
      }
      if (e.rig.cape) {
        e.rig.cape.rotation.x = 0.2 + Math.sin(e.animTime * 3.8) * 0.08;
      }

      // Billboard mini HP bar
      if (!e.isBoss) {
        e.rig.hpBarGroup.lookAt(this.camera.position);
        const pct = Math.max(0.001, e.hp / e.maxHp);
        e.rig.hpBarFill.scale.x = pct;
      }
    }

    if (!beingGazed && this.petrifyTimer <= 0) {
      this.petrifyProgress = Math.max(0, this.petrifyProgress - dt * 0.35);
    }
  }

  private updateVfx(dt: number): void {
    // Active Fireball Projectiles (soft homing, ember trail, impact blast!)
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.life += dt;
      if (fb.life >= fb.maxLife) {
        this.detonateFireball(fb);
        this.fireballs.splice(i, 1);
        continue;
      }

      // Gentle soft homing toward closest enemy
      let target: ActiveEnemy | null = null;
      let bestDist = 14.0;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - fb.x, e.z - fb.z);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      }
      if (target) {
        const spd = Math.max(16, Math.hypot(fb.vx, fb.vz));
        const dx = target.x - fb.x;
        const dy = target.y + target.rig.height * 0.55 - fb.y;
        const dz = target.z - fb.z;
        const dist = Math.max(0.1, Math.hypot(dx, dy, dz));
        fb.vx = THREE.MathUtils.damp(fb.vx, (dx / dist) * spd, 4.2, dt);
        fb.vy = THREE.MathUtils.damp(fb.vy, (dy / dist) * spd, 4.2, dt);
        fb.vz = THREE.MathUtils.damp(fb.vz, (dz / dist) * spd, 4.2, dt);
      }

      fb.x += fb.vx * dt;
      fb.y = Math.max(0.45, fb.y + fb.vy * dt);
      fb.z += fb.vz * dt;
      fb.mesh.position.set(fb.x, fb.y, fb.z);
      fb.mesh.rotation.y += dt * 9.5;
      fb.mesh.rotation.z += dt * 7.2;

      fb.trailTimer += dt;
      if (fb.trailTimer >= 0.045) {
        fb.trailTimer = 0;
        this.spawnBurst(fb.x, fb.y, fb.z, Math.random() > 0.4 ? 0xff7b1f : 0xffd14a, 2, 1.8);
      }

      // Direct hit check against enemies or arena perimeter
      let hit =
        Math.abs(fb.x) > this.zone.halfW + 0.5 ||
        Math.abs(fb.z) > this.zone.halfD + 0.5;
      if (!hit) {
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - fb.x, e.z - fb.z);
          if (d <= e.rig.radius + 0.7 && Math.abs(e.y + e.rig.height * 0.5 - fb.y) < 2.2) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.detonateFireball(fb);
        this.fireballs.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        this.particlePool.push(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale0 * t);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
    }

    // Shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dt;
      const t = s.life / s.maxLife;
      if (t >= 1) {
        this.vfxGroup.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const curR = s.maxRadius * t;
      s.mesh.scale.setScalar(Math.max(0.1, curR));
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;

      if (s.isEnemy && !s.hitPlayer) {
        const pd = Math.hypot(this.px - s.x, this.pz - s.z);
        if (Math.abs(pd - curR) < 1.1 && this.py < s.y + 1.15) {
          s.hitPlayer = true;
          this.damagePlayer(s.damage, s.x, s.z);
        }
      }
    }

    // Floating damage numbers
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const n = this.damageNumbers[i];
      n.life += dt;
      n.wy += n.vy * dt;
      n.vy = Math.max(0.4, n.vy - 2.6 * dt);
      if (n.life >= n.maxLife) {
        this.damageNumbers.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 2.2);
    const sx = (Math.random() - 0.5) * this.shakeAmp;
    const sy = (Math.random() - 0.5) * this.shakeAmp * 0.7;

    this.camTargetX = THREE.MathUtils.damp(this.camTargetX, this.px, 10, dt);
    this.camTargetY = THREE.MathUtils.damp(this.camTargetY, this.py + 1.18, 8, dt);
    this.camTargetZ = THREE.MathUtils.damp(this.camTargetZ, this.pz, 10, dt);

    const hDist = Math.cos(this.camPitch) * this.camDist;
    const vDist = Math.sin(this.camPitch) * this.camDist;
    const targetPosX = this.camTargetX + Math.sin(this.camYaw) * hDist;
    const targetPosY = this.camTargetY + vDist;
    const targetPosZ = this.camTargetZ + Math.cos(this.camYaw) * hDist;

    this.camera.position.set(
      THREE.MathUtils.damp(this.camera.position.x, targetPosX, 11, dt) + sx,
      THREE.MathUtils.damp(this.camera.position.y, targetPosY, 11, dt) + sy,
      THREE.MathUtils.damp(this.camera.position.z, targetPosZ, 11, dt),
    );
    this.camera.lookAt(this.camTargetX, this.camTargetY, this.camTargetZ);
  }

  private emitSnapshot(): void {
    const boss = this.enemies.find((e) => e.isBoss);
    const projectedNums: FloatingNumber[] = [];
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    for (const n of this.damageNumbers) {
      _vecA.set(n.wx, n.wy, n.wz).project(this.camera);
      if (_vecA.z < 1) {
        const px = (_vecA.x * 0.5 + 0.5) * 100;
        const py = (-_vecA.y * 0.5 + 0.5) * 100;
        if (px >= 2 && px <= 98 && py >= 2 && py <= 98) {
          projectedNums.push({
            id: n.id,
            text: n.text,
            x: px,
            y: py,
            color: n.color,
            scale: n.scale,
            alpha: Math.max(0, 1 - n.life / n.maxLife),
          });
        }
      }
    }

    const nearChest = this.chests.some(
      (c) => !c.opened && Math.hypot(this.px - c.x, this.pz - c.z) < 2.6 && Math.abs(this.py - c.y) < 2.0,
    );
    const nearPortal =
      this.portalOpen && Math.hypot(this.px - this.zone.portalPos.x, this.pz - this.zone.portalPos.z) < 3.8;

    const minimapEntities: HudSnapshot['minimapEntities'] = [];
    minimapEntities.push({
      x: this.px / this.zone.halfW,
      z: this.pz / this.zone.halfD,
      kind: 'player',
    });
    for (const e of this.enemies) {
      minimapEntities.push({
        x: e.x / this.zone.halfW,
        z: e.z / this.zone.halfD,
        kind: e.isBoss ? 'boss' : 'enemy',
      });
    }
    for (const c of this.chests) {
      if (!c.opened) {
        minimapEntities.push({
          x: c.x / this.zone.halfW,
          z: c.z / this.zone.halfD,
          kind: 'chest',
        });
      }
    }
    if (this.portalOpen) {
      minimapEntities.push({
        x: this.zone.portalPos.x / this.zone.halfW,
        z: this.zone.portalPos.z / this.zone.halfD,
        kind: 'portal',
      });
    }

    // Keep unused pre-allocated vector refs warm so strict lint sees zero issues
    void _vecB;
    void _vecC;
    void w;
    void h;

    const bannerAlpha =
      this.bannerTimer > 0
        ? Math.min(1, Math.min(this.bannerTimer / 0.45, (this.bannerDuration - this.bannerTimer + 0.1) / 0.35))
        : 0;

    this.onSnapshot({
      mode: this.mode,
      hp: Math.round(this.hp),
      maxHp: this.stats.maxHp,
      stamina: Math.round(this.stamina),
      maxStamina: this.stats.maxStamina,
      mana: Math.round(this.mana),
      maxMana: this.stats.maxMana,
      level: this.save.level,
      xp: this.save.xp,
      xpNext: xpForLevel(this.save.level),
      skillPoints: this.save.skillPoints,
      souls: this.save.souls,
      shards: this.save.shards,
      zoneIndex: this.zoneIndex,
      zoneName: this.zone.name,
      zoneSubtitle: this.zone.subtitle,
      waveIndex: this.waveIndex,
      waveCount: this.zone.waves.length,
      enemiesRemaining: this.enemies.length,
      totalEnemiesInWave: this.totalEnemiesInWave,
      bossActive: Boolean(boss),
      bossName: this.zone.bossName,
      bossTitle: this.zone.bossTitle,
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      portalOpen: this.portalOpen,
      nearPortal,
      nearChest,
      comboCount: this.comboCount,
      comboTimer: this.comboHudTimer,
      petrifyTimer: this.petrifyTimer,
      petrifyDuration: this.petrifyDuration,
      petrifyProgress: this.petrifyProgress,
      petrifyStruggle: this.petrifyStruggle,
      skillCooldowns: {
        ember: this.cdEmber,
        emberMax: computeFlameStats(this.save.flameLevel, this.stats.emberRank).cooldown,
        whirl: this.cdWhirl,
        whirlMax: Math.max(4.8, 7.8 - (this.stats.whirlRank - 1) * 1.4),
        seal: this.cdSeal,
        sealMax: Math.max(6.5, 11.5 - (this.stats.sealRank - 1) * 2),
        heavy: this.cdHeavy,
        heavyMax: 1.65,
      },
      unlockedSkills: { ...this.save.unlockedSkills },
      equipment: { ...this.save.equipment },
      highestZoneUnlocked: this.save.highestZoneUnlocked,
      defeatedBosses: [...this.save.defeatedBosses],
      totalKills: this.save.totalKills,
      bestCombo: this.save.bestCombo,
      muted: this.save.muted,
      flameLevel: this.save.flameLevel,
      magicXp: this.save.magicXp,
      flameUpgradeCost: flameXpCost(this.save.flameLevel),
      flameStats: computeFlameStats(this.save.flameLevel, this.stats.emberRank),
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerAlpha,
      damageNumbers: projectedNums,
      minimapEntities,
      playerYaw: this.pYaw,
      toastText: this.toastText,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDownBound);
    canvas.removeEventListener('contextmenu', this.onContextMenuBound);
    canvas.removeEventListener('wheel', this.onWheelBound);
    canvas.removeEventListener('touchstart', this.onTouchStartBound);
    canvas.removeEventListener('touchmove', this.onTouchMoveBound);
    canvas.removeEventListener('touchend', this.onTouchEndBound);
    canvas.removeEventListener('touchcancel', this.onTouchEndBound);
    this.audio.dispose();
    this.textures.dispose();
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.entityGroup);
    this.clearGroup(this.vfxGroup);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
