import React, { useRef, useState } from 'react';
import { Flame, Shield, Sparkles, Swords } from 'lucide-react';

interface TouchGamepadProps {
  wrathReady: boolean;
  onMove: (nx: number, ny: number) => void;
  onLookDrag: (dx: number, dy: number) => void;
  onAction: (kind: 'light' | 'heavy' | 'dodge' | 'block' | 'wrath') => void;
}

export const TouchGamepad: React.FC<TouchGamepadProps> = ({
  wrathReady,
  onMove,
  onLookDrag,
  onAction,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const maxRadius = 42;

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    stickCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updateStick = (cx: number, cy: number) => {
    const dx = cx - stickCenter.current.x;
    const dy = cy - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const ang = Math.atan2(dy, dx);
    const ox = dist > 0 ? Math.cos(ang) * clamped : 0;
    const oy = dist > 0 ? Math.sin(ang) * clamped : 0;
    setKnobOffset({ x: ox, y: oy });
    onMove(ox / maxRadius, oy / maxRadius);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onLookDrag(dx * 1.35, dy * 1.35);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
    }
  };

  return (
    <>
      {/* Transparent Camera Swipe Pad (Right Half Upper Viewport) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="absolute right-0 top-16 bottom-56 left-1/2 z-10 touch-none"
        aria-label="Swipe to rotate camera"
      />

      {/* Left Virtual Analog Thumbstick */}
      <div
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="absolute left-6 bottom-8 z-20 w-32 h-32 rounded-full bg-[#0e0c10]/70 border-2 border-[#d6b37c]/35 touch-none flex items-center justify-center"
        aria-label="Movement thumbstick"
      >
        <div
          className="w-12 h-12 rounded-full bg-[#c95322]/90 border border-[#ffd8a8]/60 pointer-events-none"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right Ergonomic Combat Action Buttons */}
      <div className="absolute right-6 bottom-7 z-20 flex items-end gap-3 touch-none">
        <div className="flex flex-col gap-3 items-end">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('block');
            }}
            className="w-14 h-14 rounded-full bg-[#18151d]/90 active:bg-[#2a2333] border border-[#e2b46b]/45 flex flex-col items-center justify-center text-[#f4efe6] cursor-pointer"
          >
            <Shield className="w-5 h-5 text-[#e2b46b]" />
            <span className="text-[10px] font-medium mt-0.5">Parry</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('dodge');
            }}
            className="w-14 h-14 rounded-full bg-[#18151d]/90 active:bg-[#2a2333] border border-white/25 flex flex-col items-center justify-center text-[#f4efe6] cursor-pointer"
          >
            <span className="text-xs font-semibold">Dodge</span>
          </button>
        </div>

        <div className="flex flex-col gap-3 items-center">
          <button
            type="button"
            disabled={!wrathReady}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (wrathReady) onAction('wrath');
            }}
            className={`w-14 h-14 rounded-full border flex flex-col items-center justify-center ${
              wrathReady
                ? 'bg-[#8f3814]/95 active:bg-[#b5481b] border-[#ffae47] text-[#fff6e8]'
                : 'bg-[#141118]/75 border-white/10 text-[#6d665e]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span className="text-[10px] font-medium mt-0.5">Wrath</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onAction('heavy');
            }}
            className="w-16 h-16 rounded-full bg-[#522319]/90 active:bg-[#753123] border border-[#ff7a3b]/55 flex flex-col items-center justify-center text-[#f4efe6] cursor-pointer"
          >
            <Flame className="w-5 h-5 text-[#ff873d]" />
            <span className="text-[10px] font-semibold mt-0.5">Slam</span>
          </button>
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onAction('light');
          }}
          className="w-20 h-20 rounded-full bg-[#c95322]/92 active:bg-[#e5632c] border-2 border-[#ffba73]/70 flex flex-col items-center justify-center text-[#fff8ee] cursor-pointer"
        >
          <Swords className="w-6 h-6" />
          <span className="text-xs font-semibold mt-1">Slash</span>
        </button>
      </div>
    </>
  );
};
