import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

interface Shockwave {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  active: boolean;
  life: number;
  maxLife: number;
  maxRadius: number;
}

const MAX_PARTICLES = 180;
const MAX_SHOCKWAVES = 10;
const _dummy = new THREE.Object3D();

/**
 * Pooled 3D particle and shockwave system.
 * Uses a single InstancedMesh for all sparks/embers/dust (1 draw call, zero per-frame GC).
 */
export class ParticlePool {
  private instanced: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private group = new THREE.Group();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.IcosahedronGeometry(0.095, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.instanced = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.instanced.frustumCulled = false;
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 1,
        gravity: 9.8,
        color: new THREE.Color(0xff9b3d),
      });
      this.instanced.setMatrixAt(i, zeroMat);
      this.instanced.setColorAt(i, new THREE.Color(0xff9b3d));
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
    this.group.add(this.instanced);

    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 36);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xff8c2b,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(ringGeo, rMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        mesh,
        active: false,
        life: 0,
        maxLife: 0.45,
        maxRadius: 5,
      });
    }

    scene.add(this.group);
  }

  public spawnBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: number,
    speed = 6,
    scale = 1,
    gravity = 11,
  ) {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(origin);
        const theta = Math.random() * Math.PI * 2;
        const up = 0.25 + Math.random() * 0.85;
        const sp = speed * (0.45 + Math.random() * 0.85);
        p.vel.set(Math.cos(theta) * sp * 0.8, up * sp, Math.sin(theta) * sp * 0.8);
        p.life = 0;
        p.maxLife = 0.28 + Math.random() * 0.35;
        p.scale = scale * (0.7 + Math.random() * 0.7);
        p.gravity = gravity;
        p.color.setHex(colorHex);
        this.instanced.setColorAt(i, p.color);
        spawned++;
      }
    }
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }
  }

  public spawnShockwave(origin: THREE.Vector3, colorHex: number, maxRadius = 5.2, duration = 0.42) {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) {
        sw.active = true;
        sw.life = 0;
        sw.maxLife = duration;
        sw.maxRadius = maxRadius;
        sw.mesh.position.set(origin.x, origin.y + 0.08, origin.z);
        sw.mesh.scale.setScalar(0.35);
        sw.mesh.material.color.setHex(colorHex);
        sw.mesh.material.opacity = 0.9;
        sw.mesh.visible = true;
        break;
      }
    }
  }

  public update(dt: number) {
    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.instanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(p.scale * t);
      _dummy.updateMatrix();
      this.instanced.setMatrixAt(i, _dummy.matrix);
    }
    if (anyDirty) {
      this.instanced.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.life += dt;
      const ratio = sw.life / sw.maxLife;
      if (ratio >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const ease = 1 - Math.pow(1 - ratio, 3);
      sw.mesh.scale.setScalar(0.4 + ease * sw.maxRadius);
      sw.mesh.material.opacity = (1 - ratio) * 0.85;
    }
  }

  public dispose() {
    this.instanced.geometry.dispose();
    (this.instanced.material as THREE.Material).dispose();
    if (this.shockwaves.length > 0) {
      this.shockwaves[0].mesh.geometry.dispose();
      for (const sw of this.shockwaves) {
        sw.mesh.material.dispose();
      }
    }
  }
}
