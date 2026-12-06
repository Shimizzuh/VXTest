import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Hand, Smile, Swords } from 'lucide-react';
import { ClientPackets } from '@vxaos/protocol';
import { NetworkClient } from '../../network/networkClient';
import { useGameStore } from '../../state/gameStore';

function angleToVxaDir(dx: number, dy: number): number {
  const dist = Math.hypot(dx, dy);
  if (dist < 12) return 0;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI; // -180..180 (0 = right, 90 = down)
  if (deg >= -22.5 && deg < 22.5) return 6;        // Right
  if (deg >= 22.5 && deg < 67.5) return 3;         // Down-Right
  if (deg >= 67.5 && deg < 112.5) return 2;        // Down
  if (deg >= 112.5 && deg < 157.5) return 1;       // Down-Left
  if (deg >= 157.5 || deg < -157.5) return 4;      // Left
  if (deg >= -157.5 && deg < -112.5) return 7;     // Up-Left
  if (deg >= -112.5 && deg < -67.5) return 8;      // Up
  return 9;                                        // Up-Right
}

export const MobileControls: React.FC = () => {
  const touchPref = useGameStore((s) => s.settings.touchControls);
  const setVirtualDir = useGameStore((s) => s.setVirtualDir);

  const [isCoarseDevice, setIsCoarseDevice] = useState(false);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showBalloonWheel, setShowBalloonWheel] = useState(false);
  const baseCenterRef = useRef<{ cx: number; cy: number } | null>(null);
  const attackHoldRef = useRef<number | null>(null);

  useEffect(() => {
    const check = () => {
      const coarse =
        window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        window.innerWidth < 860;
      setIsCoarseDevice(coarse);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const visible =
    touchPref === 'on' || (touchPref === 'auto' && isCoarseDevice);

  if (!visible) return null;

  const maxRadius = 42;

  const onStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    baseCenterRef.current = { cx, cy };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.min(maxRadius, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    setKnobPos({ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist });
    setVirtualDir(angleToVxaDir(dx, dy));
  };

  const onStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!baseCenterRef.current) return;
    const dx = e.clientX - baseCenterRef.current.cx;
    const dy = e.clientY - baseCenterRef.current.cy;
    const dist = Math.min(maxRadius, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    setKnobPos({ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist });
    setVirtualDir(angleToVxaDir(dx, dy));
  };

  const onStickUp = () => {
    baseCenterRef.current = null;
    setKnobPos({ x: 0, y: 0 });
    setVirtualDir(0);
  };

  const startAttackHold = () => {
    NetworkClient.tryAttackOrInteract();
    if (attackHoldRef.current) window.clearInterval(attackHoldRef.current);
    attackHoldRef.current = window.setInterval(() => {
      NetworkClient.tryAttackOrInteract();
    }, 220);
  };

  const stopAttackHold = () => {
    if (attackHoldRef.current) {
      window.clearInterval(attackHoldRef.current);
      attackHoldRef.current = null;
    }
  };

  return (
    <>
      {/* Left 8-Direction Thumbstick */}
      <div
        onPointerDown={onStickDown}
        onPointerMove={onStickMove}
        onPointerUp={onStickUp}
        onPointerCancel={onStickUp}
        className="fixed bottom-16 left-5 z-30 w-28 h-28 rounded-full bg-slate-950/65 border-2 border-amber-400/45 shadow-[0_0_24px_rgba(0,0,0,0.65)] flex items-center justify-center touch-none"
      >
        <div className="w-12 h-12 rounded-full border border-amber-300/20 pointer-events-none" />
        <div
          style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
          className="absolute w-12 h-12 rounded-full bg-gradient-to-b from-amber-300 to-amber-600 border-2 border-amber-100 shadow-lg pointer-events-none"
        />
      </div>

      {/* Right Ergonomic Action Wheel */}
      <div className="fixed bottom-16 right-5 z-30 flex items-end gap-2.5 touch-none">
        <div className="flex flex-col gap-2">
          {/* Balloon Emotes Quick Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowBalloonWheel((v) => !v)}
              className="w-11 h-11 rounded-full rpg-window flex items-center justify-center border-amber-400/50 active:scale-95"
            >
              <Smile className="w-5 h-5 text-amber-300" />
            </button>
            {showBalloonWheel && (
              <div className="absolute bottom-13 right-0 rpg-window p-2 grid grid-cols-5 gap-1 w-44">
                {['!', '?', '♪', '♥', '💢', '💧', '🌀', '…', '💡', '💤'].map((sym, i) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      NetworkClient.sendRaw(ClientPackets.balloon(i + 1));
                      setShowBalloonWheel(false);
                    }}
                    className="rpg-slot h-8 text-xs font-bold"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Nearest Target (Tab equivalent) */}
          <button
            type="button"
            onClick={() => NetworkClient.selectNearestEnemy()}
            title="Alvo Próximo"
            className="w-12 h-12 rounded-full rpg-window flex items-center justify-center border-sky-400/60 active:scale-95"
          >
            <Crosshair className="w-5 h-5 text-sky-300" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          {/* Pickup Drop (Space equivalent) */}
          <button
            type="button"
            onClick={() => NetworkClient.pickupDropAtFeet()}
            title="Pegar Drop"
            className="w-12 h-12 rounded-full rpg-window flex items-center justify-center border-emerald-400/60 active:scale-95"
          >
            <Hand className="w-5 h-5 text-emerald-300" />
          </button>

          {/* Primary Attack / Interact Button (Ctrl equivalent) */}
          <button
            type="button"
            onPointerDown={startAttackHold}
            onPointerUp={stopAttackHold}
            onPointerCancel={stopAttackHold}
            onPointerLeave={stopAttackHold}
            className="w-16 h-16 rounded-full bg-gradient-to-b from-rose-500 to-red-800 border-2 border-amber-300 shadow-[0_0_20px_rgba(239,68,68,0.5)] flex items-center justify-center active:scale-95"
          >
            <Swords className="w-7 h-7 text-amber-100" />
          </button>
        </div>
      </div>
    </>
  );
};
