import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpFromDot,
  Flame,
  Hand,
  Heart,
  RefreshCw,
  Shield,
  Sword,
  Wind,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  snap: HudSnapshot;
  onMoveChange: (x: number, y: number) => void;
  onAttack: (kind: 'light' | 'heavy') => void;
  onJump: () => void;
  onDodge: () => void;
  onSkill: (which: 'ember' | 'whirl' | 'seal') => void;
  onInteract: () => void;
}

export function TouchControls({
  snap,
  onMoveChange,
  onAttack,
  onJump,
  onDodge,
  onSkill,
  onInteract,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = maxR > 0 ? dx / maxR : 0;
    const ny = maxR > 0 ? -dy / maxR : 0; // +1 is forward/up
    setKnob({ x: dx, y: dy, active: true });
    onMoveChange(nx, ny);
  };

  const resetStick = () => {
    activePointerRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onMoveChange(0, 0);
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (activePointerRef.current !== null) return;
    activePointerRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePadPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetStick();
  };

  const petrified = snap.petrifyTimer > 0;
  const cd = snap.skillCooldowns;
  const flameCanUpgrade =
    snap.flameLevel < 10 && snap.flameUpgradeCost > 0 && snap.magicXp >= snap.flameUpgradeCost;

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-between safe-pb safe-px pb-4 sm:pb-6 pointer-events-none">
      {/* LEFT THUMB ZONE: Virtual Joystick + Directional Arrows Hybrid */}
      <div className="pointer-events-auto touch-none-pad flex flex-col items-center">
        <div
          ref={padRef}
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerEnd}
          onPointerCancel={handlePadPointerEnd}
          aria-label="Control de movimiento"
          className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-[#0b0d12]/62 border-2 border-[#c49c56]/45 flex items-center justify-center shadow-[0_6px_22px_rgba(0,0,0,0.55)]"
        >
          {/* Subtle cross guides */}
          <div className="absolute inset-x-5 top-1/2 -translate-y-1/2 h-px bg-[#c49c56]/20 pointer-events-none" />
          <div className="absolute inset-y-5 left-1/2 -translate-x-1/2 w-px bg-[#c49c56]/20 pointer-events-none" />

          {/* Directional Arrow Chevrons */}
          <ArrowUp
            className={`absolute top-2.5 left-1/2 -translate-x-1/2 w-5 h-5 pointer-events-none transition-colors ${
              knob.y < -12 ? 'text-[#f5d592]' : 'text-[#c49c56]/75'
            }`}
          />
          <ArrowDown
            className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 w-5 h-5 pointer-events-none transition-colors ${
              knob.y > 12 ? 'text-[#f5d592]' : 'text-[#c49c56]/75'
            }`}
          />
          <ArrowLeft
            className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none transition-colors ${
              knob.x < -12 ? 'text-[#f5d592]' : 'text-[#c49c56]/75'
            }`}
          />
          <ArrowRight
            className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none transition-colors ${
              knob.x > 12 ? 'text-[#f5d592]' : 'text-[#c49c56]/75'
            }`}
          />

          {/* Movable Thumb Knob */}
          <div
            className="w-14 h-14 rounded-full border-2 flex items-center justify-center pointer-events-none"
            style={{
              transform: `translate(${knob.x}px, ${knob.y}px)`,
              backgroundColor: knob.active ? 'rgba(212, 164, 78, 0.38)' : 'rgba(24, 27, 36, 0.85)',
              borderColor: knob.active ? '#f5d592' : 'rgba(196, 156, 86, 0.72)',
            }}
          >
            <div className="w-4 h-4 rounded-full bg-[#e6be72]/75" />
          </div>
        </div>
      </div>

      {/* RIGHT THUMB ZONE: Skills Arc + Combat Action Cluster */}
      <div className="pointer-events-auto touch-none-pad flex flex-col items-end gap-2.5">
        {/* Contextual Interact button when near Chest or Portal */}
        {(snap.nearChest || snap.nearPortal) && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onInteract();
            }}
            className="flex items-center gap-2 px-4 py-2.5 min-h-[46px] rounded-full bg-[#c99846] text-[#14100a] border-2 border-[#f7dfa6] text-xs font-bold tracking-wide shadow-[0_4px_16px_rgba(0,0,0,0.65)] active:scale-95 transition-transform"
          >
            <Hand className="w-4 h-4" />
            <span>{snap.nearPortal ? 'Portal' : 'Abrir cofre'}</span>
          </button>
        )}

        {/* Row of 3 Active Skills */}
        <div className="flex items-center gap-2">
          <RoundActionBtn
            size={48}
            label="Llamas"
            badge={`Nv.${snap.flameLevel}`}
            accent={flameCanUpgrade ? '#ff9f43' : '#ff7b24'}
            cd={cd.ember}
            maxCd={cd.emberMax}
            upgradeReady={flameCanUpgrade}
            onPress={() => onSkill('ember')}
            icon={<Flame className="w-5 h-5 text-[#ff9357]" />}
          />
          <RoundActionBtn
            size={48}
            label="Giro"
            accent="#5cb8f2"
            cd={cd.whirl}
            maxCd={cd.whirlMax}
            onPress={() => onSkill('whirl')}
            icon={<RefreshCw className="w-5 h-5 text-[#88ceff]" />}
          />
          <RoundActionBtn
            size={48}
            label="Sello"
            accent="#e6be5c"
            cd={cd.seal}
            maxCd={cd.sealMax}
            highlight={petrified}
            onPress={() => onSkill('seal')}
            icon={<Heart className="w-5 h-5 text-[#f5d57e]" />}
          />
        </div>

        {/* Bottom Combat Cluster: Dodge, Heavy, Jump, Main Attack */}
        <div className="flex items-end gap-2.5">
          <div className="flex flex-col gap-2">
            <RoundActionBtn
              size={50}
              label="Esquiva"
              accent="#7cc47a"
              onPress={onDodge}
              icon={<Wind className="w-5 h-5 text-[#a4e3a2]" />}
            />
            <RoundActionBtn
              size={50}
              label="Tajo"
              accent="#f0a848"
              cd={cd.heavy}
              maxCd={cd.heavyMax}
              onPress={() => onAttack('heavy')}
              icon={<Shield className="w-5 h-5 text-[#f2be6b]" />}
            />
          </div>

          <div className="flex flex-col items-center gap-2">
            <RoundActionBtn
              size={52}
              label={petrified ? 'Romper' : 'Saltar'}
              accent={petrified ? '#5ef2bd' : '#d8c8a2'}
              highlight={petrified}
              onPress={onJump}
              icon={<ArrowUpFromDot className="w-5 h-5 text-[#f2ead8]" />}
            />

            {/* Primary Big Attack / Combo Button */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onAttack('light');
              }}
              aria-label="Atacar"
              className="w-[74px] h-[74px] rounded-full border-2 flex flex-col items-center justify-center shadow-[0_8px_22px_rgba(0,0,0,0.72)] active:scale-92 transition-transform"
              style={{
                backgroundColor: petrified ? 'rgba(42, 92, 76, 0.88)' : 'rgba(138, 36, 30, 0.86)',
                borderColor: petrified ? '#7bf5c8' : '#f2c872',
              }}
            >
              <Sword className="w-7 h-7 text-[#f8f0dc]" />
              <span className="text-[10px] font-semibold tracking-wider text-[#f8f0dc] mt-0.5">
                {petrified ? 'LIBERAR' : 'ATACAR'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RoundActionBtnProps {
  size: number;
  label: string;
  accent: string;
  icon: React.ReactNode;
  cd?: number;
  maxCd?: number;
  highlight?: boolean;
  upgradeReady?: boolean;
  badge?: string;
  onPress: () => void;
}

function RoundActionBtn({
  size,
  label,
  accent,
  icon,
  cd = 0,
  maxCd = 1,
  highlight = false,
  upgradeReady = false,
  badge,
  onPress,
}: RoundActionBtnProps) {
  const ready = cd <= 0.05;
  const pct = ready ? 0 : Math.min(100, (cd / Math.max(0.1, maxCd)) * 100);

  return (
    <div className="relative">
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onPress();
        }}
        aria-label={label}
        className="relative rounded-full overflow-hidden flex flex-col items-center justify-center border-2 active:scale-92 transition-transform shadow-[0_4px_14px_rgba(0,0,0,0.62)]"
        style={{
          width: size,
          height: size,
          backgroundColor: highlight
            ? 'rgba(54, 108, 86, 0.88)'
            : upgradeReady
              ? 'rgba(56, 26, 12, 0.86)'
              : 'rgba(11, 13, 18, 0.78)',
          borderColor: ready ? accent : 'rgba(120, 115, 105, 0.45)',
        }}
      >
        {!ready && (
          <div
            className="absolute inset-x-0 bottom-0 bg-[#050608]/82 pointer-events-none"
            style={{ height: `${pct}%` }}
          />
        )}
        <div className="relative z-10 pointer-events-none flex flex-col items-center justify-center">
          {ready ? (
            icon
          ) : (
            <span className="text-[11px] font-mono font-bold tabular-nums text-[#f2e8d2]">
              {cd.toFixed(0)}s
            </span>
          )}
        </div>
        {ready && (
          <span className="relative z-10 text-[9px] font-medium text-[#e6dcc6] leading-none mt-0.5 pointer-events-none">
            {label}
          </span>
        )}
      </button>
      {badge && (
        <span
          className="absolute -top-1 -right-1 pointer-events-none px-1 py-0.5 text-[8px] font-mono font-bold leading-none border"
          style={{
            backgroundColor: upgradeReady ? '#e66f24' : '#18120e',
            borderColor: upgradeReady ? '#ffd075' : 'rgba(255, 147, 69, 0.6)',
            color: upgradeReady ? '#1a0d05' : '#ffc46b',
          }}
        >
          {upgradeReady ? `${badge}↑` : badge}
        </span>
      )}
    </div>
  );
}
