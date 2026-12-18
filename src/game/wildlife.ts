import * as THREE from 'three';
import { AnimalVoiceKind } from './audio';
import { groundHeightAt } from './world';

const _toPlayer = new THREE.Vector3();
const _fleeDir = new THREE.Vector3();

type WildlifeBehavior = 'idle' | 'flee';

interface SquirrelActor {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  tailPivot: THREE.Group;
  headPivot: THREE.Group;
  pos: THREE.Vector3;
  homeX: number;
  homeZ: number;
  yaw: number;
  targetYaw: number;
  phase: number;
  behavior: WildlifeBehavior;
  fleeTimer: number;
  hopPhase: number;
  wanderTimer: number;
}

interface BirdActor {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  bodyPivot: THREE.Group;
  pos: THREE.Vector3;
  perchX: number;
  perchZ: number;
  yaw: number;
  altitude: number;
  vy: number;
  speed: number;
  phase: number;
  behavior: WildlifeBehavior;
  fleeTimer: number;
  hopTimer: number;
  isCrow: boolean;
}

interface FlutterActor {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  pos: THREE.Vector3;
  anchorX: number;
  anchorZ: number;
  hoverAlt: number;
  yaw: number;
  phase: number;
  speed: number;
  fleeBoost: number;
  isDragonfly: boolean;
}

interface BeetleActor {
  root: THREE.Group;
  legsGroup: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  phase: number;
  fleeTimer: number;
  wanderTimer: number;
}

interface FlyActor {
  root: THREE.Group;
  wingsMesh: THREE.Mesh;
  pos: THREE.Vector3;
  anchorX: number;
  anchorZ: number;
  phase: number;
  fleeOffset: THREE.Vector3;
}

/**
 * Non-interactive ambient open-world wildlife system.
 * Squirrels, crows/sparrows, butterflies, dragonflies, beetles, and dusk flies
 * roam naturally and scatter/flee with articulated animations when Kaelen nears,
 * without any collision blocking or target lock-on.
 */
