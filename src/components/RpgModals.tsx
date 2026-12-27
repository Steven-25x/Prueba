import { X } from 'lucide-react';
import {
  canUnlockSkill,
  computeDerivedStats,
  EQUIPMENT_DEFS,
  getUpgradeCost,
  SKILL_NODES,
} from '../game/rpgData';
import { EquipmentSlot, HudSnapshot, SkillNodeDef } from '../game/types';
import { ZONES } from '../game/zones';

interface RpgModalsProps {
  snap: HudSnapshot;
  onResume: () => void;
  onRestartZone: () => void;
  onRestartCampaign: () => void;
  onSelectZone: (idx: number) => void;
  onNextZone: () => void;
  onUnlockSkill: (skill: SkillNodeDef) => void;
  onUpgradeEquipment: (slot: EquipmentSlot) => void;
  onOpenSkills: () => void;
  onOpenForge: () => void;
}

export function RpgModals({
  snap,
  onResume,
  onRestartZone,
  onRestartCampaign,
  onSelectZone,
  onNextZone,
  onUnlockSkill,
  onUpgradeEquipment,
  onOpenSkills,
  onOpenForge,
}: RpgModalsProps) {
  if (snap.mode === 'title' || snap.mode === 'playing') return null;

  if (snap.mode === 'skills') {
    const branches: Array<{ key: 'sword' | 'wind' | 'bulwark'; title: string; color: string }> = [
      { key: 'sword', title: 'Rama de la Espada', color: '#e06c3e' },
      { key: 'wind', title: 'Rama del Viento', color: '#5cb8f2' },
      { key: 'bulwark', title: 'Rama del Baluarte', color: '#dfb45c' },
    ];
    return (
      <ModalShell
        title="Árbol de Habilidades"
        subtitle={`Puntos disponibles: ${snap.skillPoints} · Nivel ${snap.level}`}
        onClose={onResume}
        wide
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {branches.map((br) => {
            const nodes = SKILL_NODES.filter((n) => n.branch === br.key);
            return (
              <div key={br.key} className="flex flex-col gap-3">
                <div
                  className="text-sm font-semibold tracking-wider pb-1.5 border-b"
                  style={{
                    fontFamily: 'var(--font-display)',
                    color: br.color,
                    borderColor: `${br.color}55`,
                  }}
                >
                  {br.title}
                </div>
                {nodes.map((node) => {
                  const rank = snap.unlockedSkills[node.id] || 0;
                  const canBuy = canUnlockSkill(
                    {
                      level: snap.level,
                      xp: snap.xp,
                      skillPoints: snap.skillPoints,
                      souls: snap.souls,
                      shards: snap.shards,
                      unlockedSkills: snap.unlockedSkills,
                      equipment: snap.equipment,
                      currentZone: snap.zoneIndex,
                      highestZoneUnlocked: snap.highestZoneUnlocked,
                      defeatedBosses: snap.defeatedBosses,
                      totalKills: snap.totalKills,
                      bestCombo: snap.bestCombo,
                      muted: snap.muted,
                    },
                    node,
                  );
                  const maxed = rank >= node.maxRank;
                  return (
                    <div
                      key={node.id}
                      className="p-3 bg-[#141720] border border-[#b8924d]/28 flex flex-col gap-2"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#f2ead8]">
                          {node.name}
                          {node.activeKey ? ` [${node.activeKey}]` : ''}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[#d8b46d]">
                          {rank}/{node.maxRank}
                        </span>
                      </div>
                      <p className="text-xs text-[#bfb5a2] leading-relaxed">{node.desc}</p>
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => onUnlockSkill(node)}
                        className={`mt-1 px-3 py-1.5 text-xs font-semibold tracking-wide border transition-colors ${
                          maxed
                            ? 'bg-[#1c1f28] text-[#8d8576] border-[#42424a] cursor-default'
                            : canBuy
                              ? 'bg-[#c99846] text-[#14100a] border-[#f2d085] hover:bg-[#dfb05c] cursor-pointer'
                              : 'bg-[#171922] text-[#787166] border-[#353742] cursor-not-allowed'
                        }`}
                      >
                        {maxed ? 'Nivel máximo' : rank === 0 ? 'Desbloquear (1 PH)' : 'Mejorar (1 PH)'}
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  if (snap.mode === 'forge') {
    const derived = computeDerivedStats({
      level: snap.level,
      xp: snap.xp,
      skillPoints: snap.skillPoints,
      souls: snap.souls,
      shards: snap.shards,
      unlockedSkills: snap.unlockedSkills,
      equipment: snap.equipment,
      currentZone: snap.zoneIndex,
      highestZoneUnlocked: snap.highestZoneUnlocked,
      defeatedBosses: snap.defeatedBosses,
      totalKills: snap.totalKills,
      bestCombo: snap.bestCombo,
      muted: snap.muted,
    });

    return (
      <ModalShell
        title="Equipo y Forja"
        subtitle={`${snap.souls} Almas · ${snap.shards} Fragmentos de hierro`}
        onClose={onResume}
        wide
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 pb-4 border-b border-[#b8924d]/25 text-center">
          <StatBox label="Ataque" value={String(derived.attack)} />
          <StatBox label="Defensa" value={String(derived.defense)} />
          <StatBox label="Salud máx." value={String(derived.maxHp)} />
          <StatBox label="Res. piedra" value={`${Math.round(derived.petrifyResist * 100)}%`} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {EQUIPMENT_DEFS.map((def) => {
            const cur = snap.equipment[def.slot];
            const maxed = cur >= 5;
            const cost = getUpgradeCost(def, cur);
            const canAfford = !maxed && snap.souls >= cost.souls && snap.shards >= cost.shards;
            const tierName = def.tierNames[Math.min(5, cur)];
            const nextTier = !maxed ? def.tierNames[cur + 1] : null;
            return (
              <div
                key={def.slot}
                className="p-4 bg-[#141720] border border-[#b8924d]/30 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-baseline justify-between">
                    <span
                      className="text-sm font-semibold text-[#f3ead6]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {def.name} +{cur}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#d8b46d]">
                      +{cur * def.perLevelBonus} {def.statLabel}
                    </span>
                  </div>
                  <div className="text-xs text-[#cfc4ae] mt-1">{tierName}</div>
                  {nextTier && (
                    <div className="text-[11px] text-[#9c9282] mt-1">
                      Siguiente: {nextTier} (+{def.perLevelBonus})
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  {!maxed ? (
                    <div className="text-xs font-mono tabular-nums text-[#c4b8a0]">
                      {cost.souls} Almas · {cost.shards} Frag.
                    </div>
                  ) : (
                    <div className="text-xs text-[#8d8576]">Forja maestra alcanzada</div>
                  )}
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onUpgradeEquipment(def.slot)}
                    className={`px-4 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                      maxed
                        ? 'bg-[#1c1f28] text-[#8d8576] border-[#42424a] cursor-default'
                        : canAfford
                          ? 'bg-[#c99846] text-[#14100a] border-[#f2d085] hover:bg-[#dfb05c] cursor-pointer'
                          : 'bg-[#171922] text-[#787166] border-[#353742] cursor-not-allowed'
                    }`}
                  >
                    {maxed ? 'Máximo' : 'Forjar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </ModalShell>
    );
  }

  if (snap.mode === 'paused') {
    return (
      <ModalShell title="Pausa" subtitle={snap.zoneName} onClose={onResume}>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 text-sm font-semibold text-[#14100a] bg-[#d4a44e] border border-[#f5d592] hover:bg-[#e6b963] cursor-pointer"
          >
            Reanudar
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSkills}
              className="py-2 text-xs font-medium text-[#ede3cf] bg-[#161a24] border border-[#b8924d]/35 hover:border-[#e6be72] cursor-pointer"
            >
              Habilidades ({snap.skillPoints} PH)
            </button>
            <button
              type="button"
              onClick={onOpenForge}
              className="py-2 text-xs font-medium text-[#ede3cf] bg-[#161a24] border border-[#b8924d]/35 hover:border-[#e6be72] cursor-pointer"
            >
              Equipo y Forja
            </button>
          </div>

          {/* Zone selection */}
          <div className="mt-3 pt-3 border-t border-[#b8924d]/25">
            <div className="text-xs text-[#bdb29d] mb-2">Viajar a zona desbloqueada</div>
            <div className="flex flex-col gap-1.5">
              {ZONES.map((z) => {
                const locked = z.index > snap.highestZoneUnlocked;
                const active = z.index === snap.zoneIndex;
                return (
                  <button
                    key={z.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectZone(z.index)}
                    className={`w-full px-3 py-2 text-left text-xs border flex items-center justify-between ${
                      locked
                        ? 'bg-[#101218] text-[#66615a] border-[#282a33] cursor-not-allowed'
                        : active
                          ? 'bg-[#1f1c16] text-[#f5d592] border-[#d4a44e] cursor-pointer'
                          : 'bg-[#141720] text-[#e5dcc7] border-[#b8924d]/25 hover:border-[#d4a44e] cursor-pointer'
                    }`}
                  >
                    <span>{z.name}</span>
                    <span className="font-mono text-[11px]">
                      {locked ? 'Bloqueada' : snap.defeatedBosses.includes(z.index) ? 'Jefe vencido' : active ? 'Actual' : 'Ir'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onRestartZone}
            className="mt-2 w-full py-2 text-xs font-medium text-[#dfd5bf] bg-[#1a1617] border border-[#804038]/50 hover:border-[#c95a4b] cursor-pointer"
          >
            Reiniciar zona actual
          </button>
        </div>
      </ModalShell>
    );
  }

  if (snap.mode === 'zone_clear') {
    return (
      <ModalShell title="Jefe Derrotado" subtitle={`${snap.bossName} ha caído`} onClose={onResume}>
        <div className="text-sm text-[#d4cbb8] leading-relaxed mb-5">
          El sello de <span className="text-[#f2d085]">{snap.zoneName}</span> se ha roto. Puedes mejorar tu espada en la
          forja, invertir tus puntos de habilidad o avanzar al siguiente reino.
        </div>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onNextZone}
            className="w-full py-2.5 text-sm font-semibold text-[#14100a] bg-[#d4a44e] border border-[#f5d592] hover:bg-[#e6b963] cursor-pointer"
          >
            Avanzar a {ZONES[Math.min(ZONES.length - 1, snap.zoneIndex + 1)].name}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSkills}
              className="py-2 text-xs font-medium text-[#ede3cf] bg-[#161a24] border border-[#b8924d]/35 hover:border-[#e6be72] cursor-pointer"
            >
              Habilidades ({snap.skillPoints} PH)
            </button>
            <button
              type="button"
              onClick={onOpenForge}
              className="py-2 text-xs font-medium text-[#ede3cf] bg-[#161a24] border border-[#b8924d]/35 hover:border-[#e6be72] cursor-pointer"
            >
              Forjar equipo
            </button>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="py-2 text-xs text-[#bdb29d] hover:text-[#f2ead8] cursor-pointer"
          >
            Seguir explorando esta zona
          </button>
        </div>
      </ModalShell>
    );
  }

  if (snap.mode === 'victory') {
    return (
      <ModalShell title="¡Corona Reclamada!" subtitle="Has conquistado los tres dominios" onClose={onRestartCampaign}>
        <div className="grid grid-cols-3 gap-3 mb-5 text-center border-y border-[#b8924d]/25 py-3">
          <StatBox label="Nivel" value={String(snap.level)} />
          <StatBox label="Bajas" value={String(snap.totalKills)} />
          <StatBox label="Mejor combo" value={`${snap.bestCombo}×`} />
        </div>
        <p className="text-sm text-[#d4cbb8] leading-relaxed mb-5">
          Lord Ossario, Ortros y la Emperatriz Pétrea Euryale han caído ante tu acero.
        </p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRestartZone}
            className="w-full py-2.5 text-sm font-semibold text-[#14100a] bg-[#d4a44e] border border-[#f5d592] hover:bg-[#e6b963] cursor-pointer"
          >
            Volver a combatir en el Sanctum
          </button>
          <button
            type="button"
            onClick={onRestartCampaign}
            className="w-full py-2 text-xs font-medium text-[#ede3cf] bg-[#161a24] border border-[#b8924d]/35 hover:border-[#e6be72] cursor-pointer"
          >
            Nueva campaña desde el inicio
          </button>
        </div>
      </ModalShell>
    );
  }

  // gameover
  return (
    <ModalShell title="Has Caído" subtitle={snap.zoneName} onClose={onRestartZone}>
      <div className="grid grid-cols-3 gap-3 mb-5 text-center border-y border-[#8f382e]/35 py-3">
        <StatBox label="Nivel" value={String(snap.level)} />
        <StatBox label="Almas" value={String(snap.souls)} />
        <StatBox label="Bajas" value={String(snap.totalKills)} />
      </div>
      <p className="text-sm text-[#cfc5b2] leading-relaxed mb-5">
        Tu progreso de nivel, habilidades y equipo forjado se ha conservado.
      </p>
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onRestartZone}
          className="w-full py-2.5 text-sm font-semibold text-[#14100a] bg-[#d4a44e] border border-[#f5d592] hover:bg-[#e6b963] cursor-pointer"
        >
          Reintentar zona
        </button>
        <button
          type="button"
          onClick={onOpenForge}
          className="w-full py-2 text-xs font-medium text-[#ede3cf] bg-[#161a24] border border-[#b8924d]/35 hover:border-[#e6be72] cursor-pointer"
        >
          Mejorar equipo en la forja
        </button>
      </div>
    </ModalShell>
  );
}

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#06070a]/78">
      <div
        className={`w-full ${wide ? 'max-w-4xl' : 'max-w-md'} max-h-[88vh] overflow-y-auto medieval-scroll bg-[#0e1017] border border-[#c49c56]/55 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.85)]`}
      >
        <div className="flex items-start justify-between gap-4 mb-5 pb-3 border-b border-[#b8924d]/25">
          <div>
            <h2
              className="text-2xl font-bold tracking-wider text-[#f4ecda]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {title}
            </h2>
            <div className="text-xs text-[#d6b372] mt-0.5">{subtitle}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-[#cfc5b2] hover:text-[#f5ebd6] border border-[#b8924d]/30 hover:border-[#e6be72] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-[#aba08e]">{label}</span>
      <span className="text-lg font-bold font-mono tabular-nums text-[#f2e8d2]">{value}</span>
    </div>
  );
}
