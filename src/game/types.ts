export type GamePhase =
  | 'title'
  | 'loading'
  | 'cutscene'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'defeat';

export type Difficulty = 'mortal' | 'heroic' | 'titan';

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'light1'
  | 'light2'
  | 'light3'
  | 'heavy'
  | 'dodge'
  | 'block'
  | 'parry_success'
  | 'hit'
  | 'wrath'
  | 'execute';

export type EnemyKind = 'sentinel' | 'stalker' | 'warden' | 'reaver' | 'malakor';

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'chase'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'dead';

export interface BossHudInfo {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: number;
}

export interface InteractPrompt {
  label: string;
  sublabel: string;
  kind: 'brazier' | 'seal' | 'execute';
}

export interface MinimapMarker {
  x: number;
  z: number;
  kind: 'shrine_unlit' | 'shrine_lit' | 'enemy' | 'boss' | 'gate';
}

export interface CutsceneState {
  shotIndex: number;
  totalShots: number;
  speaker: string;
  subtitle: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: Difficulty;
  hp: number;
  maxHp: number;
  fury: number;
  maxFury: number;
  wrathActive: boolean;
  wrathRemaining: number;
  comboCount: number;
  comboTimer: number;
  score: number;
  kills: number;
  parries: number;
  elapsedSeconds: number;
  actIndex: number;
  actTitle: string;
  regionName: string;
  objective: string;
  missionTimeLeft: number | null;
  defeatTitle: string | null;
  defeatReason: string | null;
  shrinesLit: number;
  shrinesTotal: number;
  loreBanner: { title: string; text: string } | null;
  boss: BossHudInfo | null;
  interactPrompt: InteractPrompt | null;
  cutscene: CutsceneState | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapMarkers: MinimapMarker[];
  audioMuted: boolean;
  shadowsEnabled: boolean;
  parryFlash: number;
  damageFlash: number;
}
