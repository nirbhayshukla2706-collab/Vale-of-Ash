import React from 'react';
import { MinimapMarker } from '../game/types';

interface RadarMinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  regionName: string;
  markers: MinimapMarker[];
}

export const RadarMinimap: React.FC<RadarMinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  regionName,
  markers,
}) => {
  const mapRadiusPx = 64;
  const worldScale = 0.42; // shows ~150m radius around Kaelen

  return (
    <div className="pointer-events-none flex flex-col items-start gap-1.5">
      <div className="relative w-32 h-32 rounded-full bg-[#0c0a0e]/90 border border-[#d6b37c]/35 overflow-hidden">
        {/* Subtle cardinal crosshairs */}
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/10" />
        <div className="absolute inset-4 rounded-full border border-white/10" />

        {/* World Markers */}
        {markers.map((m, i) => {
          const dx = (m.x - playerX) * worldScale;
          const dz = (m.z - playerZ) * worldScale;
          const dist = Math.hypot(dx, dz);
          const clampedDist = Math.min(dist, mapRadiusPx - 8);
          const ang = Math.atan2(dz, dx);
          const px = mapRadiusPx + Math.cos(ang) * clampedDist;
          const py = mapRadiusPx + Math.sin(ang) * clampedDist;

          const sizeClass =
            m.kind === 'boss'
              ? 'w-3 h-3 bg-[#ff3b24] border border-[#ffd89b]'
              : m.kind === 'shrine_unlit'
                ? 'w-2.5 h-2.5 bg-[#ffb84d]'
                : m.kind === 'shrine_lit'
                  ? 'w-2 h-2 bg-[#7ce88c]'
                  : m.kind === 'gate'
                    ? 'w-2.5 h-2.5 bg-[#ff7e2e]'
                    : 'w-1.5 h-1.5 bg-[#e84b3c]';

          return (
            <div
              key={`${m.kind}-${i}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${sizeClass}`}
              style={{ left: `${px}px`, top: `${py}px` }}
            />
          );
        })}

        {/* Player Direction Arrow at Center */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0 h-0"
          style={{
            transform: `translate(-50%, -50%) rotate(${-playerYaw}rad)`,
            borderLeft: '5px solid transparent',
            borderRight: '5px solid transparent',
            borderBottom: '11px solid #f4efe6',
          }}
        />
        <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-mono-num text-[#d6b37c]">
          N
        </span>
      </div>

      <div className="bg-[#0c0a0e]/88 border border-white/10 rounded px-2.5 py-1 text-[11px] font-medium text-[#e5dccf] max-w-[180px] truncate">
        {regionName}
      </div>
    </div>
  );
};
