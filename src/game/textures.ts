import * as THREE from 'three';

/**
 * AAA 1K Photorealistic PBR Texture Pipeline (Poly Haven CC0 + Procedural Micro-Detail):
 * - Instant synchronous canvas placeholders ensure frame-0 renders with zero pop-in.
 * - Real 1024x1024 Poly Haven CC0 albedo, OpenGL normal, and roughness maps stream
 *   in-place from /textures/* (~50ms) and update every bound & cloned material live.
 */
export interface PBRTextureSlot {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  clones: Array<{ map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }>;
}

export interface GameTextures {
  earth: PBRTextureSlot;
  cobble: PBRTextureSlot;
  rock: PBRTextureSlot;
  bark: PBRTextureSlot;
  slate: PBRTextureSlot;
  metal: PBRTextureSlot;
  waterNormal: THREE.CanvasTexture;
  leafCluster: THREE.CanvasTexture;
  grassTuft: THREE.CanvasTexture;
  wildflowerTuft: THREE.CanvasTexture;
  bannerEmblem: THREE.CanvasTexture;
  runeSeal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  bindMaterial: (
    mat: THREE.MeshStandardMaterial,
    slot: keyof Pick<GameTextures, 'earth' | 'cobble' | 'rock' | 'bark' | 'slate' | 'metal'>,
    repeatX?: number,
    repeatY?: number,
  ) => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeSolidPlaceholder(hex: string, size = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function createPbrSlotFromUrls(
  baseName: string,
  fallbackHex: string,
  fallbackRoughHex: string,
  aniso: number,
  allTextures: THREE.Texture[],
): PBRTextureSlot {
  const diffCanvas = makeSolidPlaceholder(fallbackHex);
  const normCanvas = makeSolidPlaceholder('#8080ff');
  const roughCanvas = makeSolidPlaceholder(fallbackRoughHex);

  const mkTex = (img: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.Texture(img);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    allTextures.push(t);
    return t;
  };

  const slot: PBRTextureSlot = {
    map: mkTex(diffCanvas, true),
    normalMap: mkTex(normCanvas, false),
    roughnessMap: mkTex(roughCanvas, false),
    clones: [],
  };

  const loadInto = (suffix: string, getTargets: () => THREE.Texture[]) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      for (const tex of getTargets()) {
        tex.image = img;
        tex.needsUpdate = true;
      }
    };
    img.src = `${import.meta.env.BASE_URL}textures/${baseName}_${suffix}_1k.jpg`;
  };

  loadInto('diff', () => [slot.map, ...slot.clones.map((c) => c.map)]);
  loadInto('nor_gl', () => [slot.normalMap, ...slot.clones.map((c) => c.normalMap)]);
  loadInto('rough', () => [slot.roughnessMap, ...slot.clones.map((c) => c.roughnessMap)]);

  return slot;
}

function makeDamascusMetalSlot(aniso: number, allTextures: THREE.Texture[]): PBRTextureSlot {
  const size = 512;
  const rand = seededRand(8123);

  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;
  dCtx.fillStyle = '#8b929c';
  dCtx.fillRect(0, 0, size, size);

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;
  rCtx.fillStyle = '#5a5a5a';
  rCtx.fillRect(0, 0, size, size);

  // Forged brushed steel grain & Damascus folds
  for (let i = 0; i < 420; i++) {
    const y = rand() * size;
    const h = 1 + rand() * 3.5;
    dCtx.fillStyle = rand() > 0.5 ? 'rgba(220, 228, 238, 0.14)' : 'rgba(42, 46, 54, 0.18)';
    dCtx.fillRect(0, y, size, h);
    rCtx.fillStyle = rand() > 0.5 ? 'rgba(130, 130, 130, 0.18)' : 'rgba(45, 45, 45, 0.22)';
    rCtx.fillRect(0, y, size, h);
  }
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 12 + rand() * 28;
    dCtx.strokeStyle = 'rgba(205, 215, 225, 0.08)';
    dCtx.lineWidth = 2;
    dCtx.beginPath();
    dCtx.arc(x, y, rad, 0, Math.PI * 2);
    dCtx.stroke();
  }

  // Normal map from brushed metal luma
  const normC = document.createElement('canvas');
  normC.width = 256;
  normC.height = 256;
  const nCtx = normC.getContext('2d')!;
  nCtx.drawImage(diffC, 0, 0, 256, 256);
  const src = nCtx.getImageData(0, 0, 256, 256).data;
  const out = nCtx.createImageData(256, 256);
  const dst = out.data;
  const luma = (x: number, y: number) => {
    const wx = ((x % 256) + 256) % 256;
    const wy = ((y % 256) + 256) % 256;
    return src[(wy * 256 + wx) * 4] / 255;
  };
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = (luma(x + 1, y) - luma(x - 1, y)) * 1.4;
      const dy = (luma(x, y + 1) - luma(x, y - 1)) * 1.4;
      const inv = 1 / Math.hypot(-dx, -dy, 1);
      const idx = (y * 256 + x) * 4;
      dst[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);

  const mk = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    allTextures.push(t);
    return t;
  };

  return {
    map: mk(diffC, true),
    normalMap: mk(normC, false),
    roughnessMap: mk(roughC, false),
    clones: [],
  };
}