export class WildlifeSystem {
  private group = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  private squirrels: SquirrelActor[] = [];
  private birds: BirdActor[] = [];
  private flutters: FlutterActor[] = [];
  private beetles: BeetleActor[] = [];
  private flies: FlyActor[] = [];
  private ambientTimer = 2.2;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    // Shared Materials
    const russetFurMat = new THREE.MeshStandardMaterial({ color: 0x8a4722, roughness: 0.88 });
    const bellyFurMat = new THREE.MeshStandardMaterial({ color: 0xd8be9a, roughness: 0.9 });
    const darkEyeMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.25 });
    const crowMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.48, metalness: 0.22 });
    const sparrowMat = new THREE.MeshStandardMaterial({ color: 0x6f543c, roughness: 0.78 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xb98a3b, roughness: 0.45 });
    const butterflyOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xe6842c,
      emissive: 0x3b1804,
      roughness: 0.45,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const butterflyBlueMat = new THREE.MeshStandardMaterial({
      color: 0x5ca4d8,
      emissive: 0x0b2438,
      roughness: 0.4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const dragonflyBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d7c74,
      roughness: 0.24,
      metalness: 0.65,
      clearcoat: 0.6,
    });
    const gossamerMat = new THREE.MeshBasicMaterial({
      color: 0xd8eef6,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beetleMat = new THREE.MeshPhysicalMaterial({
      color: 0x26482b,
      roughness: 0.22,
      metalness: 0.55,
      clearcoat: 0.85,
    });
    const flyMat = new THREE.MeshBasicMaterial({ color: 0x24201c });

    this.disposables.push(
      russetFurMat,
      bellyFurMat,
      darkEyeMat,
      crowMat,
      sparrowMat,
      beakMat,
      butterflyOrangeMat,
      butterflyBlueMat,
      dragonflyBodyMat,
      gossamerMat,
      beetleMat,
      flyMat,
    );

    // Shared Geometries
    const sqTorsoGeo = new THREE.SphereGeometry(0.14, 12, 10);
    sqTorsoGeo.scale(0.85, 0.95, 1.45);
    const sqBellyGeo = new THREE.SphereGeometry(0.105, 10, 8);
    sqBellyGeo.scale(0.82, 0.9, 1.25);
    const sqHeadGeo = new THREE.SphereGeometry(0.105, 12, 10);
    const sqEarGeo = new THREE.ConeGeometry(0.032, 0.085, 6);
    const sqEyeGeo = new THREE.SphereGeometry(0.018, 6, 6);
    const sqPawGeo = new THREE.SphereGeometry(0.036, 6, 6);
    const sqTailBaseGeo = new THREE.SphereGeometry(0.09, 10, 8);
    sqTailBaseGeo.scale(0.7, 1.75, 0.9);
    const sqTailTipGeo = new THREE.SphereGeometry(0.08, 10, 8);
    sqTailTipGeo.scale(0.72, 1.45, 0.85);

    const birdBodyGeo = new THREE.SphereGeometry(0.14, 12, 10);
    birdBodyGeo.scale(0.78, 0.78, 1.55);
    const birdHeadGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const birdBeakGeo = new THREE.ConeGeometry(0.028, 0.11, 6);
    birdBeakGeo.rotateX(Math.PI * 0.5);
    const birdWingGeo = new THREE.BoxGeometry(0.36, 0.022, 0.17);
    birdWingGeo.translate(0.18, 0, 0);
    const birdTailGeo = new THREE.BoxGeometry(0.14, 0.02, 0.18);

    // Sculpted butterfly wing shape
    const bWingShape = new THREE.Shape();
    bWingShape.moveTo(0, 0);
    bWingShape.quadraticCurveTo(0.16, 0.15, 0.17, 0.05);
    bWingShape.quadraticCurveTo(0.12, -0.02, 0.09, -0.06);
    bWingShape.quadraticCurveTo(0.14, -0.14, 0.04, -0.16);
    bWingShape.quadraticCurveTo(0.01, -0.08, 0, 0);
    const butterflyWingGeo = new THREE.ShapeGeometry(bWingShape, 6);
    butterflyWingGeo.rotateX(-Math.PI * 0.5);
    const insectBodyGeo = new THREE.CylinderGeometry(0.012, 0.01, 0.12, 6);
    insectBodyGeo.rotateX(Math.PI * 0.5);

    const dfAbdomenGeo = new THREE.CylinderGeometry(0.01, 0.014, 0.24, 6);
    dfAbdomenGeo.rotateX(Math.PI * 0.5);
    const dfWingGeo = new THREE.PlaneGeometry(0.22, 0.048);
    dfWingGeo.rotateX(-Math.PI * 0.5);
    dfWingGeo.translate(0.11, 0, 0);

    const beetleShellGeo = new THREE.SphereGeometry(0.065, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    beetleShellGeo.scale(0.85, 0.72, 1.32);
    const beetleLegGeo = new THREE.BoxGeometry(0.16, 0.012, 0.014);

    const flyBodyGeo = new THREE.SphereGeometry(0.022, 6, 6);
    const flyWingGeo = new THREE.PlaneGeometry(0.085, 0.028);
    flyWingGeo.rotateX(-Math.PI * 0.5);

    this.disposables.push(
      sqTorsoGeo,
      sqBellyGeo,
      sqHeadGeo,
      sqEarGeo,
      sqEyeGeo,
      sqPawGeo,
      sqTailBaseGeo,
      sqTailTipGeo,
      birdBodyGeo,
      birdHeadGeo,
      birdBeakGeo,
      birdWingGeo,
      birdTailGeo,
      butterflyWingGeo,
      insectBodyGeo,
      dfAbdomenGeo,
      dfWingGeo,
      beetleShellGeo,
      beetleLegGeo,
      flyBodyGeo,
      flyWingGeo,
    );

    const density = isSoftwareGl ? 0.55 : 1.0;
    const squirrelCount = Math.round(14 * density);
    const birdCount = Math.round(14 * density);
    const flutterCount = Math.round(24 * density);
    const beetleCount = Math.round(10 * density);
    const flyCount = Math.round(10 * density);

    // 1. Spawn Squirrels along forest meadows & outer groves
    for (let i = 0; i < squirrelCount; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const rad = 24 + ((i * 17) % 86);
      const sx = Math.cos(angle) * rad;
      const sz = Math.sin(angle) * rad;
      const sy = groundHeightAt(sx, sz);

      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const torso = new THREE.Mesh(sqTorsoGeo, russetFurMat);
      torso.position.set(0, 0.14, 0);
      const belly = new THREE.Mesh(sqBellyGeo, bellyFurMat);
      belly.position.set(0, 0.11, -0.02);
      bodyPivot.add(torso, belly);

      for (const px of [-0.075, 0.075]) {
        for (const pz of [-0.11, 0.1]) {
          const paw = new THREE.Mesh(sqPawGeo, russetFurMat);
          paw.position.set(px, 0.036, pz);
          bodyPivot.add(paw);
        }
      }

      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.24, -0.15);
      const head = new THREE.Mesh(sqHeadGeo, russetFurMat);
      headPivot.add(head);
      for (const ex of [-0.055, 0.055]) {
        const ear = new THREE.Mesh(sqEarGeo, russetFurMat);
        ear.position.set(ex, 0.11, 0.02);
        const eye = new THREE.Mesh(sqEyeGeo, darkEyeMat);
        eye.position.set(ex * 1.18, 0.025, -0.075);
        headPivot.add(ear, eye);
      }
      bodyPivot.add(headPivot);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.17, 0.16);
      const tailLower = new THREE.Mesh(sqTailBaseGeo, russetFurMat);
      tailLower.position.set(0, 0.13, 0.04);
      tailLower.rotation.x = 0.26;
      const tailUpper = new THREE.Mesh(sqTailTipGeo, russetFurMat);
      tailUpper.position.set(0, 0.28, 0.01);
      tailUpper.rotation.x = -0.35;
      tailPivot.add(tailLower, tailUpper);
      bodyPivot.add(tailPivot);

      root.position.set(sx, sy, sz);
      this.group.add(root);

      this.squirrels.push({
        root,
        bodyPivot,
        tailPivot,
        headPivot,
        pos: new THREE.Vector3(sx, sy, sz),
        homeX: sx,
        homeZ: sz,
        yaw: i * 1.1,
        targetYaw: i * 1.1,
        phase: i * 1.7,
        behavior: 'idle',
        fleeTimer: 0,
        hopPhase: 0,
        wanderTimer: 1 + (i % 4),
      });
    }

    // 2. Spawn Crows & Sparrows around shrines, ruins, bridge, and fields
    const birdSpots: Array<[number, number, boolean]> = [
      [-14, 52, true],
      [16, 48, false],
      [-48, 12, true],
      [-64, 6, false],
      [52, 14, true],
      [66, -2, true],
      [76, 6.2, false],
      [92, 6.0, true],
      [-8, -16, true],
      [12, -22, false],
      [-98, -20, true],
      [108, -12, false],
      [-22, 26, false],
      [24, -40, true],
    ];
    for (let i = 0; i < Math.min(birdCount, birdSpots.length); i++) {
      const [bx, bz, isCrow] = birdSpots[i];
      const by = groundHeightAt(bx, bz);
      const scale = isCrow ? 1.15 : 0.72;
      const mat = isCrow ? crowMat : sparrowMat;

      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      bodyPivot.scale.setScalar(scale);
      root.add(bodyPivot);

      const body = new THREE.Mesh(birdBodyGeo, mat);
      body.position.set(0, 0.14, 0);
      body.rotation.x = 0.18;
      const head = new THREE.Mesh(birdHeadGeo, mat);
      head.position.set(0, 0.25, -0.16);
      const beak = new THREE.Mesh(birdBeakGeo, isCrow ? crowMat : beakMat);
      beak.position.set(0, 0.24, -0.27);
      const tail = new THREE.Mesh(birdTailGeo, mat);
      tail.position.set(0, 0.13, 0.22);
      tail.rotation.x = -0.22;
      bodyPivot.add(body, head, beak, tail);

      const leftWing = new THREE.Group();
      leftWing.position.set(0.08, 0.18, -0.02);
      const lwMesh = new THREE.Mesh(birdWingGeo, mat);
      leftWing.add(lwMesh);
      bodyPivot.add(leftWing);

      const rightWing = new THREE.Group();
      rightWing.position.set(-0.08, 0.18, -0.02);
      const rwMesh = new THREE.Mesh(birdWingGeo, mat);
      rwMesh.scale.x = -1;
      rightWing.add(rwMesh);
      bodyPivot.add(rightWing);

      root.position.set(bx, by, bz);
      this.group.add(root);

      this.birds.push({
        root,
        leftWing,
        rightWing,
        bodyPivot,
        pos: new THREE.Vector3(bx, by, bz),
        perchX: bx,
        perchZ: bz,
        yaw: i * 1.4,
        altitude: 0,
        vy: 0,
        speed: isCrow ? 9.5 : 8.2,
        phase: i * 2.1,
        behavior: 'idle',
        fleeTimer: 0,
        hopTimer: 0.5 + (i % 3),
        isCrow,
      });
    }

    // 3. Spawn Butterflies (meadows) & Dragonflies (riverbanks & reeds)
    for (let i = 0; i < flutterCount; i++) {
      const isDragonfly = i % 3 === 0;
      const ax = isDragonfly
        ? 82 + ((i * 7) % 14) - 7
        : Math.cos(i * 2.399) * (16 + ((i * 11) % 68));
      const az = isDragonfly ? -48 + i * 4.5 : Math.sin(i * 2.399) * (16 + ((i * 11) % 68));
      const baseH = Math.max(0.2, groundHeightAt(ax, az));
      const hoverAlt = isDragonfly ? 0.9 + (i % 3) * 0.45 : 0.75 + (i % 4) * 0.35;

      const root = new THREE.Group();
      const body = new THREE.Mesh(
        isDragonfly ? dfAbdomenGeo : insectBodyGeo,
        isDragonfly ? dragonflyBodyMat : flyMat,
      );
      root.add(body);

      const leftWing = new THREE.Group();
      const rightWing = new THREE.Group();
      if (isDragonfly) {
        const lw1 = new THREE.Mesh(dfWingGeo, gossamerMat);
        lw1.rotation.y = 0.14;
        const lw2 = new THREE.Mesh(dfWingGeo, gossamerMat);
        lw2.position.z = 0.045;
        lw2.rotation.y = -0.14;
        leftWing.add(lw1, lw2);

        const rw1 = new THREE.Mesh(dfWingGeo, gossamerMat);
        rw1.scale.x = -1;
        rw1.rotation.y = -0.14;
        const rw2 = new THREE.Mesh(dfWingGeo, gossamerMat);
        rw2.scale.x = -1;
        rw2.position.z = 0.045;
        rw2.rotation.y = 0.14;
        rightWing.add(rw1, rw2);
      } else {
        const bMat = i % 2 === 0 ? butterflyOrangeMat : butterflyBlueMat;
        const lw = new THREE.Mesh(butterflyWingGeo, bMat);
        leftWing.add(lw);
        const rw = new THREE.Mesh(butterflyWingGeo, bMat);
        rw.scale.x = -1;
        rightWing.add(rw);
      }
      root.add(leftWing, rightWing);
      root.position.set(ax, baseH + hoverAlt, az);
      this.group.add(root);

      this.flutters.push({
        root,
        leftWing,
        rightWing,
        pos: new THREE.Vector3(ax, baseH + hoverAlt, az),
        anchorX: ax,
        anchorZ: az,
        hoverAlt,
        yaw: i * 0.9,
        phase: i * 1.3,
        speed: isDragonfly ? 4.2 : 2.4,
        fleeBoost: 0,
        isDragonfly,
      });
    }

    // 4. Spawn Forest Beetles on stonework & earth
    for (let i = 0; i < beetleCount; i++) {
      const a = (i * 2.1) % (Math.PI * 2);
      const r = 12 + ((i * 15) % 62);
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      const by = groundHeightAt(bx, bz);

      const root = new THREE.Group();
      const shell = new THREE.Mesh(beetleShellGeo, beetleMat);
      shell.position.y = 0.02;
      root.add(shell);
      const legsGroup = new THREE.Group();
      for (const lz of [-0.04, 0, 0.04]) {
        const leg = new THREE.Mesh(beetleLegGeo, flyMat);
        leg.position.set(0, 0.015, lz);
        legsGroup.add(leg);
      }
      root.add(legsGroup);
      root.position.set(bx, by, bz);
      this.group.add(root);

      this.beetles.push({
        root,
        legsGroup,
        pos: new THREE.Vector3(bx, by, bz),
        yaw: i * 1.7,
        phase: i * 2.3,
        fleeTimer: 0,
        wanderTimer: 1 + (i % 3),
      });
    }

    // 5. Spawn Dusk Flies near riverbanks & ruins
    for (let i = 0; i < flyCount; i++) {
      const fx = i % 2 === 0 ? 74 + (i % 5) * 4 : -12 + ((i * 13) % 28);
      const fz = -24 + i * 7.5;
      const fy = Math.max(0.4, groundHeightAt(fx, fz)) + 1.1;

      const root = new THREE.Group();
      const body = new THREE.Mesh(flyBodyGeo, flyMat);
      const wingsMesh = new THREE.Mesh(flyWingGeo, gossamerMat);
      wingsMesh.position.y = 0.018;
      root.add(body, wingsMesh);
      root.position.set(fx, fy, fz);
      this.group.add(root);

      this.flies.push({
        root,
        wingsMesh,
        pos: new THREE.Vector3(fx, fy, fz),
        anchorX: fx,
        anchorZ: fz,
        phase: i * 1.9,
        fleeOffset: new THREE.Vector3(),
      });
    }

    scene.add(this.group);
  }

  public update(
    playerPos: THREE.Vector3,
    camYaw: number,
    _playerSpeed: number,
    elapsed: number,
    dt: number,
    onVoice?: (kind: AnimalVoiceKind, pan: number, distance: number) => void,
  ) {
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    const computePan = (dx: number, dz: number, dist: number) =>
      dist > 0.05 ? (dx * rightX + dz * rightZ) / Math.max(dist, 4) : 0;

    // Occasional distant ambient bird call across the valley
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0 && onVoice && this.birds.length > 0) {
      this.ambientTimer = 3.8 + Math.abs(Math.sin(elapsed * 1.7)) * 3.5;
      let nearest: BirdActor | null = null;
      let nearestDist = 32;
      for (const b of this.birds) {
        const d = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z);
        if (d > 5 && d < nearestDist) {
          nearestDist = d;
          nearest = b;
        }
      }
      if (nearest) {
        const dx = nearest.pos.x - playerPos.x;
        const dz = nearest.pos.z - playerPos.z;
        const voice: AnimalVoiceKind = nearest.isCrow
          ? (Math.sin(elapsed) > 0 ? 'crow' : 'raven')
          : 'sparrow';
        onVoice(voice, computePan(dx, dz, nearestDist), nearestDist);
      }
    }

    // 1. Squirrels: forage & twitch tail, bolt away in bounding hops when Kaelen nears
    for (const sq of this.squirrels) {
      _toPlayer.subVectors(sq.pos, playerPos);
      _toPlayer.y = 0;
      const distSq = _toPlayer.lengthSq();

      if (distSq < 9.5 * 9.5) {
        const wasIdle = sq.behavior !== 'flee';
        sq.behavior = 'flee';
        sq.fleeTimer = 2.6;
        if (distSq > 0.001) {
          _fleeDir.copy(_toPlayer).normalize();
          sq.targetYaw = Math.atan2(-_fleeDir.x, -_fleeDir.z);
        }
        if (wasIdle && onVoice) {
          const d = Math.sqrt(distSq);
          onVoice('squirrel', computePan(_toPlayer.x, _toPlayer.z, d), d);
        }
      }

      if (sq.behavior === 'flee') {
        sq.fleeTimer -= dt;
        const speed = 7.4;
        sq.pos.x += -Math.sin(sq.yaw) * speed * dt;
        sq.pos.z += -Math.cos(sq.yaw) * speed * dt;
        const r = Math.hypot(sq.pos.x, sq.pos.z);
        if (r > 135) {
          sq.pos.x *= 135 / r;
          sq.pos.z *= 135 / r;
          sq.targetYaw += Math.PI * 0.7;
        }
        sq.hopPhase += dt * 15.5;
        const hopY = Math.abs(Math.sin(sq.hopPhase)) * 0.42;
        sq.pos.y = groundHeightAt(sq.pos.x, sq.pos.z);
        sq.root.position.set(sq.pos.x, sq.pos.y + hopY, sq.pos.z);
        sq.bodyPivot.rotation.x = Math.cos(sq.hopPhase) * 0.28;
        sq.tailPivot.rotation.x = 0.75 + Math.sin(sq.hopPhase * 2) * 0.18;
        sq.headPivot.rotation.x = 0.12;
        if (sq.fleeTimer <= 0 && distSq > 17 * 17) {
          sq.behavior = 'idle';
          sq.homeX = sq.pos.x;
          sq.homeZ = sq.pos.z;
        }
      } else {
        sq.wanderTimer -= dt;
        if (sq.wanderTimer <= 0) {
          sq.wanderTimer = 1.6 + Math.sin(elapsed * 0.7 + sq.phase) * 0.9;
          sq.targetYaw = sq.yaw + (Math.sin(elapsed * 3.1 + sq.phase) > 0 ? 0.9 : -0.9);
        }
        const t = elapsed + sq.phase;
        sq.pos.y = groundHeightAt(sq.pos.x, sq.pos.z);
        sq.root.position.set(sq.pos.x, sq.pos.y, sq.pos.z);
        sq.bodyPivot.rotation.x = -0.18 + Math.sin(t * 2.2) * 0.06;
        sq.tailPivot.rotation.x = -0.05 + Math.sin(t * 7.5) * 0.22;
        sq.headPivot.rotation.x = Math.sin(t * 4.5) * 0.14;
      }

      let diff = sq.targetYaw - sq.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      sq.yaw += diff * (1 - Math.exp(-10 * dt));
      sq.root.rotation.y = sq.yaw;
    }

    // 2. Crows & Sparrows: perch/hop on ground, burst skyward with rapid wingbeats when approached
    for (const b of this.birds) {
      _toPlayer.subVectors(b.pos, playerPos);
      _toPlayer.y = 0;
      const distSq = _toPlayer.lengthSq();

      if (distSq < 10.5 * 10.5 && b.behavior !== 'flee') {
        b.behavior = 'flee';
        b.fleeTimer = 4.2 + (b.phase % 1.5);
        b.vy = 5.4 + (b.phase % 1.4);
        if (distSq > 0.001) {
          _fleeDir.copy(_toPlayer).normalize();
          b.yaw = Math.atan2(-_fleeDir.x, -_fleeDir.z) + Math.sin(b.phase) * 0.45;
        }
        if (onVoice) {
          const d = Math.sqrt(distSq);
          const v: AnimalVoiceKind = b.isCrow ? (b.phase % 2 > 1 ? 'raven' : 'crow') : 'sparrow';
          onVoice(v, computePan(_toPlayer.x, _toPlayer.z, d), d);
        }
      }

      if (b.behavior === 'flee') {
        b.fleeTimer -= dt;
        const targetAlt = b.isCrow ? 13.5 : 9.5;
        if (b.fleeTimer > 1.3) {
          b.altitude = THREE.MathUtils.damp(b.altitude, targetAlt, 2.2, dt);
          b.yaw += Math.sin(elapsed * 1.1 + b.phase) * 0.65 * dt;
        } else {
          b.altitude = THREE.MathUtils.damp(b.altitude, 0, 1.9, dt);
        }
        b.pos.x += -Math.sin(b.yaw) * b.speed * dt;
        b.pos.z += -Math.cos(b.yaw) * b.speed * dt;
        const r = Math.hypot(b.pos.x, b.pos.z);
        if (r > 136) {
          b.yaw += Math.PI * 0.85;
          b.pos.x *= 136 / r;
          b.pos.z *= 136 / r;
        }
        const groundY = groundHeightAt(b.pos.x, b.pos.z);
        b.pos.y = groundY + b.altitude;
        b.root.position.copy(b.pos);
        b.root.rotation.y = b.yaw;

        const flap = Math.sin(elapsed * (b.isCrow ? 15 : 22) + b.phase) * 0.92;
        b.leftWing.rotation.z = flap;
        b.rightWing.rotation.z = -flap;
        b.bodyPivot.rotation.x = b.fleeTimer > 1.3 ? -0.18 : 0.14;

        if (b.fleeTimer <= 0 && b.altitude < 0.18 && distSq > 18 * 18) {
          b.behavior = 'idle';
          b.altitude = 0;
          b.perchX = b.pos.x;
          b.perchZ = b.pos.z;
        }
      } else {
        b.hopTimer -= dt;
        const hopCycle = Math.max(0, Math.sin((elapsed + b.phase) * 3.5));
        const tinyHop = b.hopTimer < 0.25 ? hopCycle * 0.16 : 0;
        if (b.hopTimer <= 0) {
          b.hopTimer = 1.4 + Math.abs(Math.sin(b.phase + elapsed)) * 2.2;
          b.yaw += Math.sin(elapsed * 2.3 + b.phase) * 0.85;
        }
        b.pos.y = groundHeightAt(b.pos.x, b.pos.z);
        b.root.position.set(b.pos.x, b.pos.y + tinyHop, b.pos.z);
        b.root.rotation.y = b.yaw;
        b.leftWing.rotation.z = -0.78;
        b.rightWing.rotation.z = 0.78;
        b.bodyPivot.rotation.x = Math.sin(elapsed * 5.2 + b.phase) * 0.12;
      }
    }

    // 3. Butterflies & Dragonflies: flutter over meadows/river, dart outward on approach
    for (const fl of this.flutters) {
      _toPlayer.subVectors(fl.pos, playerPos);
      _toPlayer.y = 0;
      const distSq = _toPlayer.lengthSq();
      if (distSq < 6.8 * 6.8) {
        const wasCalm = fl.fleeBoost < 0.15;
        fl.fleeBoost = Math.min(1.0, fl.fleeBoost + dt * 4.5);
        if (distSq > 0.001) {
          _fleeDir.copy(_toPlayer).normalize();
          fl.pos.addScaledVector(_fleeDir, 7.2 * dt);
          fl.yaw = Math.atan2(-_fleeDir.x, -_fleeDir.z);
        }
        if (wasCalm && fl.isDragonfly && onVoice) {
          const d = Math.sqrt(distSq);
          onVoice('insect', computePan(_toPlayer.x, _toPlayer.z, d), d);
        }
      } else {
        fl.fleeBoost = Math.max(0, fl.fleeBoost - dt * 0.9);
        const orbitT = elapsed * (fl.isDragonfly ? 1.5 : 0.75) + fl.phase;
        const targetX = fl.anchorX + Math.sin(orbitT) * (fl.isDragonfly ? 3.2 : 2.1);
        const targetZ = fl.anchorZ + Math.cos(orbitT * 1.3) * (fl.isDragonfly ? 2.8 : 2.1);
        fl.pos.x = THREE.MathUtils.damp(fl.pos.x, targetX, 1.4, dt);
        fl.pos.z = THREE.MathUtils.damp(fl.pos.z, targetZ, 1.4, dt);
        fl.yaw = Math.atan2(-(targetX - fl.pos.x), -(targetZ - fl.pos.z));
      }

      const groundY = Math.max(0.1, groundHeightAt(fl.pos.x, fl.pos.z));
      const bob = Math.sin(elapsed * (fl.isDragonfly ? 6.5 : 4.8) + fl.phase) * 0.24;
      const fleeClimb = fl.fleeBoost * 1.65;
      fl.pos.y = groundY + fl.hoverAlt + bob + fleeClimb;
      fl.root.position.copy(fl.pos);
      fl.root.rotation.y = fl.yaw;

      const wingSpeed = fl.isDragonfly ? 38 : 15 + fl.fleeBoost * 14;
      const flapAmp = fl.isDragonfly ? 0.36 : 0.88;
      const flap = Math.sin(elapsed * wingSpeed + fl.phase) * flapAmp;
      fl.leftWing.rotation.z = flap;
      fl.rightWing.rotation.z = -flap;
    }

    // 4. Forest Beetles: scurry across ground, scatter briskly when Kaelen steps near
    for (const bt of this.beetles) {
      _toPlayer.subVectors(bt.pos, playerPos);
      _toPlayer.y = 0;
      const distSq = _toPlayer.lengthSq();
      if (distSq < 5.5 * 5.5) {
        const wasCalm = bt.fleeTimer <= 0;
        bt.fleeTimer = 1.8;
        if (distSq > 0.001) {
          _fleeDir.copy(_toPlayer).normalize();
          bt.yaw = Math.atan2(-_fleeDir.x, -_fleeDir.z);
        }
        if (wasCalm && onVoice) {
          const d = Math.sqrt(distSq);
          onVoice('beetle', computePan(_toPlayer.x, _toPlayer.z, d), d);
        }
      }

      if (bt.fleeTimer > 0) {
        bt.fleeTimer -= dt;
        bt.pos.x += -Math.sin(bt.yaw) * 3.4 * dt;
        bt.pos.z += -Math.cos(bt.yaw) * 3.4 * dt;
      } else {
        bt.wanderTimer -= dt;
        if (bt.wanderTimer <= 0) {
          bt.wanderTimer = 1.5 + (bt.phase % 2);
          bt.yaw += Math.sin(elapsed * 1.7 + bt.phase) * 1.1;
        }
        bt.pos.x += -Math.sin(bt.yaw) * 0.65 * dt;
        bt.pos.z += -Math.cos(bt.yaw) * 0.65 * dt;
      }

      const r = Math.hypot(bt.pos.x, bt.pos.z);
      if (r > 136) {
        bt.pos.x *= 136 / r;
        bt.pos.z *= 136 / r;
        bt.yaw += Math.PI;
      }
      bt.pos.y = groundHeightAt(bt.pos.x, bt.pos.z);
      bt.root.position.copy(bt.pos);
      bt.root.rotation.y = bt.yaw;
      bt.legsGroup.rotation.y = Math.sin(elapsed * (bt.fleeTimer > 0 ? 34 : 16) + bt.phase) * 0.18;
    }

    // 5. Dusk Flies: erratic figure-8 hovering, burst away from player wake
    for (const fl of this.flies) {
      _toPlayer.subVectors(fl.pos, playerPos);
      _toPlayer.y = 0;
      const distSq = _toPlayer.lengthSq();
      if (distSq < 5.2 * 5.2 && distSq > 0.001) {
        if (fl.fleeOffset.lengthSq() < 0.05 && onVoice) {
          const d = Math.sqrt(distSq);
          onVoice('insect', computePan(_toPlayer.x, _toPlayer.z, d), d);
        }
        _fleeDir.copy(_toPlayer).normalize();
        fl.fleeOffset.addScaledVector(_fleeDir, 8.5 * dt);
        fl.fleeOffset.y = Math.min(2.2, fl.fleeOffset.y + 3.0 * dt);
      } else {
        fl.fleeOffset.multiplyScalar(Math.exp(-1.5 * dt));
      }

      const t = elapsed * 2.8 + fl.phase;
      const cx = fl.anchorX + Math.sin(t) * 1.15 + fl.fleeOffset.x;
      const cz = fl.anchorZ + Math.sin(t * 2.0) * 0.75 + fl.fleeOffset.z;
      const cy = Math.max(0.2, groundHeightAt(cx, cz)) + 1.05 + Math.cos(t * 1.7) * 0.25 + fl.fleeOffset.y;
      fl.pos.set(cx, cy, cz);
      fl.root.position.copy(fl.pos);
      fl.wingsMesh.rotation.z = Math.sin(elapsed * 45 + fl.phase) * 0.45;
    }
  }

  public dispose() {
    this.group.parent?.remove(this.group);
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
