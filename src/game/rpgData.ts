import { DerivedStats, EquipmentDef, SaveProgress, SkillNodeDef } from './types';

export const SAVE_KEY = 'corona_de_ceniza_save_v1';

export function xpForLevel(level: number): number {
  return Math.floor(85 + (level - 1) * 65 + Math.pow(level - 1, 1.5) * 28);
}

export const FLAME_MAX_LEVEL = 10;

export function flameXpCost(currentLevel: number): number {
  if (currentLevel >= FLAME_MAX_LEVEL) return 0;
  return Math.round(55 + (currentLevel - 1) * 48 + Math.pow(currentLevel - 1, 1.45) * 18);
}

export function computeFlameStats(flameLevel: number, emberRank: number): {
  count: number;
  damageMult: number;
  blastRadius: number;
  burnDps: number;
  manaCost: number;
  cooldown: number;
} {
  const lv = Math.max(1, Math.min(FLAME_MAX_LEVEL, flameLevel));
  const rankBonus = Math.max(0, emberRank - 1);
  const count = lv >= 8 ? 5 : lv >= 6 ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
  const damageMult = Number((1.85 + (lv - 1) * 0.42 + rankBonus * 0.35).toFixed(2));
  const blastRadius = Number((2.3 + (lv - 1) * 0.22 + rankBonus * 0.2).toFixed(2));
  const burnDps = lv >= 2 ? Math.round(6 + (lv - 1) * 5 + rankBonus * 4) : 0;
  const manaCost = Math.max(14, 22 - Math.floor((lv - 1) / 3) * 2);
  const cooldown = Number(Math.max(2.4, 4.6 - (lv - 1) * 0.22 - rankBonus * 0.35).toFixed(2));
  return { count, damageMult, blastRadius, burnDps, manaCost, cooldown };
}

export function canUpgradeFlame(save: SaveProgress): boolean {
  if (save.flameLevel >= FLAME_MAX_LEVEL) return false;
  return save.magicXp >= flameXpCost(save.flameLevel);
}

export const SKILL_NODES: SkillNodeDef[] = [
  // Rama de la Espada
  {
    id: 'keen_edge',
    branch: 'sword',
    branchLabel: 'Espada',
    tier: 1,
    name: 'Hoja Templada',
    desc: '+18% de daño con todos los ataques de espada por rango.',
    maxRank: 3,
  },
  {
    id: 'combo_fury',
    branch: 'sword',
    branchLabel: 'Espada',
    tier: 2,
    name: 'Furia de Combo',
    desc: 'El 3.er golpe inflige +35% de daño y +10% de probabilidad crítica.',
    maxRank: 2,
    requires: 'keen_edge',
  },
  {
    id: 'ember_rush',
    branch: 'sword',
    branchLabel: 'Espada',
    tier: 3,
    name: 'Poder de las Llamas',
    desc: 'Habilidad [1]: Lanza bolas de fuego desde la palma izquierda. Sube de nivel con EXP y cada rango aumenta daño y reduce recarga.',
    maxRank: 2,
    requires: 'combo_fury',
    activeKey: '1',
  },

  // Rama del Viento
  {
    id: 'shadow_step',
    branch: 'wind',
    branchLabel: 'Viento',
    tier: 1,
    name: 'Paso Sombrío',
    desc: 'Reduce el coste de esquiva y extiende la invulnerabilidad.',
    maxRank: 3,
  },
  {
    id: 'double_jump',
    branch: 'wind',
    branchLabel: 'Viento',
    tier: 2,
    name: 'Salto del Céfiro',
    desc: 'Desbloquea un segundo salto aéreo para alcanzar cornisas y evadir ataques.',
    maxRank: 1,
    requires: 'shadow_step',
  },
  {
    id: 'steel_whirl',
    branch: 'wind',
    branchLabel: 'Viento',
    tier: 3,
    name: 'Torbellino de Acero',
    desc: 'Habilidad [2]: Giro circular de 360° que golpea múltiples veces y empuja enemigos.',
    maxRank: 2,
    requires: 'double_jump',
    activeKey: '2',
  },

  // Rama del Baluarte
  {
    id: 'stone_will',
    branch: 'bulwark',
    branchLabel: 'Baluarte',
    tier: 1,
    name: 'Voluntad Férrea',
    desc: 'Reduce la petrificación de las medusas un 18% y suma +8 de defensa por rango.',
    maxRank: 3,
  },
  {
    id: 'eternal_vigor',
    branch: 'bulwark',
    branchLabel: 'Baluarte',
    tier: 2,
    name: 'Vigor del Juramento',
    desc: '+45 de salud máxima y regeneración constante fuera de combate.',
    maxRank: 2,
    requires: 'stone_will',
  },
  {
    id: 'sacred_seal',
    branch: 'bulwark',
    branchLabel: 'Baluarte',
    tier: 3,
    name: 'Sello Sagrado',
    desc: 'Habilidad [3]: Restaura vida y rompe la petrificación al instante.',
    maxRank: 2,
    requires: 'eternal_vigor',
    activeKey: '3',
  },
];

