/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { RpgModals } from './components/RpgModals';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { CoronaGameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CoronaGameEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  // Enabled by default so mobile & preview players immediately get on-screen controls; toggleable in HUD
  const [showTouchControls, setShowTouchControls] = useState(true);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new CoronaGameEngine(container, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const hasProgress = Boolean(
    snap && (snap.level > 1 || snap.souls > 30 || snap.defeatedBosses.length > 0 || snap.zoneIndex > 0),
  );

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b0d12]">
      {/* Isolated WebGL canvas host so React HUD updates never tear down the 3D scene */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none-pad" />

      {snap && snap.mode === 'title' && (
        <TitleScreen
          hasProgress={hasProgress}
          level={snap.level}
          zoneName={snap.zoneName}
          muted={snap.muted}
          onStart={() => engineRef.current?.startGame()}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {snap && snap.mode !== 'title' && (
        <GameHud
          snap={snap}
          showTouchControls={showTouchControls}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onPause={() => engineRef.current?.setMode('paused')}
          onOpenSkills={() => engineRef.current?.setMode('skills')}
          onOpenForge={() => engineRef.current?.setMode('forge')}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSkillClick={(w) => engineRef.current?.triggerSkill(w)}
        />
      )}

      {snap && snap.mode === 'playing' && showTouchControls && (
        <TouchControls
          snap={snap}
          onMoveChange={(x, y) => engineRef.current?.setVirtualMove(x, y)}
          onAttack={(kind) => engineRef.current?.triggerAttack(kind)}
          onJump={() => engineRef.current?.triggerJump()}
          onDodge={() => engineRef.current?.triggerDodge()}
          onSkill={(which) => engineRef.current?.triggerSkill(which)}
          onInteract={() => engineRef.current?.triggerInteract()}
        />
      )}

      {snap && (
        <RpgModals
          snap={snap}
          onResume={() => engineRef.current?.setMode('playing')}
          onRestartZone={() => engineRef.current?.restartZone()}
          onRestartCampaign={() => engineRef.current?.restartCampaign()}
          onSelectZone={(idx) => engineRef.current?.selectZone(idx)}
          onNextZone={() => engineRef.current?.advanceNextZone()}
          onUnlockSkill={(skill) => engineRef.current?.unlockSkill(skill)}
          onUpgradeEquipment={(slot) => engineRef.current?.upgradeEquipment(slot)}
          onUpgradeFlame={() => engineRef.current?.upgradeFlameMagic()}
          onOpenSkills={() => engineRef.current?.setMode('skills')}
          onOpenForge={() => engineRef.current?.setMode('forge')}
        />
      )}
    </div>
  );
}
