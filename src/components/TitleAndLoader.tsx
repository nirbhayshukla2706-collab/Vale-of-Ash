import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Difficulty } from '../game/types';

export interface KeyArtSlide {
  src: string;
  title: string;
  caption: string;
  tip: string;
}

const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export const HERO_TITLE_ART = assetUrl('src/assets/images/keyart_vale_hero_title_1797595501320.jpg');

export const KEY_ART_SLIDES: KeyArtSlide[] = [
  {
    src: assetUrl('src/assets/images/keyart_kaelen_warrior_1797594277308.jpg'),
    title: 'Kaelen, the Cinder-Bound',
    caption: 'Last champion of the Sun-Guard, forged to reclaim the Vale.',
    tip: 'Chain Light Attacks (J / Click) into a spinning finisher, or unleash a Heavy Slam (K) to shatter Warden shields.',
  },
  {
    src: assetUrl('src/assets/images/keyart_vale_openworld_1797594278112.jpg'),
    title: 'The Sunlit Highlands',
    caption: 'Cross emerald forests, ancient sandstone shrines, and the Citadel Ascent.',
    tip: 'Follow your Radar Minimap to find and ignite 2 Sun Shrines before storming the northern Citadel Gate.',
  },
  {
    src: assetUrl('src/assets/images/keyart_sun_shrine_1797594278140.jpg'),
    title: 'The Fallen Sun Shrines',
    caption: 'Rekindling each ancient shrine restores vitality and breaks Malakor’s seal.',
    tip: 'Block (Q) right before a strike lands to trigger a Golden Parry, staggering enemies for an Execute (E).',
  },
  {
    src: assetUrl('src/assets/images/keyart_malakor_boss_1797594277884.jpg'),
    title: 'Malakor, Sundered Regent',
    caption: 'Usurper of the Sun Crown awaiting atop the Citadel Throne.',
    tip: 'Fill your Fury gauge to unleash Cinder Wrath (R), surging attack speed and stealing vitality on every hit.',
  },
];

interface BestRecord {
  score: number;
  timeSeconds: number;
  difficulty: Difficulty;
}

interface TitleScreenProps {
  selectedDifficulty: Difficulty;
  onSelectDifficulty: (d: Difficulty) => void;
  onBeginCampaign: () => void;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  audioMuted: boolean;
  onToggleAudio: () => void;
  onUnlockAudio: () => void;
  onUiClick: () => void;
  bestRecord: BestRecord | null;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const EmberOverlayCanvas: React.FC<{ count?: number }> = ({ count = 56 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let raf = 0;
    const resize = () => {
      canvas.width = canvas.clientWidth || window.innerWidth;
      canvas.height = canvas.clientHeight || window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: -0.25 + Math.random() * 0.75,
      vy: -(0.35 + Math.random() * 1.15),
      r: 1.0 + Math.random() * 2.4,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    }));

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const e of embers) {
        e.phase += dt * 2.4;
        e.x += (e.vx + Math.sin(e.phase) * 0.35) * dt * 36;
        e.y += e.vy * dt * 42;
        if (e.y < -12) {
          e.y = canvas.height + 12;
          e.x = Math.random() * canvas.width;
        }
        if (e.x > canvas.width + 12) e.x = -12;
        if (e.x < -12) e.x = canvas.width + 12;

        const flicker = 0.65 + Math.sin(e.phase * 1.9) * 0.35;
        const a = e.alpha * flicker;
        const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 2.8);
        grad.addColorStop(0, `rgba(255, 232, 165, ${a})`);
        grad.addColorStop(0.45, `rgba(255, 138, 42, ${a * 0.7})`);
        grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 w-full h-full z-[4]"
      aria-hidden="true"
    />
  );
};

