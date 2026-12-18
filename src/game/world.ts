import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GameTextures } from './textures';

export interface BrazierNode {
  id: string;
  name: string;
  position: THREE.Vector3;
  lit: boolean;
  flameMesh: THREE.Mesh;
  haloMesh: THREE.Sprite;
  light: THREE.PointLight | null;
}

export interface WorldHandles {
  group: THREE.Group;
  braziers: BrazierNode[];
  gateBarrier: THREE.Mesh;
  gateRuneMesh: THREE.Mesh;
  gateOpen: boolean;
  openGate: () => void;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

export function groundHeightAt(x: number, z: number): number {
  const rolling =
    Math.sin(x * 0.045) * Math.cos(z * 0.042) * 2.25 +
    Math.sin(x * 0.11 + z * 0.08) * 0.52 +
    Math.cos(x * 0.23 - z * 0.19) * 0.16;

  const flattenWeight = (cx: number, cz: number, innerR: number, outerR: number) => {
    const d = Math.hypot(x - cx, z - cz);
    if (d <= innerR) return 1;
    if (d >= outerR) return 0;
    const t = (d - innerR) / (outerR - innerR);
    return 1 - t * t * (3 - 2 * t);
  };

  const wSpawn = flattenWeight(0, 72, 12, 24);
  const wWest = flattenWeight(-56, 8, 16, 30);
  const wEast = flattenWeight(58, 6, 16, 30);
  const wCenter = flattenWeight(0, -10, 16, 30);
  const wWatchtower = flattenWeight(116, -6, 13, 25);
  const wGrove = flattenWeight(-112, -26, 13, 25);

  let h = rolling * (1 - Math.max(wSpawn, wWest, wEast, wCenter, wWatchtower, wGrove));
  h +=
    wSpawn * 0.6 +
    wWest * 1.4 +
    wEast * 1.1 +
    wCenter * 0.4 +
    wWatchtower * 2.0 +
    wGrove * 1.6;

  // Carve Eastern River Gorge Channel
  const riverCenterX = 84 + (z + 18) * 0.14;
  const distRiver = Math.abs(x - riverCenterX);
  if (distRiver < 15.5 && z > -130 && z < 105) {
    const t = THREE.MathUtils.clamp(1 - distRiver / 15.5, 0, 1);
    const gorgeCut = t * t * (3 - 2 * t);
    h = THREE.MathUtils.lerp(h, -2.4, gorgeCut * 0.92);
  }

  // Walkable Arched Stone Bridge deck across Eastern Mountain River
  if (x >= 68 && x <= 100 && Math.abs(z - 6) < 4.5) {
    const bt = (x - 68) / 32;
    const bridgeH = 1.15 + Math.sin(bt * Math.PI) * 1.7;
    const sideBlend =
      Math.abs(z - 6) <= 3.1 ? 1 : THREE.MathUtils.clamp(1 - (Math.abs(z - 6) - 3.1) / 1.4, 0, 1);
    h = THREE.MathUtils.lerp(h, bridgeH, sideBlend);
  }

  if (z <= -42 && z >= -78 && Math.abs(x) < 16) {
    const rampT = THREE.MathUtils.clamp((-42 - z) / 36, 0, 1);
    const rampH = THREE.MathUtils.lerp(0.4, 9.0, rampT);
    const sideFade =
      Math.abs(x) <= 9.5 ? 1 : THREE.MathUtils.clamp(1 - (Math.abs(x) - 9.5) / 6.5, 0, 1);
    h = THREE.MathUtils.lerp(h, rampH, sideFade);
  }

  if (z < -76) {
    const wCitadel = flattenWeight(0, -102, 25, 44);
    h = THREE.MathUtils.lerp(h, 9.0, wCitadel);
  }

  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > 158) {
    h += Math.pow((distFromCenter - 158) * 0.14, 1.45);
  }

  return h;
}

export function getRegionName(x: number, z: number): string {
  if (z < -74 && z > -130 && Math.hypot(x, z - -102) < 28) {
    return 'Obsidian Citadel · Sundered Throne';
  }
  if (z <= -126) return 'Northern Citadel Back-Ridge';
  if (z < -42 && z >= -74 && Math.abs(x) < 15) return 'The Citadel Ascent';
  if (x >= 68 && x <= 100 && Math.abs(z - 6) < 7) return 'Gorge Stone Bridge';
  if (Math.hypot(x - 116, z - -6) < 24) return 'Eastern Watchtower Ridge';
  if (Math.hypot(x - -112, z - -26) < 24) return 'Western Elder Grove';
  if (Math.hypot(x - -56, z - 8) < 26) return 'Sunken Sun Temple';
  if (Math.hypot(x - 58, z - 6) < 26) return 'The Cinder Forge';
  if (Math.hypot(x, z - 72) < 22) return 'Memorial Pyre';
  if (Math.hypot(x, z - -10) < 24) return 'Ashen Basin Crossroads';
  return 'Highland Crags · Vale of Ash';
}

export function clampToWalkableBounds(
  x: number,
  z: number,
  gateOpen: boolean,
): { x: number; z: number } {
  let nx = x;
  let nz = z;

  if (!gateOpen) {
    if (nz < -57.5 && nz > -65 && Math.abs(nx) < 11.5) {
      nz = -57.5;
    }
    const cdx = nx;
    const cdz = nz - -102;
    const cr = Math.hypot(cdx, cdz);
    if (cr < 27.5 && cr > 0.001) {
      nx = (cdx / cr) * 27.5;
      nz = -102 + (cdz / cr) * 27.5;
    }
  }

  const r = Math.hypot(nx, nz);
  if (r > 154) {
    nx = (nx / r) * 154;
    nz = (nz / r) * 154;
  }

  return { x: nx, z: nz };
}

export const SUN_DIRECTION = new THREE.Vector3(0.48, 0.36, -0.8).normalize();