export const EQUIPMENT_DEFS: EquipmentDef[] = [
  {
    slot: 'weapon',
    name: 'Espada',
    statLabel: 'Ataque',
    tierNames: [
      'Hierro Mellado',
      'Acero Templado',
      'Hoja del Alba',
      'Mandoble Rúnico',
      'Filo de Brasa',
      'Corona de Ceniza',
    ],
    baseBonus: 0,
    perLevelBonus: 11,
    baseSoulCost: 45,
    baseShardCost: 1,
  },
  {
    slot: 'armor',
    name: 'Armadura',
    statLabel: 'Defensa',
    tierNames: [
      'Cota Vieja',
      'Coraza de Hierro',
      'Malla de Guardia',
      'Placas de Ónix',
      'Égida Carmesí',
      'Armadura Inmortal',
    ],
    baseBonus: 0,
    perLevelBonus: 7,
    baseSoulCost: 45,
    baseShardCost: 1,
  },
  {
    slot: 'helm',
    name: 'Yelmo',
    statLabel: 'Salud máx.',
    tierNames: [
      'Celada Común',
      'Yelmo Cerrado',
      'Casco de Centinela',
      'Visera Astral',
      'Cresta del Juramento',
      'Yelmo Soberano',
    ],
    baseBonus: 0,
    perLevelBonus: 32,
    baseSoulCost: 40,
    baseShardCost: 1,
  },
  {
    slot: 'amulet',
    name: 'Amuleto',
    statLabel: 'Vigor / Res. piedra',
    tierNames: [
      'Talismán Opaco',
      'Colgante de Ámbar',
      'Sello de Plata',
      'Relicario de Jade',
      'Corazón de Fénix',
      'Ojo de la Aurora',
    ],
    baseBonus: 0,
    perLevelBonus: 12,
    baseSoulCost: 55,
    baseShardCost: 1,
  },
];

export function getUpgradeCost(def: EquipmentDef, currentLevel: number): { souls: number; shards: number } {
  return {
    souls: Math.round(def.baseSoulCost * Math.pow(1.62, currentLevel)),
    shards: def.baseShardCost + Math.floor(currentLevel * 0.9),
  };
}

export function createDefaultSave(): SaveProgress {
  return {
    level: 1,
    xp: 0,
    skillPoints: 1, // Empieza con 1 PH para que el jugador pruebe progresión pronto
    souls: 30,
    shards: 1,
    unlockedSkills: {
      ember_rush: 1,
      steel_whirl: 1,
      sacred_seal: 1,
    },
    equipment: {
      weapon: 0,
      armor: 0,
      helm: 0,
      amulet: 0,
    },
    currentZone: 0,
    highestZoneUnlocked: 0,
    defeatedBosses: [],
    totalKills: 0,
    bestCombo: 0,
    muted: false,
    flameLevel: 1,
    magicXp: 0,
  };
}

export function loadSave(): SaveProgress {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    const def = createDefaultSave();
    return {
      ...def,
      ...parsed,
      unlockedSkills: {
        ...def.unlockedSkills,
        ...(parsed.unlockedSkills || {}),
      },
      equipment: {
        ...def.equipment,
        ...(parsed.equipment || {}),
      },
      defeatedBosses: Array.isArray(parsed.defeatedBosses) ? parsed.defeatedBosses : [],
      flameLevel:
        typeof parsed.flameLevel === 'number'
          ? Math.max(1, Math.min(FLAME_MAX_LEVEL, Math.floor(parsed.flameLevel)))
          : 1,
      magicXp: typeof parsed.magicXp === 'number' && parsed.magicXp >= 0 ? Math.floor(parsed.magicXp) : 0,
    };
  } catch {
    return createDefaultSave();
  }
}

export function writeSave(save: SaveProgress): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeDerivedStats(save: SaveProgress): DerivedStats {
  const s = save.unlockedSkills;
  const eq = save.equipment;

  const keen = s.keen_edge || 0;
  const fury = s.combo_fury || 0;
  const step = s.shadow_step || 0;
  const dJump = (s.double_jump || 0) >= 1;
  const stoneWill = s.stone_will || 0;
  const vigor = s.eternal_vigor || 0;

  const baseAtk = 24 + (save.level - 1) * 5 + eq.weapon * 11;
  const attack = Math.round(baseAtk * (1 + keen * 0.18));
  const defense = 4 + (save.level - 1) * 2 + eq.armor * 7 + stoneWill * 8;
  const maxHp = 180 + (save.level - 1) * 22 + eq.helm * 32 + vigor * 45;
  const maxStamina = 100 + eq.amulet * 10 + step * 8;
  const maxMana = 100 + eq.amulet * 12;
  const critChance = Math.min(0.55, 0.12 + fury * 0.1 + eq.weapon * 0.03);
  const comboFinisherMult = 1.48 + fury * 0.35;
  const dodgeStaminaCost = Math.max(12, 26 - step * 4);
  const dodgeIframes = 0.34 + step * 0.06;
  const petrifyResist = Math.min(0.65, stoneWill * 0.18 + eq.amulet * 0.05);
  const hpRegen = 0.8 + vigor * 1.8;

  return {
    maxHp,
    maxStamina,
    maxMana,
    attack,
    defense,
    critChance,
    comboFinisherMult,
    dodgeStaminaCost,
    dodgeIframes,
    hasDoubleJump: dJump,
    petrifyResist,
    hpRegen,
    emberRank: Math.max(1, s.ember_rush || 1),
    whirlRank: Math.max(1, s.steel_whirl || 1),
    sealRank: Math.max(1, s.sacred_seal || 1),
  };
}

export function canUnlockSkill(save: SaveProgress, skill: SkillNodeDef): boolean {
  const rank = save.unlockedSkills[skill.id] || 0;
  if (rank >= skill.maxRank) return false;
  if (save.skillPoints <= 0) return false;
  if (skill.requires && (save.unlockedSkills[skill.requires] || 0) <= 0) return false;
  return true;
}
