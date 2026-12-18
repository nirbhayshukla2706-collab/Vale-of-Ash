import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RadarMinimap } from './components/RadarMinimap';
import { GtaLoadingScreen, TitleScreen } from './components/TitleAndLoader';
import { TouchGamepad } from './components/TouchGamepad';
import { ValeGameEngine } from './game/engine';
import { Difficulty, HudSnapshot } from './game/types';

interface BestRecord {
  score: number;
  timeSeconds: number;
  difficulty: Difficulty;
}

const BEST_RECORD_KEY = 'vale_of_ash_best_v1';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  difficulty: 'heroic',
  hp: 120,
  maxHp: 120,
  fury: 30,
  maxFury: 100,
  wrathActive: false,
  wrathRemaining: 0,
  comboCount: 0,
  comboTimer: 0,
  score: 0,
  kills: 0,
  parries: 0,
  elapsedSeconds: 0,
  actIndex: 1,
  actTitle: 'Act I · Rekindle the Vale',
  regionName: 'Memorial Pyre',
  objective: 'Explore the Valley & ignite Sun Shrines (0/2 required)',
  missionTimeLeft: 150,
  defeatTitle: null,
  defeatReason: null,
  shrinesLit: 0,
  shrinesTotal: 3,
  loreBanner: null,
  boss: null,
  interactPrompt: null,
  cutscene: null,
  playerX: 0,
  playerZ: 73,
  playerYaw: 0,
  minimapMarkers: [],
  audioMuted: false,
  shadowsEnabled: true,
  parryFlash: 0,
  damageFlash: 0,
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ValeGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('heroic');
  const [dockOpen, setDockOpen] = useState(true);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  const [bestRecord, setBestRecord] = useState<BestRecord | null>(() => {
    try {
      const raw = localStorage.getItem(BEST_RECORD_KEY);
      return raw ? (JSON.parse(raw) as BestRecord) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new ValeGameEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.phase === 'victory') {
      const isBetter =
        !bestRecord ||
        hud.score > bestRecord.score ||
        (hud.score === bestRecord.score && hud.elapsedSeconds < bestRecord.timeSeconds);
      if (isBetter) {
        const next: BestRecord = {
          score: hud.score,
          timeSeconds: Math.round(hud.elapsedSeconds),
          difficulty: hud.difficulty,
        };
        setBestRecord(next);
        try {
          localStorage.setItem(BEST_RECORD_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
      }
    }
  }, [hud.phase, hud.score, hud.elapsedSeconds, hud.difficulty, bestRecord]);

  const handleLoadingDone = useCallback(() => {
    engineRef.current?.finishLoadingToCutscene();
  }, []);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const furyPct = Math.max(0, Math.min(100, (hud.fury / hud.maxFury) * 100));
  const wrathReady = hud.fury >= hud.maxFury && !hud.wrathActive;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0a0d] text-[#f4efe6]">
      {/* Isolated WebGL Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Screen-edge combat feedback tints */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: `inset 0 0 110px rgba(195, 34, 24, ${hud.damageFlash * 0.65})`,
          }}
        />
      )}
      {hud.parryFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: `inset 0 0 90px rgba(245, 194, 78, ${hud.parryFlash * 0.55})`,
          }}
        />
      )}

      {/* Title Screen */}
      {hud.phase === 'title' && (
        <TitleScreen
          selectedDifficulty={selectedDifficulty}
          onSelectDifficulty={setSelectedDifficulty}
          onBeginCampaign={() => engineRef.current?.prepareCampaign(selectedDifficulty)}
          touchEnabled={touchEnabled}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          audioMuted={hud.audioMuted}
          onToggleAudio={() => engineRef.current?.toggleMute()}
          onUnlockAudio={() => engineRef.current?.unlockAudio()}
          onUiClick={() => engineRef.current?.playUiClick()}
          bestRecord={bestRecord}
        />
      )}

      {/* GTA V / God of War Style Key-Art Loading Sequence */}
      {hud.phase === 'loading' && <GtaLoadingScreen onComplete={handleLoadingDone} />}

      {/* Real-Time 3D Opening Story Cutscene Overlay */}
      {hud.phase === 'cutscene' && hud.cutscene && (
        <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between">
          {/* Top Cinema Bar */}
          <div className="h-[11vh] min-h-[56px] bg-[#060508] border-b border-white/10 flex items-center justify-between px-6 sm:px-10 pointer-events-auto">
            <span className="font-display text-xs sm:text-sm tracking-wider text-[#e2b46b]">
              Prologue · The Sundered Crown
            </span>
            <button
              type="button"
              onClick={() => engineRef.current?.skipCutscene()}
              className="px-4 py-1.5 text-xs font-medium bg-[#18151d] hover:bg-[#26202c] border border-white/15 rounded text-[#f4efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Skip Cutscene (Space)
            </button>
          </div>

          {/* Bottom Cinema Bar + Dialogue Subtitles */}
          <div className="min-h-[15vh] bg-[#060508] border-t border-white/10 px-6 sm:px-12 py-5 flex flex-col items-center justify-center text-center pointer-events-auto">
            <div className="text-xs font-semibold text-[#e2b46b] mb-1">
              {hud.cutscene.speaker}
            </div>
            <p className="font-display text-base sm:text-lg text-[#f4efe6] max-w-2xl leading-relaxed">
              “{hud.cutscene.subtitle}”
            </p>
            <div className="mt-3 flex items-center gap-2">
              {Array.from({ length: hud.cutscene.totalShots }).map((_, i) => (
                <span
                  key={i}
                  className={`h-1 rounded-sm transition-colors ${
                    i === hud.cutscene?.shotIndex ? 'w-7 bg-[#ff9a3c]' : 'w-3 bg-white/25'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active Open-World Gameplay HUD */}
      {(hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'victory' || hud.phase === 'defeat') && (
        <>
          {/* Top-Left: Vitals, Objective & Open-World Radar Minimap */}
          <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-2.5 max-w-[330px]">
            <div className="bg-[#0e0c10]/90 border border-[#d6b37c]/20 rounded-md px-3.5 py-2.5">
              <div className="flex items-baseline justify-between gap-4 mb-1.5">
                <span className="font-display text-sm font-semibold text-[#f4efe6]">Kaelen</span>
                <span className="font-mono-num text-xs text-[#c7bca9]">
                  {Math.ceil(hud.hp)} / {hud.maxHp} HP
                </span>
              </div>

              <div className="w-full h-2.5 bg-[#201c24] rounded-sm overflow-hidden mb-2">
                <div
                  className="h-full bg-[#c9342b] transition-[width] duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-4 mb-1">
                <span className="text-[11px] font-medium text-[#d6b37c]">
                  {hud.wrathActive
                    ? `Cinder Wrath · ${hud.wrathRemaining.toFixed(1)}s`
                    : wrathReady
                      ? 'Cinder Wrath Ready · Press R'
                      : 'Fury'}
                </span>
                <span className="font-mono-num text-[11px] text-[#c7bca9]">
                  {Math.floor(hud.fury)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#201c24] rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    hud.wrathActive || wrathReady ? 'bg-[#ff9a2e]' : 'bg-[#b3742c]'
                  }`}
                  style={{
                    width: `${hud.wrathActive ? (hud.wrathRemaining / 8.5) * 100 : furyPct}%`,
                  }}
                />
              </div>
            </div>

            <div className="bg-[#0e0c10]/86 border border-white/10 rounded-md px-3.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#e2b46b]">{hud.actTitle}</div>
                {hud.missionTimeLeft !== null && (
                  <span
                    className={`font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                      hud.missionTimeLeft <= 25
                        ? 'border-[#ef4433]/65 bg-[#2d1111]/90 text-[#ff7366]'
                        : 'border-[#d6b37c]/30 bg-[#1a151b]/90 text-[#e2b46b]'
                    }`}
                  >
                    Timer {formatTime(Math.max(0, Math.ceil(hud.missionTimeLeft)))}
                  </span>
                )}
              </div>
              <div className="text-xs text-[#dcd5c9] mt-1 leading-snug">{hud.objective}</div>
              <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#9b9286] font-mono-num">
                <span>Shrines {hud.shrinesLit}/{hud.shrinesTotal}</span>
                <span aria-hidden="true">·</span>
                <span>{hud.score.toLocaleString()} pts</span>
                <span aria-hidden="true">·</span>
                <span>{formatTime(hud.elapsedSeconds)}</span>
              </div>
            </div>

            {/* Circular Open-World Radar Minimap */}
            <div className="hidden sm:block">
              <RadarMinimap
                playerX={hud.playerX}
                playerZ={hud.playerZ}
                playerYaw={hud.playerYaw}
                regionName={hud.regionName}
                markers={hud.minimapMarkers}
              />
            </div>
          </div>

          {/* Top-Center: Boss Health Bar */}
          {hud.boss && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 w-[min(450px,52vw)]">
              <div className="bg-[#0e0c10]/92 border border-[#d6b37c]/30 rounded-md px-5 py-3">
                <div className="flex items-baseline justify-between gap-4 mb-1.5">
                  <div>
                    <span className="font-display text-base font-bold text-[#f4efe6]">
                      {hud.boss.name}
                    </span>
                    <span className="ml-2 text-xs text-[#c7bca9]">{hud.boss.title}</span>
                  </div>
                  <span className="font-mono-num text-xs text-[#e2b46b]">
                    Phase {hud.boss.phase} · {Math.ceil(hud.boss.hp)} / {hud.boss.maxHp}
                  </span>
                </div>
                <div className="w-full h-3 bg-[#1d1820] rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-[#d93f2b] transition-[width] duration-150"
                    style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Top-Right: Utility Controls & Combo Counter */}
          <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2.5">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setTouchEnabled((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  touchEnabled
                    ? 'bg-[#362216]/90 border-[#ff9a3c]/50 text-[#ffd9a8]'
                    : 'bg-[#0e0c10]/90 hover:bg-[#1b1720] border-white/15 text-[#dcd5c9]'
                }`}
                title="Toggle Touchscreen Gamepad"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{touchEnabled ? 'Touch On' : 'Touch Pad'}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0e0c10]/90 hover:bg-[#1b1720] border border-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title={hud.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {hud.audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{hud.audioMuted ? 'Muted' : 'Audio'}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleShadows()}
                className="hidden md:flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0e0c10]/90 hover:bg-[#1b1720] border border-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sun className="w-3.5 h-3.5 text-[#e2b46b]" />
                <span>{hud.shadowsEnabled ? 'Shadows On' : 'Shadows Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(hud.phase === 'playing')}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0e0c10]/90 hover:bg-[#1b1720] border border-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {hud.phase === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                )}
              </button>
            </div>

            {hud.comboCount >= 2 && (
              <div className="pointer-events-none bg-[#0e0c10]/88 border border-[#e2b46b]/30 rounded-md px-4 py-2 text-right">
                <div className="font-mono-num text-2xl font-bold text-[#ff9d3b] leading-none">
                  {hud.comboCount}x
                </div>
                <div className="text-[11px] text-[#dcd5c9] mt-0.5">Blade Chain</div>
              </div>
            )}
          </div>

          {/* Story / Lore Notification Banner */}
          {hud.loreBanner && hud.phase === 'playing' && (
            <div className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-10 w-[min(540px,88vw)] text-center">
              <div className="bg-[#0e0c10]/92 border border-[#d6b37c]/30 rounded-md px-6 py-3">
                <div className="font-display text-sm font-semibold text-[#e2b46b]">
                  {hud.loreBanner.title}
                </div>
                <div className="text-xs text-[#e8e1d5] mt-1 leading-relaxed">
                  {hud.loreBanner.text}
                </div>
              </div>
            </div>
          )}

          {/* Contextual Interact Prompt */}
          {hud.interactPrompt && hud.phase === 'playing' && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-20 ${
                touchEnabled ? 'bottom-40' : 'bottom-28'
              }`}
            >
              <button
                type="button"
                onClick={() => engineRef.current?.triggerActionFromUi('interact')}
                className="flex items-center gap-3 px-5 py-3 bg-[#191418]/95 hover:bg-[#251d23] border border-[#ff9a3c]/60 rounded-md text-sm font-medium text-[#f4efe6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Flame className="w-4 h-4 text-[#ff9a3c]" />
                <span>{hud.interactPrompt.label}</span>
                <span className="font-mono-num text-xs text-[#e2b46b]">
                  {hud.interactPrompt.sublabel}
                </span>
              </button>
            </div>
          )}

          {/* Touchscreen Virtual Gamepad (when touchEnabled & playing) */}
          {touchEnabled && hud.phase === 'playing' && (
            <TouchGamepad
              wrathReady={wrathReady}
              onMove={(nx, ny) => engineRef.current?.setTouchMove(nx, ny)}
              onLookDrag={(dx, dy) => engineRef.current?.orbitCamera(dx, dy)}
              onAction={(kind) => engineRef.current?.triggerActionFromUi(kind)}
            />
          )}

          {/* Desktop Collapsible Bottom Control Dock (hidden when Touch Gamepad is active) */}
          {!touchEnabled && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[94vw]">
              <button
                type="button"
                onClick={() => setDockOpen((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-[#0e0c10]/90 hover:bg-[#1b1720] border border-white/15 border-b-0 rounded-t-md text-[#c7bca9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {dockOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5" />
                )}
                <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
              </button>

              {dockOpen && (
                <div className="bg-[#0e0c10]/92 border border-white/15 rounded-md px-3 py-2 flex flex-wrap items-center justify-center gap-2">
                  <div className="px-2 text-[11px] text-[#b4aa9a] whitespace-nowrap">
                    Move <span className="font-mono-num text-[#f4efe6]">WASD</span> · Look{' '}
                    <span className="font-mono-num text-[#f4efe6]">Drag</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerActionFromUi('light')}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5 text-[#ff9a3c]" />
                    <span>Slash</span>
                    <span className="font-mono-num text-[11px] text-[#9b9286]">J / LMB</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerActionFromUi('heavy')}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5 text-[#e85d35]" />
                    <span>Slam</span>
                    <span className="font-mono-num text-[11px] text-[#9b9286]">K / RMB</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerActionFromUi('dodge')}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Dodge</span>
                    <span className="font-mono-num text-[11px] text-[#9b9286]">Space</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerActionFromUi('block')}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#e2b46b]" />
                    <span>Parry</span>
                    <span className="font-mono-num text-[11px] text-[#9b9286]">Q</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerActionFromUi('wrath')}
                    disabled={!wrathReady}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                      wrathReady
                        ? 'bg-[#6b2f12] hover:bg-[#8a3c16] border-[#ff9a3c]/60 text-[#fff6e8] cursor-pointer'
                        : 'bg-[#151218] border-white/5 text-[#6d665e] cursor-not-allowed'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Wrath</span>
                    <span className="font-mono-num text-[11px]">R</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-[#0b0a0d]/75">
          <div className="w-full max-w-[400px] bg-[#0e0c10]/96 border border-[#d6b37c]/25 rounded-md p-7 text-center">
            <h2 className="font-display text-2xl font-bold text-[#f4efe6]">Journey Paused</h2>
            <p className="mt-2 text-xs text-[#b4aa9a]">
              {hud.regionName} · {hud.objective}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="w-full py-2.5 text-sm font-semibold bg-[#c95322] hover:bg-[#dc602c] text-[#fff8ee] rounded-md transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.prepareCampaign(hud.difficulty)}
                className="w-full py-2.5 text-sm font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 text-[#f4efe6] rounded-md transition-colors cursor-pointer"
              >
                Restart Campaign
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-2.5 text-sm font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 text-[#c7bca9] rounded-md transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {(hud.phase === 'victory' || hud.phase === 'defeat') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-[#0b0a0d]/82">
          <div
            className={`w-full max-w-[460px] bg-[#0e0c10]/96 border rounded-md p-8 text-center ${
              hud.phase === 'defeat' ? 'border-[#ef4433]/45' : 'border-[#d6b37c]/30'
            }`}
          >
            {hud.phase === 'victory' ? (
              <>
                <div className="text-xs font-medium text-[#e2b46b] mb-1">
                  The Sundered Crown Shattered
                </div>
                <h2 className="font-display text-3xl font-bold text-[#f4efe6]">
                  Victory Over Malakor
                </h2>
                <p className="mt-2.5 text-sm text-[#cfc7ba] leading-relaxed">
                  The obsidian throne lies silent. Warmth returns to the Vale as the ancient sun-forges awaken.
                </p>
              </>
            ) : (
              <>
                <h2 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-[0.2em] text-[#ef4433]">
                  WASTED
                </h2>
                <div className="mt-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#e2b46b]">
                  {hud.defeatTitle ?? 'DEFEATED'}
                </div>
                <p className="mt-3 text-sm text-[#cfc7ba] leading-relaxed">
                  {hud.defeatReason ??
                    'Your blades dim beneath the volcanic ash. Rise again and time your parries against the guardians.'}
                </p>
              </>
            )}

            <div className="mt-6 grid grid-cols-3 gap-3 py-4 border-y border-white/10">
              <div>
                <div className="font-mono-num text-xl font-bold text-[#f4efe6]">
                  {hud.score.toLocaleString()}
                </div>
                <div className="text-[11px] text-[#9b9286]">Score</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-[#f4efe6]">
                  {hud.parries}
                </div>
                <div className="text-[11px] text-[#9b9286]">Parries</div>
              </div>
              <div>
                <div className="font-mono-num text-xl font-bold text-[#f4efe6]">
                  {formatTime(hud.elapsedSeconds)}
                </div>
                <div className="text-[11px] text-[#9b9286]">Time</div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.prepareCampaign(hud.difficulty)}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold bg-[#c95322] hover:bg-[#dc602c] text-[#fff8ee] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="px-5 py-2.5 text-sm font-medium bg-[#1a161e] hover:bg-[#26202c] border border-white/10 text-[#c7bca9] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