const DIFFICULTY_SUBTEXT: Record<Difficulty, string> = {
  mortal: 'Story-focused · Forgiving Shrine Timers',
  heroic: 'Balanced Mythic Challenge · Recommended',
  titan: 'Relentless Combat · Tight Shrine Timers',
};

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedDifficulty,
  onSelectDifficulty,
  onBeginCampaign,
  touchEnabled,
  onToggleTouch,
  audioMuted,
  onToggleAudio,
  onUnlockAudio,
  onUiClick,
  bestRecord,
}) => {
  const [showGuide, setShowGuide] = useState(false);

  return (
    <div
      className="absolute inset-0 z-20 overflow-hidden bg-[#0a0f18]"
      onPointerDown={onUnlockAudio}
    >
      {/* Full-Bleed God of War Style Key-Art Vista */}
      <img
        src={HERO_TITLE_ART}
        alt="Vale of Ash — Kaelen overlooking the sunlit valley and mountain citadel"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover animate-ken-burns"
      />

      {/* Atmospheric Depth Vignette & Warm Central Hearth Glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,148,54,0.14)_0%,rgba(8,11,17,0.34)_52%,rgba(5,7,11,0.88)_100%)] z-[2]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-black/82 z-[3]" />

      {/* Live 60fps Drifting Ember & Ash Particles */}
      <EmberOverlayCanvas count={62} />

      {/* Title Screen Layout: Full-Width Center-Top Title + Dead-Center Forged Play CTA + Quiet Footer */}
      <div className="relative z-10 h-full w-full flex flex-col justify-between px-4 sm:px-10 py-6 sm:py-8">
        {/* Center-Top Title Stretching Far Left to Far Right */}
        <header className="w-full text-center pt-1 sm:pt-3 select-none">
          <h1 className="w-full font-display font-bold uppercase text-[clamp(2.4rem,7.8vw,6.4rem)] tracking-[0.22em] sm:tracking-[0.32em] leading-none bg-gradient-to-b from-[#fffdf8] via-[#ffe6b3] to-[#cc8a3a] bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)]">
            Vale of Ash
          </h1>
          <div className="mt-3 flex items-center justify-center gap-4 max-w-4xl mx-auto px-4">
            <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#ffd27d]/60 to-[#ffd27d]" />
            <svg
              className="w-3.5 h-3.5 text-[#ffd27d] shrink-0"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 0L10.4 5.6L16 8L10.4 10.4L8 16L5.6 10.4L0 8L5.6 5.6L8 0Z" />
            </svg>
            <span className="font-display text-xs sm:text-sm tracking-[0.38em] uppercase text-[#ffdf99] drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] whitespace-nowrap">
              The Sundered Crown
            </span>
            <svg
              className="w-3.5 h-3.5 text-[#ffd27d] shrink-0"
              viewBox="0 0 16 16"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 0L10.4 5.6L16 8L10.4 10.4L8 16L5.6 10.4L0 8L5.6 5.6L8 0Z" />
            </svg>
            <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#ffd27d]/60 to-[#ffd27d]" />
          </div>
        </header>

        {/* Dead-Center Forged Hero Play Crest + Difficulty Selector */}
        <main className="flex-1 flex flex-col items-center justify-center gap-5">
          <div className="relative group flex items-center justify-center">
            {/* Soft Ambient Ember Halo Behind Play Crest */}
            <div className="pointer-events-none absolute -inset-4 bg-[radial-gradient(circle,rgba(245,126,38,0.42)_0%,rgba(245,126,38,0)_70%)] blur-md opacity-75 group-hover:opacity-100 transition-opacity duration-300" />

            <button
              type="button"
              onClick={onBeginCampaign}
              className="relative flex items-center gap-5 px-14 sm:px-20 py-4 text-lg sm:text-2xl font-display font-bold uppercase tracking-[0.28em] text-[#fffaf0] bg-gradient-to-b from-[#d86b24] via-[#b84617] to-[#7d240b] hover:from-[#f08434] hover:via-[#cf531d] hover:to-[#922c10] border border-[#ffd894]/80 ring-1 ring-inset ring-white/25 rounded-sm shadow-[0_18px_50px_rgba(0,0,0,0.85)] transition-all duration-200 hover:scale-[1.03] active:scale-[0.97] cursor-pointer"
            >
              <svg
                className="w-4 h-4 text-[#ffe3a3]/90 hidden sm:block"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M16 8L5 14V2L16 8Z" />
              </svg>
              <span>Play</span>
              <svg
                className="w-4 h-4 text-[#ffe3a3]/90 hidden sm:block rotate-180"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M16 8L5 14V2L16 8Z" />
              </svg>
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <div
              role="group"
              aria-label="Difficulty"
              className="inline-flex items-center gap-1 p-1 bg-black/55 backdrop-blur-md border border-[#ffd27d]/25 rounded-sm shadow-lg"
            >
              {(['mortal', 'heroic', 'titan'] as Difficulty[]).map((diff) => {
                const active = selectedDifficulty === diff;
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onSelectDifficulty(diff);
                    }}
                    className={`px-5 py-1.5 text-xs font-semibold tracking-[0.16em] uppercase rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-b from-[#e67a29] to-[#b54816] text-[#fffaf0] shadow-sm'
                        : 'text-[#dfd5c3] hover:text-white'
                    }`}
                  >
                    {diff}
                  </button>
                );
              })}
            </div>
            <div className="text-[11px] tracking-wide text-[#e5dccb]/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)]">
              {DIFFICULTY_SUBTEXT[selectedDifficulty]}
            </div>
          </div>
        </main>

        {/* Quiet Single-Line Bottom Bar */}
        <footer className="w-full max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[#f2e8d7]">
          <div className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
            {bestRecord ? (
              <span className="font-mono-num">
                Best Clear: {bestRecord.score.toLocaleString()} pts ·{' '}
                {formatTime(bestRecord.timeSeconds)} · {bestRecord.difficulty.toUpperCase()}
              </span>
            ) : (
              <span>Open-World Mythic Action Adventure</span>
            )}
          </div>

          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onToggleAudio();
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#ffd88a] transition-colors underline underline-offset-4 cursor-pointer drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] whitespace-nowrap"
            >
              {audioMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-[#ff8b78]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#ffd88a]" />
              )}
              <span>{audioMuted ? 'Music Muted' : 'Music On'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                setShowGuide(true);
              }}
              className="hover:text-[#ffd88a] transition-colors underline underline-offset-4 cursor-pointer drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] whitespace-nowrap"
            >
              Story &amp; Controls
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onToggleTouch();
              }}
              className="hover:text-[#ffd88a] transition-colors underline underline-offset-4 cursor-pointer drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] whitespace-nowrap"
            >
              Touch Controls: {touchEnabled ? 'On' : 'Off'}
            </button>
          </div>
        </footer>
      </div>

      {/* Clean Modal for Story & Controls */}
      {showGuide && (
        <div
          className="absolute inset-0 z-30 bg-black/78 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-lg bg-[#12151f] border border-[#e6be78]/35 rounded-sm p-6 text-[#ece4d6] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-bold text-[#ffd88a]">
                Chronicle &amp; Combat Guide
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-xs text-[#b8afa0] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-[#d4ccb9] leading-relaxed mb-4">
              High Regent Malakor shattered the Sun Crown and sealed the Obsidian Citadel. Explore
              the open valley, rekindle at least two Sun Shrines, break the Citadel Gate seal, and
              overthrow Malakor.
            </p>
            <div className="text-xs text-[#c7beae] space-y-1.5 leading-relaxed border-t border-white/10 pt-3">
              <div>
                <span className="font-mono-num text-[#ffd88a]">WASD / Left Stick</span> — Move across
                the valley
              </div>
              <div>
                <span className="font-mono-num text-[#ffd88a]">J / Click</span> — 3-Hit Axe Combo
              </div>
              <div>
                <span className="font-mono-num text-[#ffd88a]">K / Right-Click</span> — Heavy Slam
                (shatters Warden shields)
              </div>
              <div>
                <span className="font-mono-num text-[#ffd88a]">Q / Block</span> — Guard &amp; timed
                Golden Parry
              </div>
              <div>
                <span className="font-mono-num text-[#ffd88a]">Space</span> — Dodge Roll ·{' '}
                <span className="font-mono-num text-[#ffd88a]">R</span> — Cinder Wrath ·{' '}
                <span className="font-mono-num text-[#ffd88a]">E</span> — Ignite Shrine / Execute
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface GtaLoadingScreenProps {
  onComplete: () => void;
}

export const GtaLoadingScreen: React.FC<GtaLoadingScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const totalMs = 3400;
    const interval = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(interval);
        onComplete();
      }
    }, 36);

    const slideTimer = window.setInterval(() => {
      setSlideIdx((p) => (p + 1) % KEY_ART_SLIDES.length);
    }, 1500);

    return () => {
      window.clearInterval(interval);
      window.clearInterval(slideTimer);
    };
  }, [onComplete]);

  const slide = KEY_ART_SLIDES[slideIdx];
  const stageLabel =
    progress < 34
      ? 'Awakening the Vale of Ash'
      : progress < 72
        ? 'Summoning Shrines & Valley Wildlife'
        : 'Entering Story Prologue';

  return (
    <div className="absolute inset-0 z-30 overflow-hidden bg-[#090d14] select-none">
      {/* GTA V / God of War Parallax Key-Art Slideshow */}
      {KEY_ART_SLIDES.map((s, idx) => (
        <img
          key={s.src}
          src={s.src}
          alt={s.title}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
            idx === slideIdx ? 'opacity-100 animate-ken-burns' : 'opacity-0'
          }`}
        />
      ))}

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.08)_0%,rgba(6,8,12,0.78)_100%)] z-[2]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-black/75 z-[3]" />

      {/* Live Ember Particles */}
      <EmberOverlayCanvas count={48} />

      {/* Widescreen Cinema Letterbox Accents */}
      <div className="pointer-events-none absolute top-0 inset-x-0 h-3 bg-black/90 border-b border-[#e6be78]/20 z-10" />
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-3 bg-black/90 border-t border-[#e6be78]/20 z-10" />

      {/* Top Left Engraved Title + Bottom Tactical Vignette & Suspense Bar */}
      <div className="relative z-10 h-full flex flex-col justify-between p-8 sm:p-14 max-w-[1380px] mx-auto">
        <header className="flex items-start justify-between gap-4">
          <div>
            <div className="font-display text-3xl sm:text-5xl font-bold tracking-[0.22em] uppercase bg-gradient-to-b from-[#fffaf0] via-[#ffe2a6] to-[#cc8a3a] bg-clip-text text-transparent drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]">
              Vale of Ash
            </div>
            <div className="text-xs tracking-[0.3em] uppercase text-[#ffd88a] mt-1.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              The Sundered Crown · Loading Valley
            </div>
          </div>

          {/* Rotating Nordic Sun Crest */}
          <svg
            className="w-10 h-10 text-[#ffd27d]/85 animate-spin shrink-0"
            style={{ animationDuration: '9s' }}
            viewBox="0 0 40 40"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="20" cy="20" r="16" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 3" />
            <circle cx="20" cy="20" r="9" stroke="currentColor" strokeWidth="1.2" />
            <path d="M20 2V8M20 32V38M2 20H8M32 20H38" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </header>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-t border-[#e6be78]/20 pt-6">
          <div className="max-w-xl">
            <div className="text-[11px] uppercase tracking-[0.24em] text-[#cfbfa3]">
              {slide.caption}
            </div>
            <div className="font-display text-lg font-semibold text-[#ffd88a] mt-1">
              {slide.title}
            </div>
            <div className="mt-1.5 text-sm text-[#ede6da] leading-relaxed">{slide.tip}</div>
          </div>

          <div className="w-full sm:w-88 flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#e2dacb] tracking-wide">{stageLabel}</span>
              <span className="font-mono-num font-semibold text-[#ffba5c]">
                {Math.round(progress)}%
              </span>
            </div>
            <div className="relative w-full h-2.5 bg-[#161b26] border border-[#e6be78]/25 rounded-sm overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#bd4717] via-[#f08428] to-[#ffe18c] transition-[width] duration-75"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
