import { Flame, Gamepad2, Hammer, Pause, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  snap: HudSnapshot;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onPause: () => void;
  onOpenSkills: () => void;
  onOpenForge: () => void;
  onToggleMute: () => void;
  onSkillClick: (which: 'ember' | 'whirl' | 'seal') => void;
}

export function GameHud({
  snap,
  showTouchControls,
  onToggleTouchControls,
  onPause,
  onOpenSkills,
  onOpenForge,
  onToggleMute,
  onSkillClick,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
  const stPct = Math.max(0, Math.min(100, (snap.stamina / Math.max(1, snap.maxStamina)) * 100));
  const mpPct = Math.max(0, Math.min(100, (snap.mana / Math.max(1, snap.maxMana)) * 100));
  const xpPct = Math.max(0, Math.min(100, (snap.xp / Math.max(1, snap.xpNext)) * 100));
  const bossPct = Math.max(0, Math.min(100, (snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100));
  const flameCanUpgrade =
    snap.flameLevel < 10 && snap.flameUpgradeCost > 0 && snap.magicXp >= snap.flameUpgradeCost;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* 3D-projected floating damage numbers */}
      {snap.damageNumbers.map((n) => (
        <div
          key={n.id}
          className="absolute font-bold tabular-nums pointer-events-none whitespace-nowrap"
          style={{
            left: `${n.x}%`,
            top: `${n.y}%`,
            color: n.color,
            opacity: n.alpha,
            transform: `translate(-50%, -50%) scale(${n.scale})`,
            fontFamily: 'var(--font-mono)',
            textShadow: '0 2px 6px rgba(0,0,0,0.95)',
          }}
        >
          {n.text}
        </div>
      ))}

      {/* Top-Left: Compact Knight Vitality & Resources (safe for narrow phones) */}
      <div className="absolute top-3 left-3 safe-pt safe-px flex flex-col gap-1.5 w-[148px] sm:w-64">
        <div className="bg-[#0b0d12]/82 border border-[#b8924d]/40 px-2 py-1.5 sm:px-3 sm:py-2.5">
          <div className="flex items-baseline justify-between gap-1 text-[11px] sm:text-xs mb-1">
            <span
              className="font-semibold tracking-wider text-[#f0e6cf] whitespace-nowrap"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Nv. {snap.level}
            </span>
            <span className="font-mono tabular-nums text-[#d8b46d] truncate text-[10px] sm:text-xs">
              {snap.souls} Al · {snap.shards} Fr
            </span>
          </div>

          {/* HP Bar */}
          <div className="h-2.5 sm:h-3 bg-[#171212] border border-[#6e2a24]/60 relative overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8f1f1b] to-[#d94136] transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${hpPct / 100})` }}
            />
            <span className="absolute inset-0 flex items-center justify-end pr-1 text-[9px] sm:text-[10px] font-mono tabular-nums text-[#f8f2e8] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {snap.hp}/{snap.maxHp}
            </span>
          </div>

          {/* Stamina Bar */}
          <div className="h-1.5 bg-[#121614] border border-[#4a6646]/50 mt-1 overflow-hidden">
            <div
              className="h-full bg-[#6ab868] origin-left transition-transform duration-75"
              style={{ transform: `scaleX(${stPct / 100})` }}
            />
          </div>

          {/* Mana / Spirit Bar */}
          <div className="h-1.5 bg-[#10141c] border border-[#3a5c8a]/50 mt-1 overflow-hidden">
            <div
              className="h-full bg-[#4c9be8] origin-left transition-transform duration-75"
              style={{ transform: `scaleX(${mpPct / 100})` }}
            />
          </div>

          {/* XP thin hairline */}
          <div className="h-1 bg-[#141416] mt-1 overflow-hidden">
            <div
              className="h-full bg-[#dfb45c] origin-left transition-transform duration-150"
              style={{ transform: `scaleX(${xpPct / 100})` }}
            />
          </div>
        </div>

        {/* Combo counter */}
        {snap.comboCount >= 2 && (
          <div className="pl-1 flex items-baseline gap-1.5">
            <span
              className="text-xl sm:text-2xl font-bold tabular-nums text-[#f2c566]"
              style={{
                fontFamily: 'var(--font-display)',
                textShadow: '0 2px 10px rgba(0,0,0,0.9)',
              }}
            >
              {snap.comboCount}×
            </span>
            <span className="text-[11px] sm:text-xs tracking-wider text-[#dfd5bf] drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
              Combo
            </span>
          </div>
        )}
      </div>

      {/* Top-Center: Boss Bar OR Zone Encounter Status (stacks neatly below top bar on narrow phones) */}
      <div className="absolute top-[118px] sm:top-3 left-1/2 -translate-x-1/2 flex flex-col items-center w-[min(420px,88vw)] sm:w-[min(460px,44vw)]">
        {snap.bossActive ? (
          <div className="w-full bg-[#0b0d12]/88 border border-[#c85a32]/55 px-3 py-1.5 sm:px-4 sm:py-2">
            <div className="flex items-baseline justify-between mb-1">
              <span
                className="text-xs sm:text-sm font-semibold tracking-wider text-[#f5ebd6]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snap.bossName}
              </span>
              <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-[#e6986c]">
                {snap.bossHp} / {snap.bossMaxHp}
              </span>
            </div>
            <div className="h-2.5 sm:h-3 bg-[#1a0d0b] border border-[#802e1f]/70 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#8f1d1d] via-[#d94b2b] to-[#f08b36] origin-left transition-transform duration-100"
                style={{ transform: `scaleX(${bossPct / 100})` }}
              />
            </div>
          </div>
        ) : (
          <div className="text-center bg-[#0b0d12]/72 border border-[#b8924d]/28 px-3 py-1 sm:px-4 sm:py-1.5">
            <div
              className="text-[11px] sm:text-xs font-semibold tracking-[0.1em] text-[#ece2cb]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {snap.zoneName}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#c4b9a3] tabular-nums">
              {snap.portalOpen
                ? 'Portal abierto · Avanza al arco rúnico'
                : `Oleada ${snap.waveIndex + 1}/${snap.waveCount} · ${snap.enemiesRemaining} enemigos`}
            </div>
          </div>
        )}
      </div>

      {/* Top-Right: Compact RPG Controls + Touch Toggle + Audio + Pause (touch friendly) */}
      <div className="absolute top-3 right-2.5 sm:right-3 safe-pt safe-px flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenSkills}
          title="Árbol de habilidades (T)"
          aria-label="Habilidades"
          className="flex items-center justify-center gap-0.5 sm:gap-1 min-w-[34px] min-h-[34px] px-1.5 sm:min-w-[38px] sm:min-h-[38px] sm:px-2.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-[#ede3cf] bg-[#0b0d12]/85 border border-[#b8924d]/38 hover:border-[#e6be72] transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#dfb45c]" />
          <span className="hidden lg:inline">Habilidades</span>
          {snap.skillPoints > 0 && (
            <span className="font-mono tabular-nums text-[#ffd56b]">+{snap.skillPoints}</span>
          )}
          {flameCanUpgrade && <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#ff8a36]" />}
        </button>

        <button
          type="button"
          onClick={onOpenForge}
          title="Equipo y Forja (I)"
          aria-label="Forja"
          className="flex items-center justify-center gap-1 min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium text-[#ede3cf] bg-[#0b0d12]/85 border border-[#b8924d]/38 hover:border-[#e6be72] transition-colors cursor-pointer"
        >
          <Hammer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#dfb45c]" />
          <span className="hidden lg:inline">Forja</span>
        </button>

        <button
          type="button"
          onClick={onToggleTouchControls}
          title={showTouchControls ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
          aria-label={showTouchControls ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
          className={`flex items-center justify-center min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 sm:p-2 border transition-colors cursor-pointer ${
            showTouchControls
              ? 'bg-[#2a2315]/90 border-[#e6be72]/70 text-[#f5d592]'
              : 'bg-[#0b0d12]/85 border-[#b8924d]/38 text-[#c49c56]'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={snap.muted ? 'Activar audio' : 'Silenciar audio'}
          className="flex items-center justify-center min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 sm:p-2 text-[#ede3cf] bg-[#0b0d12]/85 border border-[#b8924d]/38 hover:border-[#e6be72] transition-colors cursor-pointer"
        >
          {snap.muted ? (
            <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#c49c56]" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#c49c56]" />
          )}
        </button>

        <button
          type="button"
          onClick={onPause}
          aria-label="Pausa"
          className="flex items-center justify-center min-w-[34px] min-h-[34px] sm:min-w-[38px] sm:min-h-[38px] p-1.5 sm:p-2 text-[#ede3cf] bg-[#0b0d12]/85 border border-[#b8924d]/38 hover:border-[#e6be72] transition-colors cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#c49c56]" />
        </button>
      </div>

      {/* Center Zone / Boss Dramatic Banner */}
      {snap.bannerAlpha > 0.02 && (
        <div
          className="absolute top-[28%] left-1/2 -translate-x-1/2 text-center pointer-events-none px-4 w-full"
          style={{ opacity: snap.bannerAlpha }}
        >
          <div
            className="text-2xl sm:text-4xl font-bold tracking-[0.12em] text-[#f5ebd6]"
            style={{
              fontFamily: 'var(--font-display)',
              textShadow: '0 4px 20px rgba(0,0,0,0.95)',
            }}
          >
            {snap.bannerText}
          </div>
          <div className="mt-1 text-xs tracking-[0.14em] text-[#d9b878] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {snap.bannerSub}
          </div>
        </div>
      )}

      {/* Medusa Gaze Buildup Warning / Petrified Struggle Indicator */}
      {(snap.petrifyProgress > 0.08 || snap.petrifyTimer > 0) && (
        <div className="absolute top-[46%] left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div className="bg-[#0e1514]/90 border border-[#4be3a8]/65 px-4 py-2 text-center min-w-[210px]">
            <div className="text-xs font-semibold tracking-wider text-[#7ff5c8]">
              {snap.petrifyTimer > 0 ? '¡Petrificado! Toca LIBERAR o Sello' : 'Mirada de Medusa'}
            </div>
            <div className="h-2 bg-[#0a1210] border border-[#3aa67c]/60 mt-1.5 overflow-hidden">
              <div
                className="h-full origin-left transition-transform duration-75"
                style={{
                  backgroundColor: snap.petrifyTimer > 0 ? '#a8b8b3' : '#4be3a8',
                  transform: `scaleX(${
                    snap.petrifyTimer > 0
                      ? Math.max(0, snap.petrifyTimer / Math.max(0.1, snap.petrifyDuration))
                      : snap.petrifyProgress
                  })`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification (positioned cleanly below top-right controls) */}
      {snap.toastText && (
        <div className="absolute top-16 right-3 bg-[#0b0d12]/90 border border-[#dfb45c]/50 px-3 py-1.5 text-[11px] text-[#f2e8d2] max-w-[260px]">
          {snap.toastText}
        </div>
      )}

      {/* Desktop-only Interactive Prompt & Bottom Skills Dock (hidden when TouchControls are visible so nothing overlaps!) */}
      {!showTouchControls && (
        <>
          {(snap.nearChest || snap.nearPortal) && (
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-[#0b0d12]/88 border border-[#dfb45c]/60 px-4 py-1.5 text-xs font-medium text-[#f5ebd6]">
              {snap.nearPortal ? 'Pulsa [F] para cruzar el portal al siguiente nivel' : 'Pulsa [F] para abrir el cofre rúnico'}
            </div>
          )}

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto">
            <SkillButton
              hotkey="1"
              label={`Llamas Nv.${snap.flameLevel}`}
              cd={snap.skillCooldowns.ember}
              maxCd={snap.skillCooldowns.emberMax}
              accent={flameCanUpgrade ? '#ff9f43' : '#e86a2c'}
              upgradeReady={flameCanUpgrade}
              onClick={() => onSkillClick('ember')}
            />
            <SkillButton
              hotkey="2"
              label="Torbellino"
              cd={snap.skillCooldowns.whirl}
              maxCd={snap.skillCooldowns.whirlMax}
              accent="#5cb8f2"
              onClick={() => onSkillClick('whirl')}
            />
            <SkillButton
              hotkey="3"
              label="Sello Sagrado"
              cd={snap.skillCooldowns.seal}
              maxCd={snap.skillCooldowns.sealMax}
              accent="#e6be5c"
              onClick={() => onSkillClick('seal')}
            />
          </div>

          <div className="absolute bottom-4 left-4 hidden md:block text-[11px] text-[#bdb29d]/85">
            Clic/J Combo · K Tajo · Shift Esquiva · Q/E Cámara
          </div>
        </>
      )}

      {/* Compact Arena Radar (moved to bottom-center when touch controls are on so thumbs never cover it) */}
      <div
        className={`absolute flex flex-col items-center ${
          showTouchControls
            ? 'bottom-4 left-1/2 -translate-x-1/2 hidden sm:flex'
            : 'bottom-4 right-4 hidden sm:flex'
        }`}
      >
        <div className="w-20 h-20 bg-[#0b0d12]/78 border border-[#b8924d]/35 relative overflow-hidden">
          {snap.minimapEntities.map((ent, idx) => {
            const left = 50 + ent.x * 42;
            const top = 50 + ent.z * 42;
            const color =
              ent.kind === 'player'
                ? '#f7f0de'
                : ent.kind === 'boss'
                  ? '#ff6b3d'
                  : ent.kind === 'portal'
                    ? '#52f0c4'
                    : ent.kind === 'chest'
                      ? '#ffd45e'
                      : '#cc4545';
            const size = ent.kind === 'boss' ? 7 : ent.kind === 'player' ? 5.5 : 4;
            return (
              <div
                key={idx}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  width: size,
                  height: size,
                  backgroundColor: color,
                }}
              />
            );
          })}
        </div>
        <div className="mt-1 flex items-center gap-1 text-[10px] text-[#bdb29d] tracking-wider">
          <Shield className="w-3 h-3 text-[#b8924d]" />
          <span>Zona {snap.zoneIndex + 1}/3</span>
        </div>
      </div>
    </div>
  );
}

interface SkillButtonProps {
  hotkey: string;
  label: string;
  cd: number;
  maxCd: number;
  accent: string;
  upgradeReady?: boolean;
  onClick: () => void;
}

function SkillButton({ hotkey, label, cd, maxCd, accent, upgradeReady = false, onClick }: SkillButtonProps) {
  const ready = cd <= 0.05;
  const pct = ready ? 0 : Math.min(100, (cd / Math.max(0.1, maxCd)) * 100);
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-24 sm:w-28 h-12 bg-[#0b0d12]/88 border flex flex-col items-center justify-center px-1.5 overflow-hidden cursor-pointer transition-colors"
      style={{
        borderColor: ready ? accent : 'rgba(120,115,105,0.4)',
        boxShadow: upgradeReady ? '0 0 10px rgba(255, 138, 54, 0.35)' : undefined,
      }}
    >
      {!ready && (
        <div
          className="absolute inset-x-0 bottom-0 bg-[#050608]/80"
          style={{ height: `${pct}%` }}
        />
      )}
      <span className="relative z-10 text-[10px] font-mono tabular-nums text-[#d8b46d] flex items-center gap-1">
        <span>
          [{hotkey}] {!ready ? `${cd.toFixed(1)}s` : ''}
        </span>
        {upgradeReady && <span className="text-[#ff9c42] font-bold">↑</span>}
      </span>
      <span className="relative z-10 text-[11px] font-medium text-[#f2ead8] whitespace-nowrap truncate max-w-full">
        {label}
      </span>
    </button>
  );
}
