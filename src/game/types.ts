export type GameMode =
  | 'title'
  | 'playing'
  | 'paused'
  | 'skills'
  | 'forge'
  | 'zone_clear'
  | 'victory'
  | 'gameover';

export type EnemyKind =
  | 'skeleton'
  | 'cerberus'
  | 'medusa'
  | 'boss_ossario'
  | 'boss_ortros'
  | 'boss_euryale';

export type EquipmentSlot = 'weapon' | 'armor' | 'helm' | 'amulet';

export interface EquipmentState {
  weapon: number; // 0..5
  armor: number;  // 0..5
  helm: number;   // 0..5
  amulet: number; // 0..5
}

export interface SaveProgress {
  level: number;
  xp: number;
  skillPoints: number;
  souls: number;
  shards: number;
  unlockedSkills: Record<string, number>; // skillId -> rank
  equipment: EquipmentState;
  currentZone: number;
  highestZoneUnlocked: number;
  defeatedBosses: number[];
  totalKills: number;
  bestCombo: number;
  muted: boolean;
  flameLevel: number; // 1..10
  magicXp: number; // Spendable XP earned from enemies to upgrade Fireball magic
}

export interface SkillNodeDef {
  id: string;
  branch: 'sword' | 'wind' | 'bulwark';
  branchLabel: string;
  tier: 1 | 2 | 3;
  name: string;
  desc: string;
  maxRank: number;
  requires?: string;
  activeKey?: '1' | '2' | '3';
}

export interface EquipmentDef {
  slot: EquipmentSlot;
  name: string;
  statLabel: string;
  tierNames: string[];
  baseBonus: number;
  perLevelBonus: number;
  baseSoulCost: number;
  baseShardCost: number;
}

export interface PlatformDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind: 'stone' | 'pillar' | 'bridge' | 'plinth' | 'step' | 'altar';
  blocksGaze?: boolean;
}

export interface ChestDef {
  id: string;
  x: number;
  y: number;
  z: number;
  souls: number;
  shards: number;
}

export interface EnemySpawnDef {
  kind: EnemyKind;
  x: number;
  z: number;
  y?: number;
}

export interface ZoneDef {
  index: number;
  id: string;
  name: string;
  subtitle: string;
  bossName: string;
  bossTitle: string;
  bossKind: EnemyKind;
  halfW: number;
  halfD: number;
  fogColor: number;
  fogDensity: number;
  skyTop: number;
  skyHorizon: number;
  groundTint: number;
  stoneTint: number;
  accentColor: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  brazierColor: number;
  platforms: PlatformDef[];
  braziers: Array<{ x: number; y: number; z: number }>;
  chests: ChestDef[];
  waves: EnemySpawnDef[][];
  bossSpawn: { x: number; z: number };
  portalPos: { x: number; y: number; z: number };
  playerSpawn: { x: number; y: number; z: number };
  accentKind: 'moss' | 'magma' | 'jade';
}

export interface FloatingNumber {
  id: number;
  text: string;
  x: number; // screen % 0..100
  y: number; // screen % 0..100
  color: string;
  scale: number;
  alpha: number;
}

export interface HudSnapshot {
  mode: GameMode;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  mana: number;
  maxMana: number;
  level: number;
  xp: number;
  xpNext: number;
  skillPoints: number;
  souls: number;
  shards: number;
  zoneIndex: number;
  zoneName: string;
  zoneSubtitle: string;
  waveIndex: number;
  waveCount: number;
  enemiesRemaining: number;
  totalEnemiesInWave: number;
  bossActive: boolean;
  bossName: string;
  bossTitle: string;
  bossHp: number;
  bossMaxHp: number;
  portalOpen: boolean;
  nearPortal: boolean;
  nearChest: boolean;
  comboCount: number;
  comboTimer: number;
  petrifyTimer: number;
  petrifyDuration: number;
  petrifyProgress: number; // 0..1 gauge from Medusa gaze buildup
  petrifyStruggle: number; // 0..1 mash progress
  skillCooldowns: {
    ember: number;
    emberMax: number;
    whirl: number;
    whirlMax: number;
    seal: number;
    sealMax: number;
    heavy: number;
    heavyMax: number;
  };
  unlockedSkills: Record<string, number>;
  equipment: EquipmentState;
  highestZoneUnlocked: number;
  defeatedBosses: number[];
  totalKills: number;
  bestCombo: number;
  muted: boolean;
  flameLevel: number;
  magicXp: number;
  flameUpgradeCost: number;
  flameStats: {
    count: number;
    damageMult: number;
    blastRadius: number;
    burnDps: number;
    manaCost: number;
    cooldown: number;
  };
  bannerText: string;
  bannerSub: string;
  bannerAlpha: number;
  damageNumbers: FloatingNumber[];
  minimapEntities: Array<{
    x: number; // -1..1
    z: number; // -1..1
    kind: 'player' | 'enemy' | 'boss' | 'chest' | 'portal';
  }>;
  playerYaw: number;
  toastText: string;
}

export interface DerivedStats {
  maxHp: number;
  maxStamina: number;
  maxMana: number;
  attack: number;
  defense: number;
  critChance: number;
  comboFinisherMult: number;
  dodgeStaminaCost: number;
  dodgeIframes: number;
  hasDoubleJump: boolean;
  petrifyResist: number; // 0..0.6
  hpRegen: number;
  emberRank: number;
  whirlRank: number;
  sealRank: number;
}