function buildSculptedMountainPeakGeo(seed: number, radius: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(2.2, radius, height, 18, 12, false);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const hNorm = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1);
    const angle = Math.atan2(z, x);

    const ridge =
      Math.abs(Math.sin(angle * 3.0 + seed)) * 0.28 +
      Math.sin(angle * 7.0 - seed * 1.7 + hNorm * 3.5) * 0.14 +
      Math.cos(hNorm * 11.0 + angle * 5.0) * 0.07;
    const radialScale = 1.0 + ridge * (1.0 - hNorm * 0.45);
    x *= radialScale;
    z *= radialScale;

    // Slight jagged ridge lean near summit
    x += Math.sin(seed + hNorm * 2.1) * 2.2 * hNorm;
    z += Math.cos(seed * 1.3 + hNorm * 1.8) * 2.2 * hNorm;
    pos.setXYZ(i, x, y, z);

    // Alpine cliff-to-frost vertex gradient
    if (hNorm > 0.72) {
      c.setHex(0xb4bec9); // weathered frost / mist rock
    } else if (hNorm > 0.35) {
      c.setHex(0x6c727a);
    } else {
      c.setHex(0x4a4f57);
    }
    cols[i * 3] = c.r;
    cols[i * 3 + 1] = c.g;
    cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildBoulderGeo(seed: number, radius: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const disp =
      1 +
      Math.sin(x * 2.3 + seed) * 0.14 +
      Math.cos(y * 3.1 - seed * 1.4) * 0.12 +
      Math.sin(z * 2.7 + seed * 0.7) * 0.14;
    pos.setXYZ(i, x * disp, y * disp * 0.78, z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

function createVolumetricFlameMaterial(
  uTime: { value: number },
  seedOffset: number,
  initialOpacity = 1.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime,
      uSeed: { value: seedOffset },
      uOpacity: { value: initialOpacity },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vHeight = clamp(position.y / 1.9, 0.0, 1.0);
        vec3 p = position;
        float sway = pow(vHeight, 1.5);
        p.x += sin(uTime * 5.2 + vHeight * 5.0 + uSeed) * 0.14 * sway
             + cos(uTime * 8.4 + vHeight * 9.0 + uSeed * 1.7) * 0.05 * sway;
        p.z += cos(uTime * 4.6 + vHeight * 4.6 - uSeed) * 0.12 * sway;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSeed;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(3.1, 7.4);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 flowUv = vec2(vUv.x * 3.5 + uSeed, vHeight * 2.8 - uTime * 2.4);
        float turb = fbm(flowUv);
        float detail = fbm(flowUv * 2.1 - vec2(0.0, uTime * 1.8));
        float licks = turb * 0.65 + detail * 0.35;

        float rim = pow(max(abs(dot(vNormalView, vViewDir)), 0.0), 1.35);
        float tipFade = smoothstep(1.0, 0.25, vHeight + (licks - 0.5) * 0.42);
        float baseFade = smoothstep(0.0, 0.16, vHeight);
        float alpha = clamp(tipFade * baseFade * (0.55 + rim * 0.75) * (0.55 + licks * 0.85), 0.0, 1.0) * uOpacity;

        vec3 coreCol = vec3(1.85, 1.35, 0.65);
        vec3 midCol  = vec3(1.35, 0.58, 0.12);
        vec3 tipCol  = vec3(0.85, 0.16, 0.03);
        vec3 col = mix(tipCol, midCol, smoothstep(0.18, 0.62, rim * tipFade + licks * 0.3));
        col = mix(col, coreCol, smoothstep(0.55, 0.92, rim * (1.0 - vHeight * 0.65)));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function buildMythicWorld(
  scene: THREE.Scene,
  textures: GameTextures,
  isSoftwareGl: boolean,
): WorldHandles {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const windTime = { value: 0 };

  // 1. Atmospheric Nordic Storm-Dusk Sky Dome with Animated FBM Clouds & Sun Scattering
  const skyGeo = new THREE.SphereGeometry(320, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: windTime,
      topColor: { value: new THREE.Color(0x162233) },
      midColor: { value: new THREE.Color(0x475769) },
      horizonColor: { value: new THREE.Color(0xb87e52) },
      sunDir: { value: SUN_DIRECTION.clone() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
        col = mix(col, topColor, smoothstep(0.25, 0.8, h));

        // Animated billowing storm clouds lit from below by sun
        if (dir.y > 0.02) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.15 + vec2(uTime * 0.014, uTime * 0.008);
          float c = fbm(cloudUv);
          float cMask = smoothstep(0.42, 0.78, c) * smoothstep(0.02, 0.22, dir.y);
          float sunEdge = pow(max(dot(dir, sunDir), 0.0), 4.0);
          vec3 cloudDark = vec3(0.18, 0.23, 0.30);
          vec3 cloudLit = mix(vec3(0.58, 0.56, 0.58), vec3(0.95, 0.66, 0.42), sunEdge);
          col = mix(col, mix(cloudDark, cloudLit, smoothstep(0.75, 0.38, c)), cMask * 0.82);
        }

        float sunHalo = pow(max(dot(dir, sunDir), 0.0), 14.0);
        float sunDisc = smoothstep(0.9965, 0.9994, dot(dir, sunDir));
        col += vec3(1.0, 0.66, 0.30) * sunHalo * 0.75;
        col += vec3(1.35, 1.15, 0.88) * sunDisc;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. High-Density 420x420 Terrain with Slope/Road/Ash Multi-Texture Splatting Shader
  const terrainGeo = new THREE.PlaneGeometry(420, 420, 224, 224);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    normalScale: new THREE.Vector2(1.1, 1.1),
  });
  textures.bindMaterial(terrainMat, 'earth', 48, 48);

  terrainMat.customProgramCacheKey = () => 'vale-aaa-terrain-splat-v2';
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCliffMap = { value: textures.rock.map };
    shader.uniforms.uCobbleMap = { value: textures.cobble.map };
    shader.uniforms.uSlateMap = { value: textures.slate.map };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNormal;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vTerrainWorldPos;
         varying vec3 vTerrainWorldNormal;
         uniform sampler2D uCliffMap;
         uniform sampler2D uCobbleMap;
         uniform sampler2D uSlateMap;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         vec2 worldUv = vTerrainWorldPos.xz * 0.14;
         vec3 cliffSample = texture2D(uCliffMap, vTerrainWorldPos.xz * 0.085).rgb;
         vec3 cobbleSample = texture2D(uCobbleMap, worldUv).rgb;
         vec3 slateSample = texture2D(uSlateMap, vTerrainWorldPos.xz * 0.12).rgb;

         // Steep slopes & high crags blend into jagged cliff strata
         float slopeRock = 1.0 - smoothstep(0.68, 0.90, vTerrainWorldNormal.y);
         float highAltitude = smoothstep(5.8, 12.0, vTerrainWorldPos.y);
         float rockWeight = clamp(max(slopeRock, highAltitude * 0.65), 0.0, 1.0);

         // Road & Shrine plaza weathering
         float roadNoise = sin(vTerrainWorldPos.x * 0.37) * cos(vTerrainWorldPos.z * 0.31) * 1.4;
         float mainRoad = (1.0 - smoothstep(3.8, 7.6, abs(vTerrainWorldPos.x) + roadNoise * 0.6))
                        * step(-85.0, vTerrainWorldPos.z) * step(vTerrainWorldPos.z, 78.0);
         float crossRoad = (1.0 - smoothstep(3.4, 6.8, abs(vTerrainWorldPos.z - 6.5) + roadNoise * 0.5))
                         * step(abs(vTerrainWorldPos.x), 116.0);
         float roadWeight = clamp(max(mainRoad, crossRoad), 0.0, 0.88);

         // Obsidian Citadel volcanic ash & slate zone
         float ashZone = 1.0 - smoothstep(-60.0, -82.0, vTerrainWorldPos.z);

         diffuseColor.rgb = mix(diffuseColor.rgb * 0.86, cobbleSample * 0.92, roadWeight);
         diffuseColor.rgb = mix(diffuseColor.rgb, slateSample * 0.78, ashZone * 0.85);
         diffuseColor.rgb = mix(diffuseColor.rgb, cliffSample * 0.88, rockWeight);`,
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // Core AAA PBR Materials (using Poly Haven 1K albedo + normal + roughness!)
  const cobbleMat = new THREE.MeshStandardMaterial({
    color: 0xbcb6aa,
    roughness: 0.84,
    metalness: 0.05,
    normalScale: new THREE.Vector2(1.15, 1.15),
  });
  textures.bindMaterial(cobbleMat, 'cobble', 5, 5);

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x9aa0a8,
    roughness: 0.92,
    metalness: 0.04,
    normalScale: new THREE.Vector2(1.2, 1.2),
  });
  textures.bindMaterial(rockMat, 'rock', 2, 3);

  const mountainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    normalScale: new THREE.Vector2(1.3, 1.3),
  });
  textures.bindMaterial(mountainMat, 'rock', 4, 5);

  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x727882,
    roughness: 0.78,
    metalness: 0.12,
    normalScale: new THREE.Vector2(1.25, 1.25),
  });
  textures.bindMaterial(slateMat, 'slate', 2, 2);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xa68972,
    roughness: 0.95,
    metalness: 0.02,
    normalScale: new THREE.Vector2(1.3, 1.3),
  });
  textures.bindMaterial(barkMat, 'bark', 1, 2);

  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99c52,
    roughness: 0.3,
    metalness: 0.88,
    clearcoat: 0.25,
    anisotropy: 0.5,
  });
  textures.bindMaterial(bronzeMat, 'metal', 2, 2);

  const ironMat = new THREE.MeshPhysicalMaterial({
    color: 0x32363d,
    roughness: 0.42,
    metalness: 0.88,
    clearcoat: 0.15,
  });
  textures.bindMaterial(ironMat, 'metal', 1, 1);

  const magmaGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff6e24,
    toneMapped: false,
  });

  // Reflective Fresnel GLSL Water Shader for Eastern Gorge River
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x183c48,
    roughness: 0.09,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    transparent: true,
    opacity: 0.92,
  });
  waterMat.customProgramCacheKey = () => 'vale-aaa-water-v1';
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vWaterUv;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vWaterUv = uv;
         transformed.y += sin(position.x * 1.4 + uTime * 2.2) * 0.045 + cos(position.z * 0.9 - uTime * 2.8) * 0.045;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vWaterUv;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float bankDist = abs(vWaterUv.x - 0.5) * 2.0;
         float foamNoise = sin(vWaterUv.y * 120.0 - uTime * 3.5) * cos(vWaterUv.x * 40.0 + uTime * 1.8);
         float foam = smoothstep(0.74, 0.98, bankDist + foamNoise * 0.09);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.80, 0.84), foam * 0.65);`,
      );
  };

  // Wind-Animated Foliage Materials
  const attachLeafWind = (mat: THREE.Material) => {
    mat.customProgramCacheKey = () => 'vale-leaf-wind-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 instOrigin = vec3(0.0);
          #ifdef USE_INSTANCING
            instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #endif
          float crownWeight = smoothstep(2.0, 6.2, position.y);
          float branchSway = sin(uTime * 1.45 + instOrigin.x * 0.17 + instOrigin.z * 0.13) * 0.22 * crownWeight;
          float leafFlutterX = sin(uTime * 4.8 + position.x * 2.9 + position.y * 2.3 + instOrigin.z) * 0.12;
          float leafFlutterZ = cos(uTime * 4.1 + position.z * 2.7 + position.y * 2.1 + instOrigin.x) * 0.10;
          transformed.x += branchSway + leafFlutterX;
          transformed.z += branchSway * 0.55 + leafFlutterZ;
          transformed.y += sin(uTime * 3.9 + position.x * 3.4 + position.z * 2.8) * 0.05;`,
        );
    };
  };

  const attachGrassWind = (mat: THREE.Material) => {
    mat.customProgramCacheKey = () => 'vale-grass-wind-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 gOrigin = vec3(0.0);
          #ifdef USE_INSTANCING
            gOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #endif
          float hNorm = clamp(position.y / 0.95, 0.0, 1.0);
          float bend = hNorm * hNorm;
          float gust = sin(uTime * 2.35 + gOrigin.x * 0.16 + gOrigin.z * 0.14);
          float wiggleX = sin(uTime * 5.6 + gOrigin.x * 1.9 + gOrigin.z * 1.3 + hNorm * 3.8) * 0.16;
          float wiggleZ = cos(uTime * 4.9 + gOrigin.z * 2.1 - gOrigin.x * 1.4 + hNorm * 3.5) * 0.14;
          transformed.x += (gust * 0.26 + wiggleX) * bend;
          transformed.z += (gust * 0.18 + wiggleZ) * bend;
          transformed.y -= abs(gust) * 0.09 * bend;`,
        );
    };
  };

  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leafCluster,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.02,
  });
  attachLeafWind(leafMat);

  const leafDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: textures.leafCluster,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
  });
  attachLeafWind(leafDepthMat);

  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grassTuft,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.0,
  });
  attachGrassWind(grassMat);

  const flowerMat = new THREE.MeshStandardMaterial({
    map: textures.wildflowerTuft,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.76,
    metalness: 0.0,
  });
  attachGrassWind(flowerMat);

  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.bannerEmblem,
    color: 0xffffff,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const flameMat = createVolumetricFlameMaterial(windTime, 1.2, 1.0);
  const haloMat = new THREE.SpriteMaterial({
    map: textures.softParticle,
    color: 0xff8a24,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  disposables.push(
    cobbleMat,
    rockMat,
    mountainMat,
    slateMat,
    barkMat,
    bronzeMat,
    ironMat,
    magmaGlowMat,
    waterMat,
    leafMat,
    leafDepthMat,
    grassMat,
    flowerMat,
    bannerMat,
    flameMat,
    haloMat,
  );

  // 3. Tiered Carved Flagstone Plazas & Bronze Trim Rings
  const addPlazaDisc = (cx: number, cz: number, radius: number) => {
    const cy = groundHeightAt(cx, cz);
    const outerGeo = new THREE.CylinderGeometry(radius, radius + 1.5, 0.58, 36);
    const outer = new THREE.Mesh(outerGeo, slateMat);
    outer.position.set(cx, cy - 0.22, cz);
    outer.receiveShadow = true;
    group.add(outer);

    const innerGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.76, 0.18, 32);
    const inner = new THREE.Mesh(innerGeo, cobbleMat);
    inner.position.set(cx, cy + 0.03, cz);
    inner.receiveShadow = true;
    group.add(inner);

    const ringGeo = new THREE.RingGeometry(radius * 0.42, radius * 0.47, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, bronzeMat);
    ring.position.set(cx, cy + 0.14, cz);
    ring.receiveShadow = true;
    group.add(ring);
    disposables.push(outerGeo, innerGeo, ringGeo);
  };

  addPlazaDisc(0, 72, 11.5);
  addPlazaDisc(-56, 8, 16);
  addPlazaDisc(58, 6, 16);
  addPlazaDisc(0, -10, 15);
  addPlazaDisc(0, -102, 24.5);
  addPlazaDisc(116, -6, 13);
  addPlazaDisc(-112, -26, 13);

  // Citadel Stone Ramp Deck + Carved Side Parapets
  const rampLen = Math.hypot(36, 8.6);
  const rampPitch = Math.atan2(8.6, 36);
  const rampGeo = new THREE.BoxGeometry(19, 1.4, rampLen);
  const rampMesh = new THREE.Mesh(rampGeo, cobbleMat);
  rampMesh.position.set(0, 4.1, -60);
  rampMesh.rotation.x = rampPitch;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);
  disposables.push(rampGeo);

  // 4. Mountain River in Carved Gorge + Arched Masonry Bridge with Piers & Lanterns
  const riverGeo = new THREE.PlaneGeometry(24, 240, 24, 80);
  riverGeo.rotateX(-Math.PI / 2);
  textures.waterNormal.repeat.set(4, 28);
  const riverStream = new THREE.Mesh(riverGeo, waterMat);
  riverStream.position.set(84, -0.58, -18);
  riverStream.rotation.y = 0.14;
  riverStream.receiveShadow = true;
  group.add(riverStream);
  disposables.push(riverGeo);

  // Arched Stone Bridge (Multi-part: curved deck, stone arch piers, side parapets, iron lanterns)
  const bridgeGroup = new THREE.Group();
  const bridgeDeckGeo = new THREE.BoxGeometry(32, 0.95, 7.6);
  const bridgeDeck = new THREE.Mesh(bridgeDeckGeo, cobbleMat);
  bridgeDeck.position.set(84, 1.65, 6);
  bridgeDeck.receiveShadow = true;
  bridgeDeck.castShadow = !isSoftwareGl;
  bridgeGroup.add(bridgeDeck);

  const parapetGeo = new THREE.BoxGeometry(32, 1.05, 0.65);
  const pN = new THREE.Mesh(parapetGeo, slateMat);
  pN.position.set(84, 2.55, 2.45);
  pN.castShadow = !isSoftwareGl;
  const pS = new THREE.Mesh(parapetGeo, slateMat);
  pS.position.set(84, 2.55, 9.55);
  pS.castShadow = !isSoftwareGl;
  bridgeGroup.add(pN, pS);

  const pierGeo = new THREE.BoxGeometry(3.2, 5.2, 8.2);
  for (const px of [73, 84, 95]) {
    const pier = new THREE.Mesh(pierGeo, slateMat);
    pier.position.set(px, -0.7, 6);
    pier.castShadow = !isSoftwareGl;
    pier.receiveShadow = true;
    bridgeGroup.add(pier);
  }
  const lanternGeo = new THREE.SphereGeometry(0.28, 16, 12);
  for (const lx of [69.5, 98.5]) {
    for (const lz of [2.45, 9.55]) {
      const lOrb = new THREE.Mesh(lanternGeo, magmaGlowMat);
      lOrb.position.set(lx, 3.4, lz);
      bridgeGroup.add(lOrb);
    }
  }
  group.add(bridgeGroup);
  disposables.push(bridgeDeckGeo, parapetGeo, pierGeo, lanternGeo);

  // Eastern Watchtower Fortress Keep (Multi-part: battered base, tower shaft, battlements)
  const towerY = groundHeightAt(116, -6);
  const twBaseGeo = new THREE.CylinderGeometry(4.4, 5.4, 3.2, 8);
  const twShaftGeo = new THREE.CylinderGeometry(3.6, 4.3, 10.5, 8);
  const twCrownGeo = new THREE.CylinderGeometry(4.3, 3.8, 1.8, 8);
  const twBase = new THREE.Mesh(twBaseGeo, slateMat);
  twBase.position.set(116, towerY + 1.2, -6);
  const twShaft = new THREE.Mesh(twShaftGeo, rockMat);
  twShaft.position.set(116, towerY + 7.5, -6);
  twShaft.castShadow = !isSoftwareGl;
  twShaft.receiveShadow = true;
  const twCrown = new THREE.Mesh(twCrownGeo, slateMat);
  twCrown.position.set(116, towerY + 13.2, -6);
  group.add(twBase, twShaft, twCrown);
  disposables.push(twBaseGeo, twShaftGeo, twCrownGeo);

  // 5. Colossal Obsidian Citadel Gatehouse & Throne Amphitheater
  const gateY = groundHeightAt(0, -59);
  const gateTowerGeo = new THREE.BoxGeometry(6.5, 20, 7.5);
  const gateCrownGeo = new THREE.BoxGeometry(7.6, 2.4, 8.6);
  const gateLintelGeo = new THREE.BoxGeometry(26, 4.2, 6.2);
  const gateButtressGeo = new THREE.BoxGeometry(2.6, 14, 9.5);
  disposables.push(gateTowerGeo, gateCrownGeo, gateLintelGeo, gateButtressGeo);

  for (const sx of [-11.8, 11.8]) {
    const gt = new THREE.Mesh(gateTowerGeo, slateMat);
    gt.position.set(sx, gateY + 8.5, -60);
    gt.castShadow = !isSoftwareGl;
    gt.receiveShadow = true;
    const gc = new THREE.Mesh(gateCrownGeo, ironMat);
    gc.position.set(sx, gateY + 19.2, -60);
    const gb = new THREE.Mesh(gateButtressGeo, rockMat);
    gb.position.set(sx * 1.18, gateY + 5.5, -59.5);
    const sconce = new THREE.Mesh(lanternGeo, magmaGlowMat);
    sconce.position.set(sx * 0.72, gateY + 6.5, -55.8);
    group.add(gt, gc, gb, sconce);
  }
  const gateLintel = new THREE.Mesh(gateLintelGeo, slateMat);
  gateLintel.position.set(0, gateY + 13.8, -60);
  gateLintel.castShadow = !isSoftwareGl;
  group.add(gateLintel);

  const gateLight = new THREE.PointLight(0xff7224, 24, 34, 1.6);
  gateLight.position.set(0, gateY + 6.2, -55);
  group.add(gateLight);

  // Sculpted Fluted Ruined Temple Columns (with square plinths & capitals, instanced)
  const colShaftGeo = new THREE.CylinderGeometry(0.68, 0.86, 7.2, 12);
  const colPlinthGeo = new THREE.BoxGeometry(2.2, 0.9, 2.2);
  const colParts: THREE.BufferGeometry[] = [colShaftGeo];
  const plinthUp = colPlinthGeo.clone();
  plinthUp.translate(0, 3.8, 0);
  const plinthBot = colPlinthGeo.clone();
  plinthBot.translate(0, -3.5, 0);
  colParts.push(plinthUp, plinthBot);
  const pillarGeo = mergeGeometries(colParts, false)!;
  colShaftGeo.dispose();
  colPlinthGeo.dispose();
  plinthUp.dispose();
  plinthBot.dispose();

  const pillarCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) > 0.25) {
      pillarCoords.push([-56 + Math.cos(a) * 14.5, 8 + Math.sin(a) * 14.5, i % 3 === 0 ? 0.68 : 1.0]);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) > 0.25) {
      pillarCoords.push([58 + Math.cos(a) * 14.5, 6 + Math.sin(a) * 14.5, 0.92 + (i % 2) * 0.2]);
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    pillarCoords.push([-112 + Math.cos(a) * 11.5, -26 + Math.sin(a) * 11.5, 0.78 + (i % 3) * 0.22]);
  }
  for (let z = -34; z >= -74; z -= 13) {
    pillarCoords.push([-10.2, z, 1.15]);
    pillarCoords.push([10.2, z, 1.15]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.sin(a) < 0.72) {
      pillarCoords.push([Math.cos(a) * 23.2, -102 + Math.sin(a) * 23.2, 1.42]);
    }
  }

  const dummy = new THREE.Object3D();
  const pillarInst = new THREE.InstancedMesh(pillarGeo, slateMat, pillarCoords.length);
  pillarInst.castShadow = !isSoftwareGl;
  pillarInst.receiveShadow = true;
  pillarCoords.forEach(([px, pz, s], i) => {
    const py = groundHeightAt(px, pz);
    dummy.position.set(px, py + 3.6 * s - 0.25, pz);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(1, s, 1);
    dummy.updateMatrix();
    pillarInst.setMatrixAt(i, dummy.matrix);
  });
  pillarInst.computeBoundingSphere();
  group.add(pillarInst);
  disposables.push(pillarGeo);

  // Crimson Citadel Banners
  const bannerGeo = new THREE.PlaneGeometry(1.4, 3.8);
  const bannerInst = new THREE.InstancedMesh(bannerGeo, bannerMat, 8);
  for (let i = 0; i < 4; i++) {
    const bz = -34 - i * 13;
    const by = groundHeightAt(-10.2, bz) + 4.4;
    dummy.position.set(-9.2, by, bz);
    dummy.rotation.set(0, Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bannerInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(9.2, by, bz);
    dummy.rotation.set(0, -Math.PI / 2, 0);
    dummy.updateMatrix();
    bannerInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  bannerInst.computeBoundingSphere();
  group.add(bannerInst);
  disposables.push(bannerGeo);

  // 6. Sculpted Crag Boulders scattered naturally along Gorge & Wilds
  const boulderGeo = buildBoulderGeo(19, 1.5);
  const boulderCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < 48; i++) {
    const a = (i * 2.13) % (Math.PI * 2);
    const r = 18 + ((i * 19) % 130);
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    if (
      Math.hypot(bx, bz - 72) < 13 ||
      Math.hypot(bx - -56, bz - 8) < 18 ||
      Math.hypot(bx - 58, bz - 6) < 18 ||
      Math.hypot(bx, bz - -10) < 17 ||
      Math.hypot(bx, bz - -102) < 30 ||
      (Math.abs(bx) < 9 && bz < 70 && bz > -80) ||
      (Math.abs(bz - 6) < 7 && Math.abs(bx) < 105)
    ) {
      continue;
    }
    boulderCoords.push([bx, bz, 0.75 + (i % 5) * 0.38]);
  }
  const boulderInst = new THREE.InstancedMesh(boulderGeo, rockMat, boulderCoords.length);
  boulderInst.castShadow = !isSoftwareGl;
  boulderInst.receiveShadow = true;
  boulderCoords.forEach(([bx, bz, s], i) => {
    const by = groundHeightAt(bx, bz);
    dummy.position.set(bx, by + s * 0.3, bz);
    dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
    dummy.scale.set(s * 1.2, s * 0.85, s);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(i, dummy.matrix);
  });
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);
  disposables.push(boulderGeo);

  // 7. Realistic Branching Trees with Bark PBR & Wind-Fluttering Leaf Clusters
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainStem = new THREE.CylinderGeometry(0.24, 0.48, 4.3, 8);
  mainStem.translate(0, 2.1, 0);
  trunkParts.push(mainStem);

  const limbAngles = [0.2, 1.8, 3.4, 5.0];
  for (let b = 0; b < limbAngles.length; b++) {
    const ba = limbAngles[b];
    const limb = new THREE.CylinderGeometry(0.08, 0.2, 2.4, 6);
    limb.translate(0, 1.1, 0);
    limb.rotateZ(-0.62);
    limb.rotateY(ba);
    limb.translate(0, 2.9 + (b % 2) * 0.45, 0);
    trunkParts.push(limb);
  }
  const trunkGeo = mergeGeometries(trunkParts, false)!;
  for (const p of trunkParts) p.dispose();

  const leafCards: THREE.BufferGeometry[] = [];
  const crownCenters: Array<[number, number, number, number]> = [
    [0, 5.4, 0, 2.95],
    [1.35, 4.55, 0.3, 2.45],
    [-1.2, 4.7, 0.75, 2.4],
    [0.25, 4.6, -1.35, 2.45],
    [-0.95, 4.35, -0.95, 2.25],
    [0.9, 5.15, -0.7, 2.2],
    [-0.5, 5.65, 0.55, 2.15],
  ];
  for (let cIdx = 0; cIdx < crownCenters.length; cIdx++) {
    const [cx, cy, cz, sz] = crownCenters[cIdx];
    for (let cross = 0; cross < 3; cross++) {
      const card = new THREE.PlaneGeometry(sz, sz);
      card.rotateX((cross - 1) * 0.48);
      card.rotateY(cIdx * 0.9 + (cross * Math.PI) / 3);
      card.translate(cx, cy, cz);
      const nAttr = card.attributes.normal;
      for (let k = 0; k < nAttr.count; k++) {
        nAttr.setXYZ(k, nAttr.getX(k) * 0.45, Math.abs(nAttr.getY(k)) * 0.75 + 0.55, nAttr.getZ(k) * 0.45);
      }
      nAttr.needsUpdate = true;
      leafCards.push(card);
    }
  }
  const canopyGeo = mergeGeometries(leafCards, false)!;
  for (const c of leafCards) c.dispose();

  const treeCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < 120; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const rad = 24 + ((i * 23) % 124);
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    if (
      Math.hypot(tx - -56, tz - 8) < 20 ||
      Math.hypot(tx - 58, tz - 6) < 20 ||
      Math.hypot(tx - 116, tz - -6) < 18 ||
      Math.hypot(tx - -112, tz - -26) < 18 ||
      Math.hypot(tx, tz - 72) < 15 ||
      Math.hypot(tx, tz - -102) < 34 ||
      (tx > 66 && tx < 104) ||
      (Math.abs(tx) < 13 && tz < 70 && tz > -82) ||
      (Math.abs(tz - 6) < 8 && Math.abs(tx) < 116)
    ) {
      continue;
    }
    treeCoords.push([tx, tz, 0.88 + ((i * 7) % 5) * 0.16]);
  }
  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeCoords.length);
  const leafInst = new THREE.InstancedMesh(canopyGeo, leafMat, treeCoords.length);
  trunkInst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = true;
  leafInst.castShadow = !isSoftwareGl;
  leafInst.receiveShadow = true;
  leafInst.customDepthMaterial = leafDepthMat;

  const leafTints = [0xc9d4bd, 0xb8c6aa, 0xd4ccb0, 0xa8b69d];
  const tmpColor = new THREE.Color();
  treeCoords.forEach(([tx, tz, s], i) => {
    const ty = groundHeightAt(tx, tz);
    dummy.position.set(tx, ty - 0.1, tz);
    dummy.rotation.set(0, i * 1.37, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    leafInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(leafTints[i % leafTints.length]);
    leafInst.setColorAt(i, tmpColor);
  });
  trunkInst.computeBoundingSphere();
  leafInst.computeBoundingSphere();
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  group.add(trunkInst, leafInst);
  disposables.push(trunkGeo, canopyGeo);

  // 8. 6,200 Wind-Animated Curved Grass Tufts & Wildflowers
  const buildCrossedTuftGeo = (width: number, height: number): THREE.BufferGeometry => {
    const blades: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 2; k++) {
      const p = new THREE.PlaneGeometry(width, height, 1, 4);
      p.translate(0, height * 0.5, 0);
      p.rotateY(k * (Math.PI * 0.5) + 0.3);
      const nAttr = p.attributes.normal;
      for (let v = 0; v < nAttr.count; v++) {
        nAttr.setXYZ(v, 0, 1, 0);
      }
      nAttr.needsUpdate = true;
      blades.push(p);
    }
    const merged = mergeGeometries(blades, false)!;
    for (const b of blades) b.dispose();
    return merged;
  };

  const grassGeo = buildCrossedTuftGeo(1.25, 0.92);
  const grassCoords: Array<[number, number, number]> = [];
  const targetGrass = isSoftwareGl ? 1400 : 6200;
  for (let i = 0; i < targetGrass * 2 && grassCoords.length < targetGrass; i++) {
    const a = (i * 2.399963) % (Math.PI * 2);
    const r = 6 + Math.sqrt((i % targetGrass) / targetGrass) * 144;
    const gx = Math.cos(a) * r + Math.sin(i * 1.7) * 1.8;
    const gz = Math.sin(a) * r + Math.cos(i * 2.3) * 1.8;
    const gy = groundHeightAt(gx, gz);
    if (
      gy > 6.4 ||
      gy < 0.0 ||
      (Math.abs(gx) < 7.2 && gz > -85 && gz < 76) ||
      (Math.abs(gz - 7) < 6.2 && Math.abs(gx) < 115) ||
      Math.hypot(gx, gz - 72) < 12.2 ||
      Math.hypot(gx - -56, gz - 8) < 16.5 ||
      Math.hypot(gx - 58, gz - 6) < 16.5 ||
      Math.hypot(gx - 116, gz - -6) < 14 ||
      Math.hypot(gx - -112, gz - -26) < 14 ||
      Math.hypot(gx, gz - -10) < 15.5
    ) {
      continue;
    }
    grassCoords.push([gx, gz, 0.72 + ((i * 13) % 7) * 0.1]);
  }

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCoords.length);
  grassInst.receiveShadow = true;
  const grassPalette = [0xc2ccae, 0xb0bc9c, 0xcac29e, 0xa2ae8e, 0xbac4a6];
  grassCoords.forEach(([gx, gz, s], i) => {
    const gy = groundHeightAt(gx, gz);
    dummy.position.set(gx, gy - 0.04, gz);
    dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
    dummy.scale.set(s, s * (0.85 + (i % 3) * 0.15), s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(grassPalette[i % grassPalette.length]);
    grassInst.setColorAt(i, tmpColor);
  });
  grassInst.computeBoundingSphere();
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);
  disposables.push(grassGeo);

  const flowerGeo = buildCrossedTuftGeo(1.05, 0.85);
  const flowerCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < 600 && flowerCoords.length < 300; i++) {
    const a = (i * 1.91) % (Math.PI * 2);
    const r = 14 + ((i * 19) % 134);
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    const fy = groundHeightAt(fx, fz);
    if (
      fy > 6.2 ||
      fy < 0.0 ||
      (Math.abs(fx) < 8 && fz > -85 && fz < 76) ||
      Math.hypot(fx, fz - 72) < 12.5 ||
      Math.hypot(fx - -56, fz - 8) < 16.5 ||
      Math.hypot(fx - 58, fz - 6) < 16.5 ||
      Math.hypot(fx - 116, fz - -6) < 14 ||
      Math.hypot(fx - -112, fz - -26) < 14
    ) {
      continue;
    }
    flowerCoords.push([fx, fz, 0.85 + (i % 4) * 0.15]);
  }
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCoords.length);
  flowerInst.receiveShadow = true;
  flowerCoords.forEach(([fx, fz, s], i) => {
    const fy = groundHeightAt(fx, fz);
    dummy.position.set(fx, fy - 0.04, fz);
    dummy.rotation.set(0, i * 1.2, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
  });
  flowerInst.computeBoundingSphere();
  group.add(flowerInst);
  disposables.push(flowerGeo);

  // 9. Sculpted Displaced Mountain Crags framing the 420m Horizon (Zero Cones!)
  const peakVariants = [
    buildSculptedMountainPeakGeo(1.7, 26, 74),
    buildSculptedMountainPeakGeo(4.3, 30, 86),
    buildSculptedMountainPeakGeo(7.9, 24, 66),
  ];
  peakVariants.forEach((pGeo, variantIdx) => {
    const count = 18;
    const inst = new THREE.InstancedMesh(pGeo, mountainMat, count);
    for (let i = 0; i < count; i++) {
      const idx = i * 3 + variantIdx;
      const a = (idx / 54) * Math.PI * 2;
      const rad = 166 + (idx % 4) * 14;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      const sy = groundHeightAt(sx, sz);
      const scaleY = 0.85 + ((idx * 5) % 6) * 0.14;
      dummy.position.set(sx, sy + 24 * scaleY, sz);
      dummy.rotation.set(0, idx * 0.9, ((idx % 3) - 1) * 0.04);
      dummy.scale.set(1.25, scaleY, 1.25);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.computeBoundingSphere();
    group.add(inst);
    disposables.push(pGeo);
  });

  // 10. Citadel Throne Dais & Carved Monoliths
  const daisGeo = new THREE.BoxGeometry(12, 1.5, 8);
  const dais = new THREE.Mesh(daisGeo, slateMat);
  dais.position.set(0, 9.75, -121);
  dais.receiveShadow = true;
  group.add(dais);
  const throneBackGeo = new THREE.BoxGeometry(5.0, 7.2, 2.4);
  const throneBack = new THREE.Mesh(throneBackGeo, ironMat);
  throneBack.position.set(0, 13.6, -123.5);
  throneBack.castShadow = !isSoftwareGl;
  group.add(throneBack);
  const throneCoreGeo = new THREE.SphereGeometry(0.84, 20, 14);
  const throneCore = new THREE.Mesh(throneCoreGeo, magmaGlowMat);
  throneCore.position.set(0, 15.2, -122.1);
  group.add(throneCore);
  disposables.push(daisGeo, throneBackGeo, throneCoreGeo);

  // 11. Memorial Pyre + 3 Carved Bronze Sun Shrines with Smooth GLSL Volumetric Flames
  const pyreStandGeo = new THREE.CylinderGeometry(1.4, 1.9, 1.0, 20);
  const pyreMesh = new THREE.Mesh(pyreStandGeo, bronzeMat);
  pyreMesh.position.set(0, groundHeightAt(0, 70) + 0.5, 70);
  pyreMesh.castShadow = !isSoftwareGl;
  group.add(pyreMesh);

  const flameProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.14),
    new THREE.Vector2(0.66, 0.42),
    new THREE.Vector2(0.62, 0.78),
    new THREE.Vector2(0.44, 1.18),
    new THREE.Vector2(0.24, 1.56),
    new THREE.Vector2(0.09, 1.82),
    new THREE.Vector2(0.0, 1.95),
  ];
  const pyreFlameGeo = new THREE.LatheGeometry(flameProfile, 24);
  const pyreFlame = new THREE.Mesh(pyreFlameGeo, flameMat);
  pyreFlame.position.set(0, groundHeightAt(0, 70) + 0.92, 70);
  group.add(pyreFlame);

  const pyreHalo = new THREE.Sprite(haloMat);
  pyreHalo.position.set(0, groundHeightAt(0, 70) + 1.85, 70);
  pyreHalo.scale.set(4.6, 4.6, 1);
  group.add(pyreHalo);

  const pyreLight = new THREE.PointLight(0xff8e30, 26, 30, 1.6);
  pyreLight.position.set(0, groundHeightAt(0, 70) + 2.4, 70);
  group.add(pyreLight);
  disposables.push(pyreStandGeo, pyreFlameGeo);

  const braziers: BrazierNode[] = [];
  const bowlProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.15, 0.0),
    new THREE.Vector2(0.85, 0.35),
    new THREE.Vector2(0.65, 0.72),
    new THREE.Vector2(1.45, 1.15),
    new THREE.Vector2(1.55, 1.38),
    new THREE.Vector2(1.25, 1.42),
    new THREE.Vector2(0.95, 1.02),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlProfile, 24);
  const bFlameGeo = new THREE.LatheGeometry(
    flameProfile.map((p) => new THREE.Vector2(p.x * 1.25, p.y * 1.22)),
    24,
  );
  disposables.push(bowlGeo, bFlameGeo);

  const shrineDefs = [
    { id: 'shrine_west', name: 'West Sun Temple', x: -56, z: 8 },
    { id: 'shrine_east', name: 'Cinder Forge Shrine', x: 58, z: 6 },
    { id: 'shrine_north', name: 'Ashen Basin Altar', x: 0, z: -10 },
  ];

  for (let sIdx = 0; sIdx < shrineDefs.length; sIdx++) {
    const sd = shrineDefs[sIdx];
    const sy = groundHeightAt(sd.x, sd.z);
    const bowl = new THREE.Mesh(bowlGeo, bronzeMat);
    bowl.position.set(sd.x, sy + 0.08, sd.z);
    bowl.castShadow = !isSoftwareGl;
    bowl.receiveShadow = true;
    group.add(bowl);

    const bMat = createVolumetricFlameMaterial(windTime, 3.1 + sIdx * 2.4, 0.0);
    const bHaloMat = haloMat.clone();
    disposables.push(bMat, bHaloMat);

    const bFlame = new THREE.Mesh(bFlameGeo, bMat);
    bFlame.position.set(sd.x, sy + 1.18, sd.z);
    bFlame.visible = false;
    group.add(bFlame);

    const bHalo = new THREE.Sprite(bHaloMat);
    bHalo.position.set(sd.x, sy + 2.25, sd.z);
    bHalo.scale.set(5.4, 5.4, 1);
    bHalo.visible = false;
    group.add(bHalo);

    const bLight = new THREE.PointLight(0xffa638, 0, 32, 1.6);
    bLight.position.set(sd.x, sy + 2.8, sd.z);
    group.add(bLight);

    braziers.push({
      id: sd.id,
      name: sd.name,
      position: new THREE.Vector3(sd.x, sy, sd.z),
      lit: false,
      flameMesh: bFlame,
      haloMesh: bHalo,
      light: bLight,
    });
  }

  // 12. Citadel Runic Gate Barrier (HDR Bloom Enabled)
  const gateGeo = new THREE.PlaneGeometry(18, 9.2);
  const gateMat = new THREE.MeshBasicMaterial({
    color: 0xff6e1c,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const gateBarrier = new THREE.Mesh(gateGeo, gateMat);
  gateBarrier.position.set(0, gateY + 4.3, -59);
  group.add(gateBarrier);

  const runeGeo = new THREE.PlaneGeometry(6.4, 6.4);
  const runeMat = new THREE.MeshBasicMaterial({
    map: textures.runeSeal,
    transparent: true,
    opacity: 0.98,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const gateRuneMesh = new THREE.Mesh(runeGeo, runeMat);
  gateRuneMesh.position.set(0, gateY + 3.8, -58.7);
  group.add(gateRuneMesh);
  disposables.push(gateGeo, gateMat, runeGeo, runeMat);

  // 13. Atmospheric Volumetric Sunbeams & Soft Glowing Ember Motes
  const beamGeo = new THREE.CylinderGeometry(1.6, 8.5, 42, 12, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffc882,
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamSpots: Array<[number, number]> = [
    [0, 68],
    [-56, 8],
    [58, 6],
    [0, -10],
    [0, -102],
  ];
  for (const [bx, bz] of beamSpots) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(bx - 6, groundHeightAt(bx, bz) + 17, bz + 8);
    beam.rotation.set(0.32, 0, -0.35);
    group.add(beam);
  }
  disposables.push(beamGeo, beamMat);

  const moteCount = 240;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 210;
    motePos[i * 3 + 1] = 1.2 + Math.random() * 16;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 220;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.softParticle,
    color: 0xffb866,
    size: 0.65,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);
  disposables.push(moteGeo, moteMat);

  scene.add(group);
  let gateOpen = false;

  return {
    group,
    braziers,
    gateBarrier,
    gateRuneMesh,
    get gateOpen() {
      return gateOpen;
    },
    openGate: () => {
      gateOpen = true;
    },
    update: (elapsed: number, dt: number) => {
      windTime.value = elapsed;
      textures.waterNormal.offset.y = (elapsed * 0.14) % 1;
      textures.waterNormal.offset.x = Math.sin(elapsed * 0.35) * 0.04;

      const ps = 0.96 + Math.sin(elapsed * 8.2) * 0.06;
      pyreFlame.scale.set(ps, 0.98 + Math.cos(elapsed * 9.5) * 0.08, ps);
      const pyreHaloS = 4.5 + Math.sin(elapsed * 7) * 0.45;
      pyreHalo.scale.set(pyreHaloS, pyreHaloS, 1);

      motes.rotation.y = elapsed * 0.01;
      motes.position.y = Math.sin(elapsed * 0.45) * 0.65;

      if (!gateOpen) {
        gateRuneMesh.rotation.z = elapsed * 0.55;
        gateMat.opacity = 0.34 + Math.sin(elapsed * 3.2) * 0.09;
      } else if (gateBarrier.visible) {
        gateMat.opacity = Math.max(0, gateMat.opacity - dt * 1.2);
        runeMat.opacity = Math.max(0, runeMat.opacity - dt * 1.8);
        gateBarrier.position.y += dt * 4.5;
        if (gateMat.opacity <= 0.01) {
          gateBarrier.visible = false;
          gateRuneMesh.visible = false;
        }
      }

      for (const br of braziers) {
        if (br.lit) {
          br.flameMesh.visible = true;
          br.haloMesh.visible = true;
          const fMat = br.flameMesh.material as THREE.ShaderMaterial;
          fMat.uniforms.uOpacity.value = Math.min(1.0, fMat.uniforms.uOpacity.value + dt * 2.5);
          const sc = 0.96 + Math.sin(elapsed * 8.5) * 0.06;
          br.flameMesh.scale.set(sc, 0.98 + Math.cos(elapsed * 9.2) * 0.08, sc);
          const hs = 5.4 + Math.sin(elapsed * 6.5) * 0.55;
          br.haloMesh.scale.set(hs, hs, 1);
          if (br.light) br.light.intensity = 32 + Math.sin(elapsed * 7) * 6;
        }
      }
    },
    dispose: () => {
      scene.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}
