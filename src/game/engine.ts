import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FootstepSurface, SoundEngine } from './audio';
import {
  createEnemyRig,
  createKaelenRig,
  EnemyRig,
  HeroRig,
  updateEnemyAnimation,
  updateKaelenAnimation,
} from './characters';
import { ParticlePool } from './particles';
import { createGameTextures, GameTextures } from './textures';
import {
  CutsceneState,
  Difficulty,
  EnemyKind,
  EnemyState,
  GamePhase,
  HudSnapshot,
  InteractPrompt,
  MinimapMarker,
  PlayerAction,
} from './types';
import { WildlifeSystem } from './wildlife';
import {
  buildMythicWorld,
  clampToWalkableBounds,
  getRegionName,
  groundHeightAt,
  SUN_DIRECTION,
  WorldHandles,
} from './world';

interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  rig: EnemyRig;
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  attackRange: number;
  aggroRange: number;
  state: EnemyState;
  stateTimer: number;
  stateDuration: number;
  hitDealt: boolean;
  hitFlash: number;
  shieldBroken: boolean;
  bossPhase: number;
  slamCooldown: number;
  isShockwaveAttack: boolean;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();

const DIFFICULTY_MULT: Record<Difficulty, { enemyHp: number; enemyDmg: number; playerDmg: number }> = {
  mortal: { enemyHp: 0.85, enemyDmg: 0.78, playerDmg: 1.15 },
  heroic: { enemyHp: 1.0, enemyDmg: 1.0, playerDmg: 1.0 },
  titan: { enemyHp: 1.35, enemyDmg: 1.38, playerDmg: 0.92 },
};

const OPENING_SHOTS: Array<{
  duration: number;
  speaker: string;
  subtitle: string;
  camStart: [number, number, number];
  camEnd: [number, number, number];
  lookStart: [number, number, number];
  lookEnd: [number, number, number];
}> = [
  {
    duration: 4.2,
    speaker: 'Narrator',
    subtitle:
      'Ten winters ago, High Regent Malakor shattered the Sun Crown and sealed the Citadel above this sunlit valley.',
    camStart: [-22, 26, -42],
    camEnd: [18, 22, -55],
    lookStart: [0, 11, -104],
    lookEnd: [0, 10, -102],
  },
  {
    duration: 4.0,
    speaker: 'Narrator',
    subtitle:
      'The three Sun Shrines fell dark across the Vale. Without their fire, the bound dead roam the basalt roads.',
    camStart: [-74, 14, 24],
    camEnd: [-32, 11, 2],
    lookStart: [-56, 3, 8],
    lookEnd: [0, 2, -10],
  },
  {
    duration: 4.2,
    speaker: 'Kaelen',
    subtitle:
      'I am the last of the Cinder-Bound. Before dawn breaks, every shrine will burn—and Malakor’s throne will fall.',
    camStart: [-5.2, 2.2, 66],
    camEnd: [4.8, 2.7, 67],
    lookStart: [0, 1.5, 73],
    lookEnd: [0, 1.6, 73],
  },
  {
    duration: 3.4,
    speaker: 'Kaelen',
    subtitle:
      'Ignite two Sun Shrines to shatter the Citadel Gate, then ascend to claim the Regent’s head.',
    camStart: [0, 5.2, 82],
    camEnd: [0, 4.3, 80.5],
    lookStart: [0, 1.6, 71],
    lookEnd: [0, 1.5, 65],
  },
];

const CinematicPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uImpact: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uImpact;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      float ab = 0.0012 + uImpact * 0.009;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv - dir * ab * dist).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv + dir * ab * dist).b;

      // Subtle cool-shadow / warm-highlight split tone for AAA dark-fantasy contrast
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.92, 0.96, 1.06);
      vec3 highTint = vec3(1.06, 1.01, 0.93);
      col *= mix(shadowTint, highTint, smoothstep(0.08, 0.72, luma));

      // Smooth cinematic edge vignette + subtle film grain
      float vig = smoothstep(0.94, 0.34, dist * 1.15);
      col *= mix(0.68, 1.0, vig);
      col += (rand(vUv + fract(uTime)) - 0.5) * 0.012;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export class ValeGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private envMap: THREE.Texture;
  private dirLight: THREE.DirectionalLight;
  private heroLight: THREE.PointLight;
  private textures: GameTextures;
  private world: WorldHandles;
  private wildlife: WildlifeSystem;
  private particles: ParticlePool;
  private sound = new SoundEngine();
  private hero: HeroRig;
  private isSoftwareGl: boolean;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;

  // Campaign & Cutscene State
  private phase: GamePhase = 'title';
  private difficulty: Difficulty = 'heroic';
  private actIndex = 1;
  private sealShattered = false;
  private bossAwakened = false;
  private missionTimeLeft: number | null = 150;
  private missionWarningShown = false;
  private defeatTitle: string | null = null;
  private defeatReason: string | null = null;
  private loreBanner: { title: string; text: string } | null = null;
  private loreTimer = 0;
  private hudEmitAccum = 0;

  private cutsceneShot = 0;
  private cutsceneTimer = 0;

  // Player State
  private playerPos = new THREE.Vector3(0, groundHeightAt(0, 73), 73);
  private playerYaw = 0;
  private hp = 120;
  private maxHp = 120;
  private fury = 25;
  private maxFury = 100;
  private wrathActive = false;
  private wrathRemaining = 0;
  private action: PlayerAction = 'idle';
  private actionTime = 0;
  private actionDuration = 0;
  private actionHitDealt = false;
  private queuedLight = false;
  private invulnTimer = 0;
  private blockStartTime = -10;
  private hitstopTimer = 0;
  private camShake = 0;
  private parryFlash = 0;
  private damageFlash = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private score = 0;
  private kills = 0;
  private parries = 0;
  private runElapsed = 0;
  private footstepAccum = 0;

  // Touch & Keyboard Input
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private shadowsEnabled = true;

  // Camera
  private camYaw = 0;
  private camPitch = 0.36;
  private camPosCurrent = new THREE.Vector3(0, 4.5, 81);
  private camLookCurrent = new THREE.Vector3(0, 1.5, 70);
  private isPointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDragDist = 0;

  // Enemies
  private enemies: EnemyEntity[] = [];
  private nextEnemyId = 1;
  private contextLost = false;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x475769);
    this.scene.fog = new THREE.FogExp2(0x55606e, 0.0036);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    // Stream real 1K CC0 Storm HDRI IBL from /textures/approaching_storm_1k.hdr
    new RGBELoader().load(`${import.meta.env.BASE_URL}textures/approaching_storm_1k.hdr`, (hdrTex) => {
      if (this.disposed) {
        hdrTex.dispose();
        return;
      }
      const pGen = new THREE.PMREMGenerator(this.renderer);
      pGen.compileEquirectangularShader();
      const nextEnv = pGen.fromEquirectangular(hdrTex).texture;
      pGen.dispose();
      hdrTex.dispose();
      const prevEnv = this.envMap;
      this.envMap = nextEnv;
      this.scene.environment = nextEnv;
      this.scene.environmentIntensity = 0.85;
      prevEnv.dispose();
    });

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 340);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    const hemi = new THREE.HemisphereLight(0x7c97b8, 0x3b352c, 0.92);
    this.scene.add(hemi);

    this.dirLight = new THREE.DirectionalLight(0xffcb8c, 3.15);
    this.dirLight.castShadow = !this.isSoftwareGl;
    this.dirLight.shadow.mapSize.set(this.isSoftwareGl ? 1024 : 2048, this.isSoftwareGl ? 1024 : 2048);
    const d = 28;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 145;
    this.dirLight.shadow.bias = -0.0003;
    this.dirLight.shadow.normalBias = 0.015;
    this.dirLight.shadow.radius = 2.4;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
    this.syncSunLight(this.playerPos);

    // Cool storm-sky rim-fill opposite the low sun for crisp armor silhouette separation
    const rimLight = new THREE.DirectionalLight(0x7099c8, 1.05);
    rimLight.position.set(-SUN_DIRECTION.x * 24, 11, -SUN_DIRECTION.z * 24);
    this.scene.add(rimLight);

    this.textures = createGameTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildMythicWorld(this.scene, this.textures, this.isSoftwareGl);
    this.wildlife = new WildlifeSystem(this.scene, this.isSoftwareGl);
    this.particles = new ParticlePool(this.scene);
    this.hero = createKaelenRig(this.textures, this.isSoftwareGl);
    this.hero.root.position.copy(this.playerPos);
    this.scene.add(this.hero.root);

    this.heroLight = new THREE.PointLight(0xff6b22, 0.9, 10, 1.8);
    this.heroLight.position.set(0, 1.55, -0.35);
    this.hero.root.add(this.heroLight);

    this.spawnOpenWorldEnemies();

    if (!this.isSoftwareGl) {
      const pr = Math.min(window.devicePixelRatio, 2);
      this.composerTarget = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * pr)),
        Math.max(1, Math.floor(height * pr)),
        { type: THREE.HalfFloatType },
      );
      this.composer = new EffectComposer(this.renderer, this.composerTarget);
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.38, 0.52, 0.92);
      this.composer.addPass(this.bloomPass);

      this.cinematicPass = new ShaderPass(CinematicPostShader);
      this.composer.addPass(this.cinematicPass);

      this.composer.addPass(new SMAAPass());
      this.composer.addPass(new OutputPass());

      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(pr);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);
    this.sound.unlock();

    if (this.phase === 'cutscene' && (code === 'Space' || code === 'Enter' || code === 'Escape')) {
      e.preventDefault();
      this.skipCutscene();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'KeyJ') this.triggerLightAttack();
    else if (code === 'KeyK') this.triggerHeavyAttack();
    else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      e.preventDefault();
      this.triggerDodge();
    } else if (code === 'KeyQ' || code === 'KeyL') {
      if (!e.repeat) this.blockStartTime = this.elapsed;
    } else if (code === 'KeyR') {
      this.triggerWrath();
    } else if (code === 'KeyE') {
      this.triggerInteract();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    this.isPointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDragDist = 0;

    if (e.button === 2) {
      this.triggerHeavyAttack();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isPointerDown || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDragDist += Math.hypot(dx, dy);

    this.orbitCamera(dx, dy);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    if (this.phase === 'playing' && e.pointerType === 'mouse' && e.button === 0 && this.pointerDragDist < 8) {
      this.triggerLightAttack();
    }
  };

  // --- Public Controls ---
  public unlockAudio() {
    this.sound.unlock();
  }

  public playUiClick() {
    this.sound.unlock();
    this.sound.playUiClick();
  }

  public prepareCampaign(difficulty: Difficulty) {
    this.sound.unlock();
    this.sound.playStartHorn();
    this.difficulty = difficulty;
    this.resetWorldState();
    this.phase = 'loading';
    this.sound.setMusicMode('loading');
    this.emitHud();
  }

  public finishLoadingToCutscene() {
    this.sound.unlock();
    this.phase = 'cutscene';
    this.sound.setMusicMode('cutscene');
    this.cutsceneShot = 0;
    this.cutsceneTimer = 0;
    this.sound.playCinematicCue(0);
    this.emitHud();
  }

  public skipCutscene() {
    if (this.phase !== 'cutscene') return;
    this.phase = 'playing';
    this.sound.setMusicMode('explore');
    this.camYaw = 0;
    this.camPitch = 0.36;
    this.showLore(
      'Open-World Quest · Rekindle the Vale',
      'Explore West Sun Temple, East Cinder Forge, or Ashen Basin Altar. Light 2 Shrines to unseal the Obsidian Citadel.',
    );
    this.emitHud();
  }

  public startNewGame(difficulty: Difficulty) {
    this.prepareCampaign(difficulty);
  }

  public setPaused(paused: boolean) {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = paused ? 'paused' : 'playing';
    this.keys.clear();
    this.touchMove = { x: 0, y: 0 };
    this.sound.playUiClick();
    this.emitHud();
  }

  public returnToTitle() {
    this.resetWorldState();
    this.phase = 'title';
    this.sound.setMusicMode('title');
    this.sound.playUiClick();
    this.emitHud();
  }

  public toggleMute() {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.isMuted());
    this.emitHud();
  }

  public toggleShadows() {
    this.shadowsEnabled = !this.shadowsEnabled;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.shadowsEnabled;
    this.emitHud();
  }

  public setTouchMove(nx: number, ny: number) {
    this.touchMove.x = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMove.y = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public orbitCamera(dx: number, dy: number) {
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.14, 0.85);
  }

  public triggerActionFromUi(kind: 'light' | 'heavy' | 'dodge' | 'block' | 'wrath' | 'interact') {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (kind === 'light') this.triggerLightAttack();
    else if (kind === 'heavy') this.triggerHeavyAttack();
    else if (kind === 'dodge') this.triggerDodge();
    else if (kind === 'block') {
      this.blockStartTime = this.elapsed;
      this.action = 'block';
      this.actionTime = 0;
      this.actionDuration = 0.48;
    } else if (kind === 'wrath') this.triggerWrath();
    else if (kind === 'interact') this.triggerInteract();
  }

  private resetWorldState() {
    for (const en of this.enemies) {
      this.scene.remove(en.rig.root);
      en.rig.dispose();
    }
    this.enemies = [];

    this.world.dispose();
    this.world = buildMythicWorld(this.scene, this.textures, this.isSoftwareGl);
    this.wildlife.dispose();
    this.wildlife = new WildlifeSystem(this.scene, this.isSoftwareGl);

    this.playerPos.set(0, groundHeightAt(0, 73), 73);
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.36;
    this.hp = 120;
    this.maxHp = 120;
    this.fury = 30;
    this.wrathActive = false;
    this.wrathRemaining = 0;
    this.action = 'idle';
    this.actionTime = 0;
    this.actionDuration = 0;
    this.queuedLight = false;
    this.invulnTimer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.score = 0;
    this.kills = 0;
    this.parries = 0;
    this.runElapsed = 0;
    this.actIndex = 1;
    this.sealShattered = false;
    this.bossAwakened = false;
    this.missionTimeLeft = this.missionDuration(1);
    this.missionWarningShown = false;
    this.defeatTitle = null;
    this.defeatReason = null;
    this.loreBanner = null;
    this.loreTimer = 0;
    this.touchMove = { x: 0, y: 0 };

    this.hero.root.position.copy(this.playerPos);
    this.hero.root.rotation.y = this.playerYaw;
    this.spawnOpenWorldEnemies();
  }

  private missionDuration(mission: 1 | 2): number {
    if (mission === 1) {
      return this.difficulty === 'mortal' ? 180 : this.difficulty === 'titan' ? 120 : 150;
    }
    return this.difficulty === 'mortal' ? 95 : this.difficulty === 'titan' ? 65 : 80;
  }

  private triggerDefeat(title: string, reason: string) {
    if (this.phase === 'defeat' || this.phase === 'victory') return;
    this.phase = 'defeat';
    this.sound.setMusicMode('defeat');
    this.defeatTitle = title;
    this.defeatReason = reason;
    this.keys.clear();
    this.touchMove = { x: 0, y: 0 };
    this.sound.playPlayerHurt();
    this.emitHud();
  }

  private spawnOpenWorldEnemies() {
    const mult = DIFFICULTY_MULT[this.difficulty].enemyHp;
    const add = (kind: EnemyKind, x: number, z: number) => {
      const rig = createEnemyRig(kind, this.textures, this.isSoftwareGl);
      const y = groundHeightAt(x, z);
      rig.root.position.set(x, y, z);
      this.scene.add(rig.root);

      const baseHp =
        kind === 'sentinel'
          ? 70
          : kind === 'stalker'
            ? 55
            : kind === 'warden'
              ? 135
              : kind === 'reaver'
                ? 85
                : 480;
      const dmg =
        kind === 'sentinel'
          ? 14
          : kind === 'stalker'
            ? 12
            : kind === 'warden'
              ? 21
              : kind === 'reaver'
                ? 17
                : 28;
      const speed =
        kind === 'stalker'
          ? 6.4
          : kind === 'reaver'
            ? 5.2
            : kind === 'warden'
              ? 3.1
              : kind === 'malakor'
                ? 4.3
                : 4.1;

      this.enemies.push({
        id: this.nextEnemyId++,
        kind,
        rig,
        pos: new THREE.Vector3(x, y, z),
        yaw: 0,
        hp: Math.round(baseHp * mult),
        maxHp: Math.round(baseHp * mult),
        damage: Math.round(dmg * DIFFICULTY_MULT[this.difficulty].enemyDmg),
        speed,
        attackRange: kind === 'malakor' ? 4.4 : kind === 'warden' ? 2.8 : 2.35,
        aggroRange: kind === 'malakor' ? 32 : 24,
        state: 'idle',
        stateTimer: 0,
        stateDuration: 0,
        hitDealt: false,
        hitFlash: 0,
        shieldBroken: kind !== 'warden',
        bossPhase: 1,
        slamCooldown: 4.5,
        isShockwaveAttack: false,
      });
    };

    // South Watch Approach
    add('sentinel', -5, 45);
    add('sentinel', 5, 43);

    // West Sunken Sun Temple (-56, 8)
    add('stalker', -50, 14);
    add('stalker', -62, 11);
    add('warden', -56, 2);

    // East Cinder Forge (+58, 6)
    add('warden', 54, 12);
    add('warden', 62, 0);
    add('reaver', 58, 14);

    // Ashen Basin Crossroads (0, -10)
    add('sentinel', -8, -8);
    add('sentinel', 8, -8);
    add('reaver', 0, -18);
    add('reaver', -6, -24);

    // Citadel Ramp Guard (-36..-54)
    add('warden', -4, -48);
    add('reaver', 4, -50);

    // Outer Open-World Landmarks: Eastern Watchtower, Western Elder Grove & Citadel Back-Ridge
    add('sentinel', 110, -4);
    add('reaver', 120, -10);
    add('stalker', -106, -22);
    add('warden', -116, -30);
    add('reaver', 0, -138);

    // Malakor Boss in Citadel Amphitheater (0, -106)
    add('malakor', 0, -106);
  }

  private showLore(title: string, text: string) {
    this.loreBanner = { title, text };
    this.loreTimer = 5.5;
  }

  private isAttacking(): boolean {
    return (
      this.action === 'light1' ||
      this.action === 'light2' ||
      this.action === 'light3' ||
      this.action === 'heavy' ||
      this.action === 'execute'
    );
  }

  private triggerLightAttack() {
    if (this.action === 'dodge' || this.action === 'hit' || this.action === 'wrath') return;
    if (this.action === 'light1' || this.action === 'light2') {
      if (this.actionTime > this.actionDuration * 0.35) this.queuedLight = true;
      return;
    }
    if (this.isAttacking()) return;
    this.startAttack('light1', 0.34);
    this.sound.playSlash(0);
  }

  private triggerHeavyAttack() {
    if (this.action === 'dodge' || this.action === 'hit' || this.action === 'wrath') return;
    if (this.isAttacking() && this.actionTime < this.actionDuration * 0.65) return;
    this.queuedLight = false;
    this.startAttack('heavy', 0.64);
    this.sound.playSlash(2);
  }

  private triggerDodge() {
    if (this.action === 'dodge' || this.action === 'wrath') return;
    this.queuedLight = false;
    this.action = 'dodge';
    this.actionTime = 0;
    this.actionDuration = 0.32;
    this.invulnTimer = 0.34;
    this.sound.playDodge();
    this.particles.spawnBurst(this.playerPos, 8, 0xb8a898, 3.5, 0.85, 6);
  }

  private triggerWrath() {
    if (this.fury < this.maxFury || this.wrathActive) return;
    this.fury = 0;
    this.wrathActive = true;
    this.wrathRemaining = 8.5;
    this.action = 'wrath';
    this.actionTime = 0;
    this.actionDuration = 0.48;
    this.invulnTimer = 0.6;
    this.camShake = 0.45;
    this.sound.playWrath();
    this.particles.spawnShockwave(this.playerPos, 0xff9a2b, 6.2, 0.5);
    this.particles.spawnBurst(_v1.copy(this.playerPos).setY(this.playerPos.y + 1), 24, 0xffa63b, 7.5, 1.2, 7);
    this.showLore('Cinder Wrath Unleashed', 'Attack speed and blade damage surged. Strikes restore vitality.');
  }

  private triggerInteract() {
    const prompt = this.findNearestInteractable();
    if (!prompt) return;

    if (prompt.kind === 'seal') {
      this.shatterGateSeal();
    } else if (prompt.kind === 'brazier') {
      for (const br of this.world.braziers) {
        if (!br.lit && this.playerPos.distanceTo(br.position) < 4.6) {
          br.lit = true;
          this.hp = Math.min(this.maxHp, this.hp + 45);
          this.fury = Math.min(this.maxFury, this.fury + 35);
          this.score += 300;
          this.sound.playBrazier();
          this.particles.spawnShockwave(br.position, 0xffb347, 5.0, 0.5);
          this.particles.spawnBurst(_v1.copy(br.position).setY(br.position.y + 1.5), 22, 0xffbd59, 6.5, 1.15, 4);
          const litCount = this.world.braziers.filter((b) => b.lit).length;
          if (litCount >= 2 && !this.sealShattered) {
            this.actIndex = 2;
            this.missionTimeLeft = this.missionDuration(2);
            this.missionWarningShown = false;
            this.showLore(
              'Mission 2 · Shatter the Gate Seal',
              'Two Sun Shrines blaze! Reach the Citadel Gate north and shatter the Runic Seal (E) before time expires!',
            );
          } else {
            this.showLore(
              `${br.name} Rekindled`,
              `${litCount} of 2 required Sun Shrines lit. Health and Fury restored.`,
            );
          }
          break;
        }
      }
    } else if (prompt.kind === 'execute') {
      for (const en of this.enemies) {
        if (en.state === 'stagger' && en.kind !== 'malakor' && this.playerPos.distanceTo(en.pos) < 4.0) {
          this.faceTarget(en.pos);
          this.startAttack('execute', 0.45);
          this.invulnTimer = 0.5;
          this.applyDamageToEnemy(en, en.hp + 50, true, true);
          break;
        }
      }
    }
  }

  private shatterGateSeal() {
    if (this.sealShattered) return;
    this.sealShattered = true;
    this.missionTimeLeft = null;
    this.missionWarningShown = false;
    this.world.openGate();
    this.score += 400;
    this.camShake = 0.45;
    this.sound.playHeavySlam();
    const sealPos = new THREE.Vector3(0, groundHeightAt(0, -58.5) + 1.5, -58.5);
    this.particles.spawnShockwave(sealPos, 0xff8a2b, 8.0, 0.55);
    this.particles.spawnBurst(sealPos, 28, 0xff9d3b, 9.0, 1.25, 10);
    this.actIndex = 3;
    this.showLore(
      'Citadel Gate Shattered',
      'Ascend the ramp to confront Malakor, the Sundered Regent.',
    );
  }

  private startAttack(kind: PlayerAction, baseDuration: number) {
    this.action = kind;
    this.actionTime = 0;
    this.actionDuration = this.wrathActive ? baseDuration * 0.78 : baseDuration;
    this.actionHitDealt = false;
    let best: EnemyEntity | null = null;
    let bestD = 5.4;
    for (const en of this.enemies) {
      if (en.state === 'dead') continue;
      const d = this.playerPos.distanceTo(en.pos);
      if (d < bestD) {
        bestD = d;
        best = en;
      }
    }
    if (best) this.faceTarget(best.pos);
  }

  private faceTarget(target: THREE.Vector3) {
    const dx = target.x - this.playerPos.x;
    const dz = target.z - this.playerPos.z;
    if (dx * dx + dz * dz > 0.001) {
      this.playerYaw = Math.atan2(-dx, -dz);
    }
  }

  private findNearestInteractable(): InteractPrompt | null {
    for (const en of this.enemies) {
      if (en.state === 'stagger' && en.kind !== 'malakor' && this.playerPos.distanceTo(en.pos) < 3.6) {
        return { label: 'Execute Strike', sublabel: 'E', kind: 'execute' };
      }
    }

    const litCount = this.world.braziers.filter((b) => b.lit).length;
    if (!this.sealShattered && litCount >= 2 && Math.abs(this.playerPos.z - -56.5) < 5.5 && Math.abs(this.playerPos.x) < 7) {
      return { label: 'Shatter Citadel Gate', sublabel: 'E', kind: 'seal' };
    }

    for (const br of this.world.braziers) {
      if (!br.lit && this.playerPos.distanceTo(br.position) < 4.5) {
        return { label: `Ignite ${br.name}`, sublabel: 'E', kind: 'brazier' };
      }
    }

    return null;
  }

  private startLoop() {
    this.lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.contextLost) {
        this.step(rawDt);
        if (this.cinematicPass) {
          this.cinematicPass.uniforms.uTime.value = this.elapsed;
          this.cinematicPass.uniforms.uImpact.value = this.camShake;
        }
        if (this.composer && !this.isSoftwareGl) {
          this.composer.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }
      }

      if (this.isSoftwareGl) this.afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };

    if (this.isSoftwareGl) this.afterDraw(tick);
    else this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private step(rawDt: number) {
    this.elapsed += rawDt;

    if (this.phase === 'title' || this.phase === 'loading') {
      this.sound.setMusicMode(this.phase);
      this.world.update(this.elapsed, rawDt);
      this.wildlife.update(this.playerPos, this.camYaw, 0, this.elapsed, rawDt);
      updateKaelenAnimation(this.hero, 'idle', 0, 0, 0, false, this.elapsed, rawDt);
      const orbitA = Math.sin(this.elapsed * 0.16) * 0.65;
      _camDesired.set(Math.sin(orbitA) * 14, 7.2, 85);
      _camLook.set(0, 3.5, 45);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * rawDt));
      this.camLookCurrent.lerp(_camLook, 1 - Math.exp(-3 * rawDt));
      this.camera.lookAt(this.camLookCurrent);
      this.syncSunLight(this.playerPos);
      return;
    }

    if (this.phase === 'cutscene') {
      this.sound.setMusicMode('cutscene');
      this.world.update(this.elapsed, rawDt);
      this.wildlife.update(this.playerPos, this.camYaw, 0, this.elapsed, rawDt);
      this.particles.update(rawDt);
      this.stepCutscene(rawDt);
      this.syncSunLight(this.camLookCurrent);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'victory' || this.phase === 'defeat') {
      if (this.phase === 'victory' || this.phase === 'defeat') {
        this.sound.setMusicMode(this.phase);
      }
      this.world.update(this.elapsed, rawDt * 0.25);
      this.particles.update(rawDt * 0.25);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.updateCamera(rawDt);
      return;
    }

    const dt = rawDt;
    this.runElapsed += dt;

    if (this.missionTimeLeft !== null && (this.actIndex === 1 || this.actIndex === 2)) {
      this.missionTimeLeft = Math.max(0, this.missionTimeLeft - dt);
      if (!this.missionWarningShown && this.missionTimeLeft > 0 && this.missionTimeLeft <= 25) {
        this.missionWarningShown = true;
        this.showLore(
          this.actIndex === 1 ? 'Mission 1 Critical!' : 'Mission 2 Critical!',
          this.actIndex === 1
            ? 'Less than 25 seconds left — ignite 2 Sun Shrines immediately or the Vale falls!'
            : 'Less than 25 seconds left — shatter the north Citadel Gate Seal immediately!',
        );
      }
      if (this.missionTimeLeft <= 0) {
        if (this.actIndex === 1) {
          this.triggerDefeat(
            'MISSION 1 FAILED',
            'You failed Mission 1: the embers faded before two Sun Shrines were lit.',
          );
        } else {
          this.triggerDefeat(
            'MISSION 2 FAILED',
            'You failed Mission 2: Malakor sealed the Citadel Gate before you shattered the rune.',
          );
        }
        return;
      }
    }

    if (this.loreTimer > 0) {
      this.loreTimer -= dt;
      if (this.loreTimer <= 0) this.loreBanner = null;
    }
    if (this.parryFlash > 0) this.parryFlash = Math.max(0, this.parryFlash - dt * 3.5);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 3.2);
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.wrathActive) {
      this.wrathRemaining -= dt;
      if (this.wrathRemaining <= 0) {
        this.wrathActive = false;
        this.wrathRemaining = 0;
      }
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateStoryState();

    // Update adaptive combat/boss/explore soundtrack
    const boss = this.enemies.find((e) => e.kind === 'malakor');
    const inBossFight =
      Boolean(boss && boss.state !== 'dead' && boss.state !== 'idle') ||
      (this.sealShattered && Math.hypot(this.playerPos.x, this.playerPos.z - -102) < 28);
    const anyCombat = this.enemies.some(
      (e) =>
        e.state !== 'dead' &&
        e.state !== 'idle' &&
        this.playerPos.distanceToSquared(e.pos) < 24 * 24,
    );
    this.sound.setMusicMode(inBossFight ? 'boss' : anyCombat ? 'combat' : 'explore');

    this.world.update(this.elapsed, dt);
    this.wildlife.update(
      this.playerPos,
      this.camYaw,
      this.action === 'run' ? 8.8 : 0,
      this.elapsed,
      dt,
      (kind, pan, distance) => this.sound.playAnimalVoice(kind, pan, distance),
    );
    this.particles.update(dt);
    this.updateCamera(dt);

    this.syncSunLight(this.playerPos);
    this.heroLight.intensity = THREE.MathUtils.damp(
      this.heroLight.intensity,
      this.wrathActive ? 2.6 : 0.75,
      10,
      dt,
    );

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.06) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private syncSunLight(focus: THREE.Vector3) {
    this.dirLight.position.copy(focus).addScaledVector(SUN_DIRECTION, 65);
    this.dirLight.target.position.copy(focus);
  }

  private stepCutscene(dt: number) {
    const shot = OPENING_SHOTS[this.cutsceneShot];
    this.cutsceneTimer += dt;
    const t = THREE.MathUtils.clamp(this.cutsceneTimer / shot.duration, 0, 1);
    const ease = t * t * (3 - 2 * t);

    this.camera.position.set(
      THREE.MathUtils.lerp(shot.camStart[0], shot.camEnd[0], ease),
      THREE.MathUtils.lerp(shot.camStart[1], shot.camEnd[1], ease),
      THREE.MathUtils.lerp(shot.camStart[2], shot.camEnd[2], ease),
    );
    this.camLookCurrent.set(
      THREE.MathUtils.lerp(shot.lookStart[0], shot.lookEnd[0], ease),
      THREE.MathUtils.lerp(shot.lookStart[1], shot.lookEnd[1], ease),
      THREE.MathUtils.lerp(shot.lookStart[2], shot.lookEnd[2], ease),
    );
    this.camera.lookAt(this.camLookCurrent);

    // Kaelen dramatic stance in shots 3 & 4
    const animAction: PlayerAction = this.cutsceneShot === 2 ? 'wrath' : 'idle';
    updateKaelenAnimation(this.hero, animAction, 0.25, 0.5, 0, this.cutsceneShot >= 2, this.elapsed, dt);

    if (this.cutsceneTimer >= shot.duration) {
      this.cutsceneShot++;
      this.cutsceneTimer = 0;
      if (this.cutsceneShot >= OPENING_SHOTS.length) {
        this.skipCutscene();
        return;
      }
      this.sound.playCinematicCue(this.cutsceneShot);
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number) {
    const holdingBlock =
      (this.keys.has('KeyQ') || this.keys.has('KeyL')) &&
      this.action !== 'dodge' &&
      !this.isAttacking() &&
      this.action !== 'hit' &&
      this.action !== 'wrath';

    if (holdingBlock) {
      this.action = 'block';
    } else if (this.action === 'block' && this.actionDuration === 0) {
      this.action = 'idle';
    }

    let ix = this.touchMove.x;
    let iz = this.touchMove.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    _moveDir.set(0, 0, 0);
    const inputMag = Math.min(1, Math.hypot(ix, iz));
    if (inputMag > 0.05) {
      const nx = ix / Math.max(1, Math.hypot(ix, iz));
      const nz = iz / Math.max(1, Math.hypot(ix, iz));
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      _moveDir.set(nx * cosY + nz * sinY, 0, -nx * sinY + nz * cosY).normalize();
    }

    let moveSpeed = 0;
    if (this.action === 'idle' || this.action === 'run') {
      if (_moveDir.lengthSq() > 0.01) {
        this.action = 'run';
        moveSpeed = (this.wrathActive ? 10.6 : 8.8) * inputMag;
        this.playerPos.addScaledVector(_moveDir, moveSpeed * dt);
        const targetYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * (1 - Math.exp(-16 * dt));
      } else {
        this.action = 'idle';
      }
    } else if (this.action === 'dodge') {
      this.actionTime += dt;
      const dashDir =
        _moveDir.lengthSq() > 0.01
          ? _moveDir
          : _v1.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      if (_moveDir.lengthSq() > 0.01) {
        this.playerYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
      }
      this.playerPos.addScaledVector(dashDir, 17.5 * dt);
      if (this.actionTime >= this.actionDuration) this.action = 'idle';
    } else if (
      this.isAttacking() ||
      this.action === 'parry_success' ||
      this.action === 'hit' ||
      this.action === 'wrath' ||
      (this.action === 'block' && this.actionDuration > 0)
    ) {
      this.actionTime += dt;
      const p = this.actionDuration > 0 ? this.actionTime / this.actionDuration : 1;

      if (this.isAttacking() && p < 0.55) {
        const fwd = _v1.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
        this.playerPos.addScaledVector(fwd, (this.action === 'heavy' ? 6.2 : 3.8) * dt);
      }

      const hitWindow = this.action === 'heavy' ? 0.52 : 0.42;
      if (this.isAttacking() && !this.actionHitDealt && p >= hitWindow) {
        this.actionHitDealt = true;
        this.resolvePlayerStrike();
      }

      if (this.actionTime >= this.actionDuration) {
        if (this.action === 'light1' && this.queuedLight) {
          this.queuedLight = false;
          this.startAttack('light2', 0.34);
          this.sound.playSlash(1);
        } else if (this.action === 'light2' && this.queuedLight) {
          this.queuedLight = false;
          this.startAttack('light3', 0.46);
          this.sound.playSlash(2);
        } else {
          this.queuedLight = false;
          this.action = 'idle';
          this.actionDuration = 0;
        }
      }
    }

    const clamped = clampToWalkableBounds(this.playerPos.x, this.playerPos.z, this.world.gateOpen);
    this.playerPos.x = clamped.x;
    this.playerPos.z = clamped.z;
    this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z);

    if (this.action === 'run' && moveSpeed > 0.5) {
      this.footstepAccum += dt * (moveSpeed / 8.8);
      if (this.footstepAccum >= 0.34) {
        this.footstepAccum = 0;
        const px = this.playerPos.x;
        const pz = this.playerPos.z;
        const py = this.playerPos.y;
        let surface: FootstepSurface = 'grass';
        if (px > 69 && px < 99 && py < 0.25 && Math.abs(pz - 6) > 3.8) {
          surface = 'water';
        } else if (pz < -62) {
          surface = 'ash';
        } else if (
          (Math.abs(px) < 6.5 && pz > -82 && pz < 78) ||
          (Math.abs(pz - 6.5) < 5.2 && Math.abs(px) < 110) ||
          Math.hypot(px, pz - 72) < 12 ||
          Math.hypot(px - -56, pz - 8) < 16 ||
          Math.hypot(px - 58, pz - 6) < 16 ||
          Math.hypot(px, pz - -10) < 15
        ) {
          surface = 'stone';
        }
        this.sound.playFootstep(surface, moveSpeed > 5.8);
      }
    } else {
      this.footstepAccum = 0.22;
    }

    this.hero.root.position.copy(this.playerPos);
    this.hero.root.rotation.y = this.playerYaw;

    updateKaelenAnimation(
      this.hero,
      this.action,
      this.actionTime,
      this.actionDuration,
      moveSpeed,
      this.wrathActive,
      this.elapsed,
      dt,
    );
  }

  private resolvePlayerStrike() {
    const isHeavy = this.action === 'heavy';
    const isFinisher = this.action === 'light3';
    const mult = DIFFICULTY_MULT[this.difficulty].playerDmg * (this.wrathActive ? 1.55 : 1.0);
    const dmg = Math.round((isHeavy ? 38 : isFinisher ? 28 : 18) * mult);
    const range = isHeavy ? 4.4 : isFinisher ? 3.8 : 3.25;

    if (isHeavy) {
      this.sound.playHeavySlam();
      this.camShake = Math.max(this.camShake, 0.38);
      const impactPos = _v1.set(
        this.playerPos.x - Math.sin(this.playerYaw) * 1.4,
        this.playerPos.y,
        this.playerPos.z - Math.cos(this.playerYaw) * 1.4,
      );
      this.particles.spawnShockwave(impactPos, 0xff7b29, 5.4, 0.42);
      this.particles.spawnBurst(impactPos.clone().setY(impactPos.y + 0.3), 16, 0xff9a3b, 7.5, 1.0, 11);
    }

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    let hitAny = false;

    for (const en of this.enemies) {
      if (en.state === 'dead') continue;
      _v2.subVectors(en.pos, this.playerPos);
      const dist = Math.hypot(_v2.x, _v2.z);
      if (dist > range) continue;

      if (!isHeavy && !isFinisher && dist > 0.4) {
        const dot = (_v2.x * fwdX + _v2.z * fwdZ) / dist;
        if (dot < -0.15) continue;
      }

      if (en.kind === 'warden' && !en.shieldBroken && !isHeavy && en.state !== 'stagger') {
        const eFwdX = -Math.sin(en.yaw);
        const eFwdZ = -Math.cos(en.yaw);
        const facingPlayer = (-(_v2.x) * eFwdX - _v2.z * eFwdZ) / Math.max(0.1, dist);
        if (facingPlayer > 0.25) {
          this.sound.playShieldBlock();
          this.particles.spawnBurst(_v1.copy(en.pos).setY(en.pos.y + 1.2), 10, 0xffe08a, 5, 0.9, 9);
          hitAny = true;
          continue;
        }
      }

      if (isHeavy && en.kind === 'warden' && !en.shieldBroken) {
        en.shieldBroken = true;
        if (en.rig.shieldMesh) en.rig.shieldMesh.visible = false;
        en.state = 'stagger';
        en.stateTimer = 0;
        en.stateDuration = 1.9;
      }

      this.applyDamageToEnemy(en, dmg, isHeavy || isFinisher, false);
      hitAny = true;
    }

    // Strike Citadel Gate Seal when 2+ Shrines are lit
    const litCount = this.world.braziers.filter((b) => b.lit).length;
    if (!this.sealShattered && litCount >= 2 && Math.abs(this.playerPos.z - -56.5) < 5.5 && Math.abs(this.playerPos.x) < 7) {
      this.shatterGateSeal();
    }

    if (hitAny) {
      this.hitstopTimer = isHeavy ? 0.065 : 0.036;
      this.camShake = Math.max(this.camShake, isHeavy ? 0.42 : 0.18);
    }
  }

  private applyDamageToEnemy(en: EnemyEntity, dmg: number, heavy: boolean, executed: boolean) {
    en.hp = Math.max(0, en.hp - dmg);
    en.hitFlash = 1.0;

    this.comboCount++;
    this.comboTimer = 3.2;
    this.score += dmg + this.comboCount * 5;
    this.fury = Math.min(this.maxFury, this.fury + (heavy ? 12 : 7));
    if (this.wrathActive) this.hp = Math.min(this.maxHp, this.hp + 4);

    this.sound.playHit(heavy || executed);
    const sparkPos = _v1.copy(en.pos).setY(en.pos.y + 1.15);
    this.particles.spawnBurst(sparkPos, heavy ? 16 : 9, executed ? 0xffd26b : 0xff7729, 6.5, 1.0, 10);

    _v2.subVectors(en.pos, this.playerPos).setY(0);
    if (_v2.lengthSq() > 0.01) {
      _v2.normalize();
      en.pos.addScaledVector(_v2, en.kind === 'malakor' ? 0.6 : heavy ? 2.4 : 1.1);
    }

    if (en.hp <= 0) {
      en.state = 'dead';
      en.stateTimer = 0;
      en.stateDuration = 1.2;
      en.rig.telegraphRing.visible = false;
      this.kills++;
      this.score += en.kind === 'malakor' ? 2500 : 180;
      this.particles.spawnBurst(sparkPos, 22, 0xff541f, 7.5, 1.25, 9);

      if (en.kind === 'malakor') {
        this.particles.spawnShockwave(en.pos, 0xffb347, 10, 0.75);
        this.sound.playBossRoar();
        this.phase = 'victory';
        this.emitHud();
      }
      return;
    }

    if (en.kind === 'malakor' && en.bossPhase === 1 && en.hp <= en.maxHp * 0.5) {
      en.bossPhase = 2;
      en.speed = 5.3;
      this.sound.playBossRoar();
      this.camShake = 0.5;
      this.particles.spawnShockwave(en.pos, 0xff2b1a, 9.5, 0.65);
      this.showLore('Malakor Enraged', 'The Sundered Regent ignites the arena! Watch for crimson shockwave slams.');
    } else if (heavy && en.kind !== 'malakor' && en.state !== 'stagger') {
      en.state = 'stagger';
      en.stateTimer = 0;
      en.stateDuration = 1.3;
    }
  }

  private updateEnemies(dt: number) {
    for (const en of this.enemies) {
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt * 5.5);

      if (en.state === 'dead') {
        en.stateTimer += dt;
        updateEnemyAnimation(en.rig, en.kind, 'dead', en.stateTimer, 1, this.elapsed, dt, 0);
        if (en.stateTimer > 1.4 && en.rig.root.visible) en.rig.root.visible = false;
        continue;
      }

      const dx = this.playerPos.x - en.pos.x;
      const dz = this.playerPos.z - en.pos.z;
      const dist = Math.hypot(dx, dz);

      if (en.state === 'stagger') {
        en.stateTimer += dt;
        if (en.stateTimer >= en.stateDuration) {
          en.state = 'chase';
          en.stateTimer = 0;
        }
      } else if (en.state === 'idle') {
        if (dist < en.aggroRange) en.state = 'chase';
      } else if (en.state === 'chase') {
        if (dist > 0.1) en.yaw = Math.atan2(-dx, -dz);
        if (en.kind === 'malakor') en.slamCooldown -= dt;

        if (en.kind === 'malakor' && en.bossPhase === 2 && en.slamCooldown <= 0 && dist < 11) {
          en.state = 'windup';
          en.stateTimer = 0;
          en.stateDuration = 0.85;
          en.isShockwaveAttack = true;
          en.slamCooldown = 5.5;
        } else if (dist <= en.attackRange) {
          en.state = 'windup';
          en.stateTimer = 0;
          en.isShockwaveAttack = false;
          en.stateDuration =
            en.kind === 'stalker' ? 0.42 : en.kind === 'malakor' ? (en.bossPhase === 2 ? 0.56 : 0.72) : 0.58;
        } else if (dist > en.aggroRange * 1.45) {
          en.state = 'idle';
        } else {
          const stepDist = en.speed * dt;
          en.pos.x += (dx / dist) * stepDist;
          en.pos.z += (dz / dist) * stepDist;
        }
      } else if (en.state === 'windup') {
        en.stateTimer += dt;
        if (dist > 0.1) en.yaw = Math.atan2(-dx, -dz);
        if (en.stateTimer >= en.stateDuration) {
          en.state = 'attack';
          en.stateTimer = 0;
          en.stateDuration = 0.34;
          en.hitDealt = false;
          this.sound.playSlash(en.kind === 'malakor' ? 2 : 0);
        }
      } else if (en.state === 'attack') {
        en.stateTimer += dt;
        if (!en.hitDealt && en.stateTimer >= en.stateDuration * 0.4) {
          en.hitDealt = true;
          this.resolveEnemyAttack(en, dist);
        }
        if (en.stateTimer >= en.stateDuration) {
          en.state = 'recover';
          en.stateTimer = 0;
          en.stateDuration = en.kind === 'stalker' ? 0.55 : 0.85;
        }
      } else if (en.state === 'recover') {
        en.stateTimer += dt;
        if (en.stateTimer >= en.stateDuration) {
          en.state = 'chase';
          en.stateTimer = 0;
        }
      }

      const clamped = clampToWalkableBounds(en.pos.x, en.pos.z, this.world.gateOpen || en.kind === 'malakor');
      en.pos.x = clamped.x;
      en.pos.z = clamped.z;
      en.pos.y = groundHeightAt(en.pos.x, en.pos.z);

      en.rig.root.position.copy(en.pos);
      en.rig.root.rotation.y = en.yaw;
      updateEnemyAnimation(en.rig, en.kind, en.state, en.stateTimer, en.stateDuration, this.elapsed, dt, en.hitFlash);
    }
  }

  private resolveEnemyAttack(en: EnemyEntity, dist: number) {
    if (en.isShockwaveAttack) {
      this.sound.playHeavySlam();
      this.camShake = Math.max(this.camShake, 0.45);
      this.particles.spawnShockwave(en.pos, 0xff2b1a, 9.2, 0.55);
      this.particles.spawnBurst(_v1.copy(en.pos).setY(en.pos.y + 0.4), 22, 0xff3f24, 8, 1.2, 10);
      if (dist < 8.6 && this.invulnTimer <= 0) this.damagePlayer(en.damage + 8, en);
      return;
    }
    if (dist <= en.attackRange + 0.9 && this.invulnTimer <= 0) {
      this.damagePlayer(en.damage, en);
    }
  }

  private damagePlayer(rawDmg: number, attacker: EnemyEntity) {
    const isBlocking = this.action === 'block';
    const sinceBlock = this.elapsed - this.blockStartTime;

    if (isBlocking && sinceBlock <= 0.28) {
      this.parries++;
      this.parryFlash = 1.0;
      this.fury = Math.min(this.maxFury, this.fury + 30);
      this.score += 150;
      this.hitstopTimer = 0.085;
      this.camShake = 0.35;
      this.action = 'parry_success';
      this.actionTime = 0;
      this.actionDuration = 0.26;
      attacker.state = 'stagger';
      attacker.stateTimer = 0;
      attacker.stateDuration = attacker.kind === 'malakor' ? 1.4 : 2.1;
      attacker.shieldBroken = true;
      if (attacker.rig.shieldMesh) attacker.rig.shieldMesh.visible = false;

      this.sound.playParry();
      this.particles.spawnShockwave(this.playerPos, 0xffe073, 4.4, 0.38);
      this.particles.spawnBurst(_v1.copy(this.playerPos).setY(this.playerPos.y + 1.2), 18, 0xffe580, 7, 1.0, 8);
      return;
    }

    const dmg = isBlocking ? Math.max(2, Math.round(rawDmg * 0.28)) : rawDmg;
    this.hp = Math.max(0, this.hp - dmg);
    this.damageFlash = isBlocking ? 0.3 : 1.0;
    this.camShake = isBlocking ? 0.16 : 0.32;

    if (isBlocking) {
      this.sound.playShieldBlock();
      this.particles.spawnBurst(_v1.copy(this.playerPos).setY(this.playerPos.y + 1.1), 8, 0xffd27a, 4.5, 0.85, 8);
    } else {
      this.sound.playPlayerHurt();
      this.comboCount = 0;
      this.action = 'hit';
      this.actionTime = 0;
      this.actionDuration = 0.22;
      this.invulnTimer = 0.35;
    }

    if (this.hp <= 0) {
      this.triggerDefeat(
        'SLAIN IN BATTLE',
        'Your blades fell beneath the ash. Rise again and complete the missions swiftly.',
      );
    }
  }

  private updateStoryState() {
    const distCitadel = Math.hypot(this.playerPos.x, this.playerPos.z - -102);
    if (this.sealShattered && distCitadel < 27 && !this.bossAwakened) {
      this.actIndex = 4;
      this.bossAwakened = true;
      this.sound.playBossRoar();
      this.camShake = 0.4;
      this.showLore(
        'Final Mission · Throne of the Sundered King',
        'Malakor rises from the Obsidian Throne! Dodge crimson shockwaves and parry his blade.',
      );
    }
  }

  private updateCamera(dt: number) {
    const inBossArena = this.sealShattered && Math.hypot(this.playerPos.x, this.playerPos.z - -102) < 28;
    const dist = inBossArena ? 10.6 : this.action === 'heavy' ? 9.4 : 8.4;
    const targetFov = inBossArena ? 63 : this.wrathActive ? 61 : 58;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    const horizDist = Math.cos(this.camPitch) * dist;
    const vertDist = Math.sin(this.camPitch) * dist + 1.5;

    _camDesired.set(
      this.playerPos.x + Math.sin(this.camYaw) * horizDist,
      this.playerPos.y + vertDist,
      this.playerPos.z + Math.cos(this.camYaw) * horizDist,
    );
    _camLook.set(this.playerPos.x, this.playerPos.y + 1.45, this.playerPos.z - 1.0);

    const k = 1 - Math.exp(-11 * dt);
    this.camPosCurrent.lerp(_camDesired, k);
    this.camLookCurrent.lerp(_camLook, k);

    this.camera.position.copy(this.camPosCurrent);
    if (this.camShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }
    this.camera.lookAt(this.camLookCurrent);
  }

  private currentObjective(): { title: string; objective: string } {
    const lit = this.world.braziers.filter((b) => b.lit).length;
    const inBossSanctum = this.sealShattered && Math.hypot(this.playerPos.x, this.playerPos.z - -102) < 28;
    if (this.actIndex === 4 || inBossSanctum) {
      return {
        title: 'Final Mission · Sundered Throne',
        objective: 'Slay Malakor, the Sundered Regent',
      };
    }
    if (!this.sealShattered) {
      if (lit < 2) {
        return {
          title: 'Mission 1 · Rekindle the Vale',
          objective: `Ignite 2 Sun Shrines before time runs out (${lit}/2 lit)`,
        };
      }
      return {
        title: 'Mission 2 · Shatter the Seal',
        objective: 'Reach the north Citadel Gate & shatter the Runic Seal (E)',
      };
    }
    return {
      title: 'Final Mission · Ascent to the Throne',
      objective: 'Climb the Citadel Ramp north to confront Malakor',
    };
  }

  private emitHud() {
    const obj = this.currentObjective();
    const bossEntity = this.enemies.find((e) => e.kind === 'malakor');
    const inBossSanctum = this.sealShattered && Math.hypot(this.playerPos.x, this.playerPos.z - -102) < 28;
    const showBoss =
      this.phase === 'playing' &&
      bossEntity &&
      bossEntity.state !== 'dead' &&
      (this.actIndex === 4 || inBossSanctum);

    const markers: MinimapMarker[] = [];
    for (const br of this.world.braziers) {
      markers.push({
        x: br.position.x,
        z: br.position.z,
        kind: br.lit ? 'shrine_lit' : 'shrine_unlit',
      });
    }
    if (!this.sealShattered) {
      markers.push({ x: 0, z: -58.5, kind: 'gate' });
    }
    for (const en of this.enemies) {
      if (en.state === 'dead') continue;
      markers.push({
        x: en.pos.x,
        z: en.pos.z,
        kind: en.kind === 'malakor' ? 'boss' : 'enemy',
      });
    }

    const cutsceneData: CutsceneState | null =
      this.phase === 'cutscene' && this.cutsceneShot < OPENING_SHOTS.length
        ? {
            shotIndex: this.cutsceneShot,
            totalShots: OPENING_SHOTS.length,
            speaker: OPENING_SHOTS[this.cutsceneShot].speaker,
            subtitle: OPENING_SHOTS[this.cutsceneShot].subtitle,
          }
        : null;

    this.onHudUpdate({
      phase: this.phase,
      difficulty: this.difficulty,
      hp: this.hp,
      maxHp: this.maxHp,
      fury: this.fury,
      maxFury: this.maxFury,
      wrathActive: this.wrathActive,
      wrathRemaining: this.wrathRemaining,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      score: this.score,
      kills: this.kills,
      parries: this.parries,
      elapsedSeconds: this.runElapsed,
      actIndex: this.actIndex,
      actTitle: obj.title,
      regionName: getRegionName(this.playerPos.x, this.playerPos.z),
      objective: obj.objective,
      missionTimeLeft: this.missionTimeLeft,
      defeatTitle: this.defeatTitle,
      defeatReason: this.defeatReason,
      shrinesLit: this.world.braziers.filter((b) => b.lit).length,
      shrinesTotal: this.world.braziers.length,
      loreBanner: this.loreBanner,
      boss: showBoss
        ? {
            name: 'Malakor',
            title: 'The Sundered Regent',
            hp: bossEntity.hp,
            maxHp: bossEntity.maxHp,
            phase: bossEntity.bossPhase,
          }
        : null,
      interactPrompt: this.phase === 'playing' ? this.findNearestInteractable() : null,
      cutscene: cutsceneData,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      minimapMarkers: markers,
      audioMuted: this.sound.isMuted(),
      shadowsEnabled: this.shadowsEnabled,
      parryFlash: this.parryFlash,
      damageFlash: this.damageFlash,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    for (const en of this.enemies) {
      this.scene.remove(en.rig.root);
      en.rig.dispose();
    }
    this.hero.dispose();
    this.world.dispose();
    this.wildlife.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.envMap.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.sound.dispose();
    this.renderer.dispose();

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