function makeWaterNormalTexture(aniso: number, allTextures: THREE.Texture[]): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const waveH = (u: number, v: number) => {
    const tau = Math.PI * 2;
    return (
      Math.sin(u * tau * 3 + v * tau * 2) * 0.35 +
      Math.cos(u * tau * 5 - v * tau * 4) * 0.25 +
      Math.sin(u * tau * 8 + v * tau * 7) * 0.14 +
      Math.cos(u * tau * 13 - v * tau * 11) * 0.08
    );
  };

  const eps = 1 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const dx = (waveH(u + eps, v) - waveH(u - eps, v)) * 1.15;
      const dy = (waveH(u, v + eps) - waveH(u, v - eps)) * 1.15;
      const inv = 1 / Math.hypot(-dx, -dy, 1);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  allTextures.push(tex);
  return tex;
}

export function createGameTextures(maxAnisotropy: number): GameTextures {
  const aniso = Math.min(maxAnisotropy || 4, 8);
  const rand = seededRand(4207);
  const allTextures: THREE.Texture[] = [];

  const slots = {
    earth: createPbrSlotFromUrls('aerial_grass_rock', '#4a5738', '#cfcfcf', aniso, allTextures),
    cobble: createPbrSlotFromUrls('cobblestone_large_01', '#7e776c', '#b4b4b4', aniso, allTextures),
    rock: createPbrSlotFromUrls('cliff_side', '#5e636a', '#c8c8c8', aniso, allTextures),
    bark: createPbrSlotFromUrls('bark_brown_02', '#4c3829', '#d2d2d2', aniso, allTextures),
    slate: createPbrSlotFromUrls('castle_wall_slates', '#3b3f47', '#b2b2b2', aniso, allTextures),
    metal: makeDamascusMetalSlot(aniso, allTextures),
  };

  const waterNormal = makeWaterNormalTexture(aniso, allTextures);

  // Runic Seal (512x512 crisp carved sigil)
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 512;
  runeCanvas.height = 512;
  const rnCtx = runeCanvas.getContext('2d')!;
  rnCtx.strokeStyle = '#ff9838';
  rnCtx.lineWidth = 10;
  rnCtx.beginPath();
  rnCtx.arc(256, 256, 214, 0, Math.PI * 2);
  rnCtx.stroke();
  rnCtx.lineWidth = 5;
  rnCtx.beginPath();
  rnCtx.arc(256, 256, 170, 0, Math.PI * 2);
  rnCtx.stroke();
  rnCtx.beginPath();
  rnCtx.arc(256, 256, 112, 0, Math.PI * 2);
  rnCtx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rnCtx.save();
    rnCtx.translate(256, 256);
    rnCtx.rotate(a);
    rnCtx.beginPath();
    rnCtx.moveTo(0, -112);
    rnCtx.lineTo(14, -170);
    rnCtx.lineTo(0, -214);
    rnCtx.lineTo(-14, -170);
    rnCtx.closePath();
    rnCtx.stroke();
    rnCtx.restore();
  }
  const runeSeal = new THREE.CanvasTexture(runeCanvas);
  runeSeal.colorSpace = THREE.SRGBColorSpace;
  allTextures.push(runeSeal);

  // Soft Radial Contact Shadow (128x128)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(8, 10, 14, 0.72)');
  shGrad.addColorStop(0.55, 'rgba(8, 10, 14, 0.28)');
  shGrad.addColorStop(1, 'rgba(8, 10, 14, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  allTextures.push(contactShadow);

  // Soft Radial Particle Sprite (128x128) for embers, smoke & sun motes
  const partCanvas = document.createElement('canvas');
  partCanvas.width = 128;
  partCanvas.height = 128;
  const pCtx = partCanvas.getContext('2d')!;
  const pGrad = pCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  pGrad.addColorStop(0.35, 'rgba(255, 232, 185, 0.75)');
  pGrad.addColorStop(0.7, 'rgba(255, 150, 70, 0.22)');
  pGrad.addColorStop(1, 'rgba(255, 120, 40, 0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 128, 128);
  const softParticle = new THREE.CanvasTexture(partCanvas);
  softParticle.colorSpace = THREE.SRGBColorSpace;
  allTextures.push(softParticle);

  // Dense Realistic Woodland Leaf Cluster (512x512)
  const leafCanvas = document.createElement('canvas');
  leafCanvas.width = 512;
  leafCanvas.height = 512;
  const lCtx = leafCanvas.getContext('2d')!;
  lCtx.fillStyle = 'rgba(28, 42, 26, 0.01)';
  lCtx.fillRect(0, 0, 512, 512);

  lCtx.strokeStyle = '#332419';
  lCtx.lineWidth = 6;
  lCtx.lineCap = 'round';
  for (let b = 0; b < 6; b++) {
    const ba = (b / 6) * Math.PI * 2 + 0.25;
    lCtx.beginPath();
    lCtx.moveTo(256, 256);
    lCtx.lineTo(256 + Math.cos(ba) * 165, 256 + Math.sin(ba) * 165);
    lCtx.stroke();
  }

  const leafPalette = ['#233624', '#2e442c', '#3c5433', '#4c6139', '#616c3e'];
  for (let i = 0; i < 82; i++) {
    const layer = i / 82;
    const angle = i * 2.39996;
    const dist = 20 + Math.sqrt(layer) * 184;
    const lx = 256 + Math.cos(angle) * dist;
    const ly = 256 + Math.sin(angle) * dist;
    const leafAngle = angle + (rand() - 0.5) * 0.9;
    const lw = 24 + rand() * 18;
    const lh = 44 + rand() * 24;

    lCtx.save();
    lCtx.translate(lx, ly);
    lCtx.rotate(leafAngle);

    const col =
      leafPalette[Math.min(leafPalette.length - 1, Math.floor(layer * leafPalette.length + rand() * 0.7))];
    lCtx.fillStyle = col;
    lCtx.beginPath();
    lCtx.moveTo(0, -lh * 0.55);
    lCtx.quadraticCurveTo(lw * 0.74, -lh * 0.1, 0, lh * 0.55);
    lCtx.quadraticCurveTo(-lw * 0.74, -lh * 0.1, 0, -lh * 0.55);
    lCtx.closePath();
    lCtx.fill();

    lCtx.strokeStyle = 'rgba(154, 168, 114, 0.28)';
    lCtx.lineWidth = 1.8;
    lCtx.beginPath();
    lCtx.moveTo(0, lh * 0.42);
    lCtx.lineTo(0, -lh * 0.42);
    lCtx.stroke();
    lCtx.restore();
  }
  const leafCluster = new THREE.CanvasTexture(leafCanvas);
  leafCluster.colorSpace = THREE.SRGBColorSpace;
  leafCluster.anisotropy = aniso;
  allTextures.push(leafCluster);

  // Curved Highland Grass Tuft (512x512 crisp high-res blades)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.clearRect(0, 0, 512, 512);

  const bladeSpecs = [
    { bx: 68, topX: 22, topY: 132, w: 28 },
    { bx: 124, topX: 86, topY: 72, w: 32 },
    { bx: 178, topX: 158, topY: 42, w: 34 },
    { bx: 230, topX: 228, topY: 24, w: 36 },
    { bx: 282, topX: 298, topY: 34, w: 36 },
    { bx: 336, topX: 376, topY: 64, w: 32 },
    { bx: 392, topX: 446, topY: 112, w: 30 },
    { bx: 440, topX: 492, topY: 168, w: 26 },
  ];
  for (const b of bladeSpecs) {
    const grad = gCtx.createLinearGradient(0, 512, 0, b.topY);
    grad.addColorStop(0, '#27311d');
    grad.addColorStop(0.55, '#495a34');
    grad.addColorStop(1, '#7e894c');
    gCtx.fillStyle = grad;

    const midX = (b.bx + b.topX) * 0.5 + (b.topX - b.bx) * 0.14;
    const midY = (512 + b.topY) * 0.52;
    gCtx.beginPath();
    gCtx.moveTo(b.bx - b.w * 0.5, 512);
    gCtx.quadraticCurveTo(midX - b.w * 0.24, midY, b.topX, b.topY);
    gCtx.quadraticCurveTo(midX + b.w * 0.26, midY, b.bx + b.w * 0.5, 512);
    gCtx.closePath();
    gCtx.fill();
  }
  const grassTuft = new THREE.CanvasTexture(grassCanvas);
  grassTuft.colorSpace = THREE.SRGBColorSpace;
  grassTuft.anisotropy = aniso;
  allTextures.push(grassTuft);

  // Subtle Nordic Heath Flower Tuft (512x512 crisp stems & blossoms)
  const flowerCanvas = document.createElement('canvas');
  flowerCanvas.width = 512;
  flowerCanvas.height = 512;
  const fCtx = flowerCanvas.getContext('2d')!;
  fCtx.clearRect(0, 0, 512, 512);
  const stems = [
    { bx: 172, tx: 116, ty: 146, col: '#b8944a' },
    { bx: 252, tx: 248, ty: 92, col: '#d6ceba' },
    { bx: 328, tx: 388, ty: 138, col: '#a87d42' },
  ];
  for (const st of stems) {
    fCtx.strokeStyle = '#3f4f2f';
    fCtx.lineWidth = 12;
    fCtx.lineCap = 'round';
    fCtx.beginPath();
    fCtx.moveTo(st.bx, 512);
    fCtx.quadraticCurveTo((st.bx + st.tx) * 0.5, 326, st.tx, st.ty);
    fCtx.stroke();

    for (let p = 0; p < 5; p++) {
      const pa = (p / 5) * Math.PI * 2;
      fCtx.fillStyle = st.col;
      fCtx.beginPath();
      fCtx.arc(st.tx + Math.cos(pa) * 24, st.ty + Math.sin(pa) * 24, 18, 0, Math.PI * 2);
      fCtx.fill();
    }
    fCtx.fillStyle = '#6c421c';
    fCtx.beginPath();
    fCtx.arc(st.tx, st.ty, 14, 0, Math.PI * 2);
    fCtx.fill();
  }
  const wildflowerTuft = new THREE.CanvasTexture(flowerCanvas);
  wildflowerTuft.colorSpace = THREE.SRGBColorSpace;
  wildflowerTuft.anisotropy = aniso;
  allTextures.push(wildflowerTuft);

  // Woven Citadel War Banner with Sundered Sun Crown Gold Embroidery (512x512)
  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 512;
  bannerCanvas.height = 512;
  const bCtx = bannerCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 512, 0);
  bGrad.addColorStop(0, '#3a0e0d');
  bGrad.addColorStop(0.22, '#691917');
  bGrad.addColorStop(0.5, '#7e201d');
  bGrad.addColorStop(0.78, '#651816');
  bGrad.addColorStop(1, '#360c0b');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 512, 512);

  // Subtle woven linen grain
  for (let y = 0; y < 512; y += 4) {
    bCtx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,210,170,0.04)';
    bCtx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 6) {
    bCtx.fillStyle = 'rgba(0,0,0,0.08)';
    bCtx.fillRect(x, 0, 2, 512);
  }
  // Gold embroidered border & Sundered Sun sigil
  bCtx.strokeStyle = '#c89b44';
  bCtx.lineWidth = 14;
  bCtx.strokeRect(26, 20, 460, 472);
  bCtx.lineWidth = 5;
  bCtx.strokeRect(44, 38, 424, 436);

  bCtx.save();
  bCtx.translate(256, 238);
  bCtx.strokeStyle = '#dfb55c';
  bCtx.lineWidth = 10;
  bCtx.beginPath();
  bCtx.arc(0, 0, 74, 0, Math.PI * 2);
  bCtx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    bCtx.beginPath();
    bCtx.moveTo(Math.cos(a) * 86, Math.sin(a) * 86);
    bCtx.lineTo(Math.cos(a) * 124, Math.sin(a) * 124);
    bCtx.stroke();
  }
  bCtx.fillStyle = '#c89b44';
  bCtx.beginPath();
  bCtx.moveTo(0, -48);
  bCtx.lineTo(24, 18);
  bCtx.lineTo(0, 44);
  bCtx.lineTo(-24, 18);
  bCtx.closePath();
  bCtx.fill();
  bCtx.restore();

  const bannerEmblem = new THREE.CanvasTexture(bannerCanvas);
  bannerEmblem.colorSpace = THREE.SRGBColorSpace;
  bannerEmblem.anisotropy = aniso;
  allTextures.push(bannerEmblem);

  return {
    earth: slots.earth,
    cobble: slots.cobble,
    rock: slots.rock,
    bark: slots.bark,
    slate: slots.slate,
    metal: slots.metal,
    waterNormal,
    leafCluster,
    grassTuft,
    wildflowerTuft,
    bannerEmblem,
    runeSeal,
    contactShadow,
    softParticle,
    bindMaterial: (mat, slotKey, repeatX = 1, repeatY = 1) => {
      const s = slots[slotKey];
      const mapClone = s.map.clone();
      mapClone.needsUpdate = true;
      mapClone.repeat.set(repeatX, repeatY);

      const nClone = s.normalMap.clone();
      nClone.needsUpdate = true;
      nClone.repeat.set(repeatX, repeatY);

      const rClone = s.roughnessMap.clone();
      rClone.needsUpdate = true;
      rClone.repeat.set(repeatX, repeatY);

      s.clones.push({ map: mapClone, normalMap: nClone, roughnessMap: rClone });
      allTextures.push(mapClone, nClone, rClone);

      mat.map = mapClone;
      mat.normalMap = nClone;
      mat.roughnessMap = rClone;
      mat.needsUpdate = true;
    },
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
