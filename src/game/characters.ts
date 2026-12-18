import * as THREE from 'three';
import { GameTextures } from './textures';
import { EnemyKind, EnemyState, PlayerAction } from './types';

export interface HeroRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightShoulder: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  cape: THREE.Mesh;
  capeMid: THREE.Group;
  capeLow: THREE.Group;
  slashArcR: THREE.Mesh;
  slashArcL: THREE.Mesh;
  auraMesh: THREE.Mesh;
  bladeMats: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export interface EnemyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  capeMesh: THREE.Mesh | null;
  wingL: THREE.Group | null;
  wingR: THREE.Group | null;
  shieldMesh: THREE.Mesh | null;
  telegraphRing: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

function makeLathedContour(
  points: Array<[number, number]>,
  segments = 14,
  scaleX = 1,
  scaleZ = 1,
): THREE.BufferGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function addContactShadow(
  parent: THREE.Group,
  texture: THREE.CanvasTexture,
  radius: number,
  disposables: Array<{ dispose: () => void }>,
) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.03;
  parent.add(mesh);
  disposables.push(geo, mat);
}

function createCrescentSlashGeo(radius: number, thickness: number, arcRad: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const a = -arcRad / 2 + (i / segs) * arcRad;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = -arcRad / 2 + (i / segs) * arcRad;
    const taper = Math.sin((i / segs) * Math.PI);
    const r = radius - thickness * (0.16 + 0.84 * taper);
    shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createBeardedAxeHeadGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.045);
  shape.lineTo(0.16, -0.075);
  shape.quadraticCurveTo(0.36, -0.17, 0.42, -0.32);
  shape.quadraticCurveTo(0.49, 0.0, 0.4, 0.27);
  shape.quadraticCurveTo(0.28, 0.16, 0.14, 0.09);
  shape.lineTo(0, 0.07);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.022);
  return geo;
}

function createGreatswordBladeGeo(length: number, width: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, 0);
  shape.lineTo(width * 0.5, 0);
  shape.lineTo(width * 0.38, length * 0.82);
  shape.lineTo(0, length);
  shape.lineTo(-width * 0.38, length * 0.82);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.02);
  return geo;
}

function createTowerShieldGeo(w: number, h: number): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.9, hh);
  shape.lineTo(hw * 0.9, hh);
  shape.lineTo(hw, hh * 0.45);
  shape.lineTo(hw * 0.78, -hh * 0.6);
  shape.lineTo(0, -hh);
  shape.lineTo(-hw * 0.78, -hh * 0.6);
  shape.lineTo(-hw, hh * 0.45);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.04);
  return geo;
}

function createBreastplateGeo(scale = 1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22 * scale, -0.2 * scale);
  shape.lineTo(0.22 * scale, -0.2 * scale);
  shape.lineTo(0.32 * scale, 0.14 * scale);
  shape.lineTo(0.18 * scale, 0.24 * scale);
  shape.lineTo(0, 0.18 * scale);
  shape.lineTo(-0.18 * scale, 0.24 * scale);
  shape.lineTo(-0.32 * scale, 0.14 * scale);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16 * scale,
    bevelEnabled: true,
    bevelThickness: 0.032 * scale,
    bevelSize: 0.028 * scale,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.08 * scale);
  return geo;
}

function createCurvedHornGeo(len: number, baseR: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    pts.push(
      new THREE.Vector3(
        Math.sin(t * 1.45) * len * 0.44,
        t * len,
        -Math.pow(t, 1.75) * len * 0.3,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 14, baseR, 8, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y / len, 0, 1);
    const taper = 1 - t * 0.9;
    const cx = Math.sin(t * 1.45) * len * 0.44;
    const cz = -Math.pow(t, 1.75) * len * 0.3;
    pos.setX(i, cx + (pos.getX(i) - cx) * taper);
    pos.setZ(i, cz + (pos.getZ(i) - cz) * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createKaelenRig(textures: GameTextures, isSoftwareGl: boolean): HeroRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  addContactShadow(root, textures.contactShadow, 1.18, disposables);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc2987e,
    roughness: 0.64,
    metalness: 0.05,
  });

  const steelMat = new THREE.MeshPhysicalMaterial({
    color: 0x9aa4b0,
    roughness: 0.25,
    metalness: 0.92,
    clearcoat: 0.35,
    anisotropy: 0.7,
  });
  textures.bindMaterial(steelMat, 'metal', 1, 1);

  const darkPlateMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4048,
    roughness: 0.36,
    metalness: 0.85,
    clearcoat: 0.22,
  });
  textures.bindMaterial(darkPlateMat, 'metal', 1, 1);

  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd09f54,
    roughness: 0.28,
    metalness: 0.9,
    clearcoat: 0.35,
  });
  textures.bindMaterial(bronzeMat, 'metal', 1, 1);

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x3a281e,
    roughness: 0.82,
    metalness: 0.08,
  });
  textures.bindMaterial(leatherMat, 'bark', 1, 1);

  const crimsonClothMat = new THREE.MeshStandardMaterial({
    color: 0x7a1a1a,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1e1a18,
    roughness: 0.92,
    metalness: 0.02,
  });

  const emberEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xffaa44,
    emissive: 0xff5412,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.5,
    toneMapped: false,
  });

  const eyeGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc460,
    toneMapped: false,
  });

  disposables.push(
    skinMat,
    steelMat,
    darkPlateMat,
    bronzeMat,
    leatherMat,
    crimsonClothMat,
    hairMat,
    emberEdgeMat,
    eyeGlowMat,
  );

  // Muscular Hips, War-Belt & Layered Armored Tassets
  const hips = new THREE.Group();
  hips.position.y = 0.98;
  bodyPivot.add(hips);

  const pelvisGeo = makeLathedContour(
    [
      [0.12, -0.14],
      [0.22, -0.05],
      [0.24, 0.05],
      [0.22, 0.14],
    ],
    14,
    1.15,
    0.82,
  );
  const beltGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.11, 14);
  const buckleGeo = new THREE.BoxGeometry(0.14, 0.12, 0.06);
  const tassetGeo = new THREE.BoxGeometry(0.2, 0.36, 0.055);
  disposables.push(pelvisGeo, beltGeo, buckleGeo, tassetGeo);

  hips.add(new THREE.Mesh(pelvisGeo, leatherMat));

  const belt = new THREE.Mesh(beltGeo, darkPlateMat);
  belt.position.y = 0.08;
  belt.scale.set(1.16, 1, 0.84);
  hips.add(belt);

  const buckle = new THREE.Mesh(buckleGeo, bronzeMat);
  buckle.position.set(0, 0.08, -0.2);
  hips.add(buckle);

  for (const s of [-1, 1]) {
    const tasset = new THREE.Mesh(tassetGeo, steelMat);
    tasset.position.set(s * 0.24, -0.14, -0.02);
    tasset.rotation.z = -s * 0.15;
    hips.add(tasset);
  }
  const frontLoin = new THREE.Mesh(tassetGeo, crimsonClothMat);
  frontLoin.position.set(0, -0.18, -0.18);
  frontLoin.scale.set(1.05, 1.15, 0.7);
  hips.add(frontLoin);

  // Bulky Heroic Action-Figure Legs (Contoured Muscular Thigh -> Armored Knee Cop -> Flared Greave -> Sabaton)
  const thighGeo = makeLathedContour(
    [
      [0.105, -0.45],
      [0.132, -0.28],
      [0.148, -0.12],
      [0.138, 0.0],
    ],
    14,
    1.0,
    1.06,
  );
  const kneeCapGeo = new THREE.SphereGeometry(0.105, 12, 10);
  const greaveGeo = makeLathedContour(
    [
      [0.082, -0.46],
      [0.102, -0.34],
      [0.124, -0.16],
      [0.112, 0.0],
    ],
    14,
    1.0,
    1.08,
  );
  const bootGeo = new THREE.BoxGeometry(0.17, 0.13, 0.3);
  disposables.push(thighGeo, kneeCapGeo, greaveGeo, bootGeo);

  const buildLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, -0.02, 0);

    const thigh = new THREE.Mesh(thighGeo, leatherMat);
    thigh.castShadow = !isSoftwareGl;
    leg.add(thigh);

    const shin = new THREE.Group();
    shin.position.y = -0.46;
    leg.add(shin);

    const knee = new THREE.Mesh(kneeCapGeo, bronzeMat);
    knee.position.set(0, 0.01, -0.03);
    knee.scale.set(1.0, 1.1, 1.15);
    shin.add(knee);

    const greave = new THREE.Mesh(greaveGeo, steelMat);
    greave.castShadow = !isSoftwareGl;
    shin.add(greave);

    const boot = new THREE.Mesh(bootGeo, darkPlateMat);
    boot.position.set(0, -0.45, -0.06);
    boot.castShadow = !isSoftwareGl;
    shin.add(boot);

    return { leg, shin };
  };
  const leftLegBuilt = buildLeg(-0.165);
  const rightLegBuilt = buildLeg(0.165);
  hips.add(leftLegBuilt.leg, rightLegBuilt.leg);

  // Broad V-Tapered Action-Figure Torso & Beveled Breastplate
  const torso = new THREE.Group();
  torso.position.y = 0.11;
  hips.add(torso);

  const torsoGeo = makeLathedContour(
    [
      [0.21, 0.0],
      [0.23, 0.15],
      [0.32, 0.38],
      [0.34, 0.52],
      [0.22, 0.62],
    ],
    16,
    1.18,
    0.78,
  );
  const breastPlateGeo = createBreastplateGeo(1.08);
  const runeChestGeo = new THREE.OctahedronGeometry(0.075, 0);
  const collarGeo = new THREE.TorusGeometry(0.25, 0.075, 10, 18);
  disposables.push(torsoGeo, breastPlateGeo, runeChestGeo, collarGeo);

  const torsoBody = new THREE.Mesh(torsoGeo, darkPlateMat);
  torsoBody.castShadow = !isSoftwareGl;
  torso.add(torsoBody);

  const breastPlate = new THREE.Mesh(breastPlateGeo, steelMat);
  breastPlate.position.set(0, 0.37, -0.14);
  breastPlate.castShadow = !isSoftwareGl;
  torso.add(breastPlate);

  const chestRune = new THREE.Mesh(runeChestGeo, emberEdgeMat);
  chestRune.position.set(0, 0.4, -0.25);
  chestRune.scale.set(0.95, 1.35, 0.35);
  torso.add(chestRune);

  const furCollar = new THREE.Mesh(collarGeo, hairMat);
  furCollar.rotation.x = Math.PI / 2 + 0.12;
  furCollar.position.set(0, 0.58, 0.02);
  furCollar.scale.set(1.26, 0.9, 1.0);
  torso.add(furCollar);

  // 3-Segment Articulated Tattered Crimson Battle Cloak
  const capeSeg1Geo = new THREE.PlaneGeometry(0.68, 0.44, 4, 2);
  capeSeg1Geo.translate(0, -0.22, 0);
  const capeSeg2Geo = new THREE.PlaneGeometry(0.76, 0.44, 4, 2);
  capeSeg2Geo.translate(0, -0.22, 0);
  const capeSeg3Geo = new THREE.PlaneGeometry(0.84, 0.42, 4, 2);
  capeSeg3Geo.translate(0, -0.21, 0);
  disposables.push(capeSeg1Geo, capeSeg2Geo, capeSeg3Geo);

  const cape = new THREE.Mesh(capeSeg1Geo, crimsonClothMat);
  cape.position.set(0, 0.57, 0.22);
  cape.rotation.x = 0.14;
  cape.castShadow = !isSoftwareGl;
  torso.add(cape);

  const capeMid = new THREE.Group();
  capeMid.position.set(0, -0.42, 0);
  capeMid.add(new THREE.Mesh(capeSeg2Geo, crimsonClothMat));
  cape.add(capeMid);

  const capeLow = new THREE.Group();
  capeLow.position.set(0, -0.42, 0);
  capeLow.add(new THREE.Mesh(capeSeg3Geo, crimsonClothMat));
  capeMid.add(capeLow);

  // Sculpted Action-Figure Head: Carved Steel War-Helm with Cheek-Guards, Nasal Ridge, Jawline, Beard & Horns
  const head = new THREE.Group();
  head.position.set(0, 0.64, 0);
  torso.add(head);

  const neckGeo = new THREE.CylinderGeometry(0.085, 0.105, 0.12, 10);
  const skullGeo = makeLathedContour(
    [
      [0.08, 0.0],
      [0.125, 0.08],
      [0.14, 0.2],
      [0.115, 0.28],
      [0.0, 0.31],
    ],
    14,
    0.94,
    1.06,
  );
  const helmShellGeo = new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const browGeo = new THREE.BoxGeometry(0.28, 0.055, 0.16);
  const nasalGeo = new THREE.BoxGeometry(0.036, 0.12, 0.05);
  const cheekGeo = new THREE.BoxGeometry(0.05, 0.14, 0.14);
  const beardGeo = new THREE.ConeGeometry(0.11, 0.19, 8);
  const eyeGeo = new THREE.BoxGeometry(0.04, 0.016, 0.025);
  const hornGeo = createCurvedHornGeo(0.28, 0.032);
  disposables.push(neckGeo, skullGeo, helmShellGeo, browGeo, nasalGeo, cheekGeo, beardGeo, eyeGeo, hornGeo);

  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 0.05;
  head.add(neck);

  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.position.y = 0.05;
  skull.castShadow = !isSoftwareGl;
  head.add(skull);

  const beard = new THREE.Mesh(beardGeo, hairMat);
  beard.position.set(0, 0.04, -0.095);
  beard.rotation.x = Math.PI - 0.16;
  head.add(beard);

  const helmShell = new THREE.Mesh(helmShellGeo, steelMat);
  helmShell.position.y = 0.2;
  helmShell.castShadow = !isSoftwareGl;
  head.add(helmShell);

  const brow = new THREE.Mesh(browGeo, bronzeMat);
  brow.position.set(0, 0.22, -0.085);
  head.add(brow);

  const nasal = new THREE.Mesh(nasalGeo, bronzeMat);
  nasal.position.set(0, 0.165, -0.145);
  head.add(nasal);

  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, steelMat);
    cheek.position.set(s * 0.115, 0.145, -0.06);
    cheek.rotation.y = s * 0.35;
    head.add(cheek);

    const eye = new THREE.Mesh(eyeGeo, eyeGlowMat);
    eye.position.set(s * 0.048, 0.185, -0.132);
    head.add(eye);

    const horn = new THREE.Mesh(hornGeo, bronzeMat);
    horn.position.set(s * 0.12, 0.26, 0.0);
    horn.rotation.z = -s * 0.45;
    if (s < 0) horn.scale.x = -1;
    head.add(horn);
  }

  // Heavy Muscular Arms + Overlapping Pauldrons + Gauntleted Fists + Forged Battleaxes
  const pauldronGeo = new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.64);
  const spikeGeo = new THREE.ConeGeometry(0.036, 0.16, 6);
  const bicepGeo = makeLathedContour(
    [
      [0.082, -0.34],
      [0.108, -0.18],
      [0.102, 0.0],
    ],
    12,
  );
  const elbowGeo = new THREE.SphereGeometry(0.088, 10, 10);
  const gauntletGeo = makeLathedContour(
    [
      [0.072, -0.32],
      [0.088, -0.16],
      [0.095, 0.0],
    ],
    12,
  );
  const fistGeo = new THREE.SphereGeometry(0.072, 10, 8);
  const haftGeo = new THREE.CylinderGeometry(0.025, 0.028, 0.94, 8);
  const axeHeadGeo = createBeardedAxeHeadGeo();
  const axeEdgeGeo = new THREE.BoxGeometry(0.042, 0.5, 0.026);
  disposables.push(
    pauldronGeo,
    spikeGeo,
    bicepGeo,
    elbowGeo,
    gauntletGeo,
    fistGeo,
    haftGeo,
    axeHeadGeo,
    axeEdgeGeo,
  );

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.41, 0.52, 0);

    const pauldron = new THREE.Mesh(pauldronGeo, steelMat);
    pauldron.rotation.z = -side * 0.42;
    pauldron.scale.set(1.2, 0.92, 1.18);
    pauldron.castShadow = !isSoftwareGl;
    shoulder.add(pauldron);

    const sp1 = new THREE.Mesh(spikeGeo, bronzeMat);
    sp1.position.set(side * 0.08, 0.16, 0);
    sp1.rotation.z = -side * 0.45;
    shoulder.add(sp1);

    const bicep = new THREE.Mesh(bicepGeo, skinMat);
    bicep.castShadow = !isSoftwareGl;
    shoulder.add(bicep);

    const forearm = new THREE.Group();
    forearm.position.y = -0.34;
    shoulder.add(forearm);

    const elbow = new THREE.Mesh(elbowGeo, darkPlateMat);
    forearm.add(elbow);

    const gauntlet = new THREE.Mesh(gauntletGeo, steelMat);
    gauntlet.castShadow = !isSoftwareGl;
    forearm.add(gauntlet);

    const fist = new THREE.Mesh(fistGeo, darkPlateMat);
    fist.position.y = -0.33;
    forearm.add(fist);

    const weapon = new THREE.Group();
    weapon.position.set(0, -0.33, -0.05);
    weapon.rotation.x = -Math.PI / 2.15;
    forearm.add(weapon);

    const haft = new THREE.Mesh(haftGeo, leatherMat);
    haft.position.y = 0.25;
    weapon.add(haft);

    const pommel = new THREE.Mesh(fistGeo, bronzeMat);
    pommel.position.y = -0.22;
    pommel.scale.setScalar(0.65);
    weapon.add(pommel);

    const headMesh = new THREE.Mesh(axeHeadGeo, steelMat);
    headMesh.position.set(0, 0.56, -0.02);
    headMesh.rotation.y = Math.PI / 2;
    headMesh.castShadow = !isSoftwareGl;
    weapon.add(headMesh);

    const edgeStrip = new THREE.Mesh(axeEdgeGeo, emberEdgeMat);
    edgeStrip.position.set(0, 0.55, -0.43);
    edgeStrip.rotation.x = 0.08;
    weapon.add(edgeStrip);

    return { shoulder, forearm };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torso.add(leftArm.shoulder, rightArm.shoulder);

  // HDR Blooming Dynamic 3D Slash Ribbon Arcs
  const slashGeo = createCrescentSlashGeo(2.65, 0.88, Math.PI * 1.08);
  const slashMatR = new THREE.MeshBasicMaterial({
    color: 0xff8a24,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const slashMatL = slashMatR.clone();
  const slashArcR = new THREE.Mesh(slashGeo, slashMatR);
  slashArcR.position.set(0, 1.35, -0.22);
  slashArcR.visible = false;
  const slashArcL = new THREE.Mesh(slashGeo, slashMatL);
  slashArcL.position.set(0, 1.35, -0.22);
  slashArcL.visible = false;
  root.add(slashArcR, slashArcL);
  disposables.push(slashGeo, slashMatR, slashMatL);

  const auraGeo = new THREE.RingGeometry(1.0, 1.48, 32);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xff9824,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.position.y = 0.06;
  auraMesh.visible = false;
  root.add(auraMesh);
  disposables.push(auraGeo, auraMat);

  return {
    root,
    bodyPivot,
    hips,
    torso,
    head,
    leftShoulder: leftArm.shoulder,
    leftForearm: leftArm.forearm,
    rightShoulder: rightArm.shoulder,
    rightForearm: rightArm.forearm,
    leftLeg: leftLegBuilt.leg,
    leftShin: leftLegBuilt.shin,
    rightLeg: rightLegBuilt.leg,
    rightShin: rightLegBuilt.shin,
    cape,
    capeMid,
    capeLow,
    slashArcR,
    slashArcL,
    auraMesh,
    bladeMats: [emberEdgeMat],
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function updateKaelenAnimation(
  rig: HeroRig,
  action: PlayerAction,
  actionTime: number,
  actionDuration: number,
  moveSpeed: number,
  wrathActive: boolean,
  elapsed: number,
  dt: number,
) {
  const p = actionDuration > 0 ? THREE.MathUtils.clamp(actionTime / actionDuration, 0, 1) : 0;
  const damp = (cur: number, target: number, lambda = 18) =>
    THREE.MathUtils.damp(cur, target, lambda, dt);

  let hipY = 0.98;
  let torsoPitch = 0.05;
  let torsoYaw = 0;
  let lShX = 0.14,
    lShZ = -0.16,
    lFoX = -0.45;
  let rShX = 0.14,
    rShZ = 0.16,
    rFoX = -0.45;
  let lLegX = 0,
    lShinX = 0.06,
    rLegX = 0,
    rShinX = 0.06;

  if (action === 'idle') {
    const breath = Math.sin(elapsed * 2.4);
    hipY = 0.98 + breath * 0.015;
    torsoPitch = 0.06 + breath * 0.02;
    lShX = 0.2 + breath * 0.04;
    rShX = 0.2 - breath * 0.04;
    lShZ = -0.22;
    rShZ = 0.22;
    lFoX = -0.6;
    rFoX = -0.6;
  } else if (action === 'run') {
    const freq = Math.max(8, moveSpeed * 1.15);
    const s = Math.sin(elapsed * freq);
    const c = Math.cos(elapsed * freq);
    hipY = 0.94 + Math.abs(c) * 0.075;
    torsoPitch = 0.28;
    torsoYaw = -s * 0.22;
    lLegX = s * 0.72;
    rLegX = -s * 0.72;
    lShinX = Math.max(0.08, -c * 0.68 + 0.28);
    rShinX = Math.max(0.08, c * 0.68 + 0.28);
    lShX = -s * 0.68 + 0.15;
    rShX = s * 0.68 + 0.15;
    lShZ = -0.24;
    rShZ = 0.24;
    lFoX = -0.78;
    rFoX = -0.78;
  } else if (action === 'light1') {
    const swing = p < 0.3 ? -p / 0.3 : (p - 0.3) / 0.7;
    torsoYaw = p < 0.3 ? THREE.MathUtils.lerp(0, -0.7, p / 0.3) : THREE.MathUtils.lerp(-0.7, 0.85, swing);
    torsoPitch = 0.24;
    rShX = p < 0.3 ? THREE.MathUtils.lerp(0.2, 1.55, p / 0.3) : THREE.MathUtils.lerp(1.55, -0.95, swing);
    rShZ = p < 0.3 ? 0.85 : -0.45;
    rFoX = -0.25;
    lShX = -0.4;
    lLegX = -0.32;
    rLegX = 0.36;
  } else if (action === 'light2') {
    const swing = p < 0.28 ? -p / 0.28 : (p - 0.28) / 0.72;
    torsoYaw = p < 0.28 ? THREE.MathUtils.lerp(0.5, 0.82, p / 0.28) : THREE.MathUtils.lerp(0.82, -0.9, swing);
    torsoPitch = 0.26;
    lShX = p < 0.28 ? THREE.MathUtils.lerp(0.2, 1.65, p / 0.28) : THREE.MathUtils.lerp(1.65, -0.9, swing);
    lShZ = p < 0.28 ? -0.9 : 0.45;
    lFoX = -0.22;
    rShX = -0.35;
    lLegX = 0.35;
    rLegX = -0.32;
  } else if (action === 'light3') {
    torsoYaw = p * Math.PI * 2;
    torsoPitch = 0.32;
    hipY = 0.92 + Math.sin(p * Math.PI) * 0.24;
    lShX = 0.45;
    rShX = 0.45;
    lShZ = -1.25;
    rShZ = 1.25;
    lFoX = -0.15;
    rFoX = -0.15;
  } else if (action === 'heavy') {
    if (p < 0.42) {
      const w = p / 0.42;
      hipY = 0.98 + Math.sin(w * Math.PI * 0.5) * 0.35;
      torsoPitch = THREE.MathUtils.lerp(0.1, -0.35, w);
      lShX = THREE.MathUtils.lerp(0.2, 2.35, w);
      rShX = THREE.MathUtils.lerp(0.2, 2.35, w);
      lFoX = -0.25;
      rFoX = -0.25;
    } else {
      const s = (p - 0.42) / 0.58;
      hipY = 0.85;
      torsoPitch = THREE.MathUtils.lerp(-0.35, 0.58, Math.min(1, s * 2.2));
      lShX = THREE.MathUtils.lerp(2.35, -0.85, Math.min(1, s * 2.4));
      rShX = THREE.MathUtils.lerp(2.35, -0.85, Math.min(1, s * 2.4));
      lLegX = -0.45;
      rLegX = 0.42;
      lShinX = 0.55;
    }
  } else if (action === 'dodge') {
    hipY = 0.78;
    torsoPitch = 0.65;
    lLegX = -0.55;
    rLegX = 0.48;
    lShX = -0.75;
    rShX = -0.75;
  } else if (action === 'block') {
    hipY = 0.92;
    torsoPitch = 0.16;
    lShX = 0.85;
    rShX = 0.85;
    lShZ = 0.45;
    rShZ = -0.45;
    lFoX = -1.1;
    rFoX = -1.1;
    lLegX = -0.25;
    rLegX = 0.25;
  } else if (action === 'parry_success') {
    torsoPitch = -0.15;
    lShX = 0.9;
    rShX = 0.9;
    lShZ = -1.15;
    rShZ = 1.15;
    lFoX = -0.2;
    rFoX = -0.2;
  } else if (action === 'hit') {
    torsoPitch = -0.32;
    lShX = -0.3;
    rShX = -0.3;
    lShZ = -0.5;
    rShZ = 0.5;
  } else if (action === 'wrath' || action === 'execute') {
    hipY = 1.02;
    torsoPitch = -0.24;
    lShX = 1.75;
    rShX = 1.75;
    lShZ = -0.85;
    rShZ = 0.85;
  }

  rig.hips.position.y = damp(rig.hips.position.y, hipY, 22);
  rig.torso.rotation.x = damp(rig.torso.rotation.x, torsoPitch, 20);
  rig.torso.rotation.y = action === 'light3' ? torsoYaw : damp(rig.torso.rotation.y, torsoYaw, 22);
  rig.leftShoulder.rotation.x = damp(rig.leftShoulder.rotation.x, lShX, 24);
  rig.leftShoulder.rotation.z = damp(rig.leftShoulder.rotation.z, lShZ, 24);
  rig.leftForearm.rotation.x = damp(rig.leftForearm.rotation.x, lFoX, 24);
  rig.rightShoulder.rotation.x = damp(rig.rightShoulder.rotation.x, rShX, 24);
  rig.rightShoulder.rotation.z = damp(rig.rightShoulder.rotation.z, rShZ, 24);
  rig.rightForearm.rotation.x = damp(rig.rightForearm.rotation.x, rFoX, 24);
  rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, lLegX, 20);
  rig.leftShin.rotation.x = damp(rig.leftShin.rotation.x, lShinX, 20);
  rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, rLegX, 20);
  rig.rightShin.rotation.x = damp(rig.rightShin.rotation.x, rShinX, 20);

  const windLift = 0.14 + Math.min(0.45, moveSpeed * 0.048) + (action === 'dodge' ? 0.55 : 0);
  rig.cape.rotation.x = damp(rig.cape.rotation.x, windLift + Math.sin(elapsed * 4.2) * 0.08, 12);
  rig.capeMid.rotation.x = Math.sin(elapsed * 6.5 - 0.8) * (0.1 + moveSpeed * 0.025);
  rig.capeLow.rotation.x = Math.sin(elapsed * 7.8 - 1.6) * (0.14 + moveSpeed * 0.032);

  rig.slashArcR.visible = false;
  rig.slashArcL.visible = false;
  if (action === 'light1' && p > 0.18 && p < 0.78) {
    rig.slashArcR.visible = true;
    rig.slashArcR.rotation.set(0.22, THREE.MathUtils.lerp(-0.9, 1.2, p), 0.18);
    (rig.slashArcR.material as THREE.MeshBasicMaterial).opacity =
      Math.sin(((p - 0.18) / 0.6) * Math.PI) * 0.92;
  } else if (action === 'light2' && p > 0.18 && p < 0.78) {
    rig.slashArcL.visible = true;
    rig.slashArcL.rotation.set(-0.24, THREE.MathUtils.lerp(1.1, -1.2, p), -0.2);
    (rig.slashArcL.material as THREE.MeshBasicMaterial).opacity =
      Math.sin(((p - 0.18) / 0.6) * Math.PI) * 0.92;
  } else if (action === 'light3' && p > 0.12 && p < 0.92) {
    rig.slashArcR.visible = true;
    rig.slashArcL.visible = true;
    rig.slashArcR.rotation.set(0.08, p * Math.PI * 2.5, 0.06);
    rig.slashArcL.rotation.set(-0.08, p * Math.PI * 2.5 + Math.PI, -0.06);
    const op = Math.sin(((p - 0.12) / 0.8) * Math.PI) * 0.95;
    (rig.slashArcR.material as THREE.MeshBasicMaterial).opacity = op;
    (rig.slashArcL.material as THREE.MeshBasicMaterial).opacity = op;
  } else if (action === 'heavy' && p > 0.44 && p < 0.86) {
    rig.slashArcR.visible = true;
    rig.slashArcR.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    (rig.slashArcR.material as THREE.MeshBasicMaterial).opacity = 0.95;
  }

  rig.auraMesh.visible = wrathActive;
  if (wrathActive) {
    rig.auraMesh.rotation.y = elapsed * 3.5;
    rig.auraMesh.scale.setScalar(1 + Math.sin(elapsed * 8) * 0.08);
    (rig.auraMesh.material as THREE.MeshBasicMaterial).opacity = 0.75;
  }
  rig.bladeMats[0].emissiveIntensity = wrathActive ? 3.2 : 1.85;
}

export function createEnemyRig(
  kind: EnemyKind,
  textures: GameTextures,
  isSoftwareGl: boolean,
): EnemyRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const scale =
    kind === 'malakor'
      ? 1.76
      : kind === 'warden'
        ? 1.28
        : kind === 'reaver'
          ? 1.1
          : kind === 'stalker'
            ? 0.96
            : 1.08;

  addContactShadow(root, textures.contactShadow, 1.02 * scale, disposables);

  const plateHex =
    kind === 'malakor'
      ? 0x1e1a24
      : kind === 'warden'
        ? 0x383e4a
        : kind === 'reaver'
          ? 0x2c203a
          : kind === 'stalker'
            ? 0x2f282b
            : 0x45413e;
  const trimHex = kind === 'malakor' ? 0xd9a145 : kind === 'warden' ? 0xa38958 : 0x7a7165;
  const glowHex = kind === 'malakor' ? 0xff4216 : kind === 'reaver' ? 0xc052ff : 0xff7b1f;

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: plateHex,
    roughness: 0.4,
    metalness: 0.86,
    clearcoat: 0.25,
    anisotropy: 0.55,
  });
  textures.bindMaterial(armorMat, 'metal', 1, 1);

  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: kind === 'stalker' ? 0x3d3330 : 0x292624,
    roughness: 0.82,
    metalness: 0.14,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: trimHex,
    roughness: 0.3,
    metalness: 0.9,
    clearcoat: 0.3,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: kind === 'malakor' ? 2.8 : 2.0,
    roughness: 0.2,
    toneMapped: false,
  });

  const capeMat = new THREE.MeshStandardMaterial({
    color: kind === 'malakor' ? 0x421014 : 0x241c2c,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  disposables.push(armorMat, darkUnderMat, trimMat, glowMat, capeMat);

  // Bulky Action-Figure Enemy Legs (Muscular Contoured Cuisses + Flared Sabaton Greaves)
  const thighGeo = makeLathedContour(
    [
      [0.105 * scale, -0.45 * scale],
      [0.135 * scale, -0.26 * scale],
      [0.145 * scale, -0.06 * scale],
      [0.132 * scale, 0.0],
    ],
    12,
  );
  const greaveGeo = makeLathedContour(
    [
      [0.08 * scale, -0.88 * scale],
      [0.105 * scale, -0.7 * scale],
      [0.12 * scale, -0.54 * scale],
      [0.105 * scale, -0.45 * scale],
    ],
    12,
  );
  const bootGeo = new THREE.BoxGeometry(0.16 * scale, 0.12 * scale, 0.29 * scale);
  disposables.push(thighGeo, greaveGeo, bootGeo);

  const buildEnemyLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff * scale, 0.92 * scale, 0);
    const thigh = new THREE.Mesh(thighGeo, darkUnderMat);
    thigh.castShadow = !isSoftwareGl;
    leg.add(thigh);
    const greave = new THREE.Mesh(greaveGeo, armorMat);
    greave.castShadow = !isSoftwareGl;
    leg.add(greave);
    const boot = new THREE.Mesh(bootGeo, armorMat);
    boot.position.set(0, -0.86 * scale, -0.05 * scale);
    leg.add(boot);
    return leg;
  };
  const leftLeg = buildEnemyLeg(-0.18);
  const rightLeg = buildEnemyLeg(0.18);
  bodyPivot.add(leftLeg, rightLeg);

  // Muscular Armored Torso & Beveled Breastplate
  const torso = new THREE.Group();
  torso.position.y = 0.94 * scale;
  bodyPivot.add(torso);

  const torsoGeo = makeLathedContour(
    [
      [0.2 * scale, 0.0],
      [0.23 * scale, 0.16 * scale],
      [0.33 * scale, 0.4 * scale],
      [0.35 * scale, 0.56 * scale],
      [0.21 * scale, 0.65 * scale],
    ],
    14,
    1.16,
    0.78,
  );
  const breastGeo = createBreastplateGeo(scale * 1.06);
  const coreGeo = new THREE.OctahedronGeometry(0.095 * scale, 0);
  const waistTassetGeo = new THREE.BoxGeometry(0.22 * scale, 0.32 * scale, 0.06 * scale);
  disposables.push(torsoGeo, breastGeo, coreGeo, waistTassetGeo);

  const torsoBody = new THREE.Mesh(torsoGeo, darkUnderMat);
  torsoBody.castShadow = !isSoftwareGl;
  torso.add(torsoBody);

  const breast = new THREE.Mesh(breastGeo, armorMat);
  breast.position.set(0, 0.38 * scale, -0.14 * scale);
  breast.castShadow = !isSoftwareGl;
  torso.add(breast);

  for (const s of [-1, 1]) {
    const tas = new THREE.Mesh(waistTassetGeo, armorMat);
    tas.position.set(s * 0.24 * scale, -0.08 * scale, -0.02 * scale);
    tas.rotation.z = -s * 0.16;
    torso.add(tas);
  }

  if (kind === 'malakor' || kind === 'reaver') {
    const core = new THREE.Mesh(coreGeo, glowMat);
    core.position.set(0, 0.42 * scale, -0.26 * scale);
    torso.add(core);
  }

  // Sculpted Menacing War-Helm + Visor + Cheek Plates + Glowing Eyes + Crown Horns
  const head = new THREE.Group();
  head.position.set(0, 0.68 * scale, 0);
  torso.add(head);

  const helmBodyGeo = makeLathedContour(
    [
      [0.09 * scale, 0.0],
      [0.145 * scale, 0.1 * scale],
      [0.16 * scale, 0.22 * scale],
      [0.125 * scale, 0.3 * scale],
      [0.0, 0.34 * scale],
    ],
    14,
    0.94,
    1.08,
  );
  const visorGeo = new THREE.BoxGeometry(0.24 * scale, 0.06 * scale, 0.16 * scale);
  const jawGuardGeo = new THREE.BoxGeometry(0.2 * scale, 0.1 * scale, 0.14 * scale);
  const eyeGeo = new THREE.BoxGeometry(0.044 * scale, 0.018 * scale, 0.026 * scale);
  const crestGeo = new THREE.BoxGeometry(0.045 * scale, 0.18 * scale, 0.26 * scale);
  const hornGeo = createCurvedHornGeo((kind === 'malakor' ? 0.62 : 0.26) * scale, 0.036 * scale);
  disposables.push(helmBodyGeo, visorGeo, jawGuardGeo, eyeGeo, crestGeo, hornGeo);

  const helm = new THREE.Mesh(helmBodyGeo, armorMat);
  helm.castShadow = !isSoftwareGl;
  head.add(helm);

  const visor = new THREE.Mesh(visorGeo, trimMat);
  visor.position.set(0, 0.2 * scale, -0.09 * scale);
  head.add(visor);

  const jawGuard = new THREE.Mesh(jawGuardGeo, armorMat);
  jawGuard.position.set(0, 0.08 * scale, -0.08 * scale);
  head.add(jawGuard);

  const crest = new THREE.Mesh(crestGeo, trimMat);
  crest.position.set(0, 0.32 * scale, 0.02 * scale);
  head.add(crest);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, glowMat);
    eye.position.set(s * 0.048 * scale, 0.165 * scale, -0.148 * scale);
    head.add(eye);

    if (kind === 'malakor' || kind === 'warden' || kind === 'sentinel') {
      const horn = new THREE.Mesh(hornGeo, kind === 'malakor' ? glowMat : trimMat);
      horn.position.set(s * 0.13 * scale, 0.24 * scale, 0);
      horn.rotation.z = -s * 0.48;
      if (s < 0) horn.scale.x = -1;
      head.add(horn);
    }
  }

  // Bulky Articulated Enemy Arms + Layered Pauldrons + Beveled Weapons
  const pauldronGeo = new THREE.SphereGeometry(0.195 * scale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.64);
  const bicepGeo = makeLathedContour(
    [
      [0.082 * scale, -0.34 * scale],
      [0.11 * scale, -0.16 * scale],
      [0.105 * scale, 0.0],
    ],
    10,
  );
  const forearmGeo = makeLathedContour(
    [
      [0.072 * scale, -0.33 * scale],
      [0.092 * scale, -0.16 * scale],
      [0.096 * scale, 0.0],
    ],
    10,
  );
  const fistGeo = new THREE.SphereGeometry(0.075 * scale, 8, 8);
  const swordGeo = createGreatswordBladeGeo(
    kind === 'malakor' ? 2.5 : 1.32 * scale,
    kind === 'malakor' ? 0.26 : 0.14 * scale,
  );
  const hiltGeo = new THREE.CylinderGeometry(0.026 * scale, 0.032 * scale, 0.36 * scale, 6);
  const guardGeo = new THREE.BoxGeometry(0.42 * scale, 0.055 * scale, 0.075 * scale);
  disposables.push(pauldronGeo, bicepGeo, forearmGeo, fistGeo, swordGeo, hiltGeo, guardGeo);

  const buildEnemyArm = (side: -1 | 1, armed: boolean) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.42 * scale, 0.54 * scale, 0);

    const pauldron = new THREE.Mesh(pauldronGeo, armorMat);
    pauldron.rotation.z = -side * 0.4;
    pauldron.scale.set(1.18, 0.9, 1.15);
    pauldron.castShadow = !isSoftwareGl;
    arm.add(pauldron);

    const upper = new THREE.Mesh(bicepGeo, darkUnderMat);
    arm.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.34 * scale;
    arm.add(forearm);

    const bracer = new THREE.Mesh(forearmGeo, armorMat);
    forearm.add(bracer);

    const fist = new THREE.Mesh(fistGeo, trimMat);
    fist.position.y = -0.34 * scale;
    forearm.add(fist);

    if (armed) {
      const weap = new THREE.Group();
      weap.position.set(0, -0.33 * scale, -0.05 * scale);
      weap.rotation.x = -Math.PI / 2.2;
      forearm.add(weap);

      weap.add(new THREE.Mesh(hiltGeo, trimMat));
      const guard = new THREE.Mesh(guardGeo, trimMat);
      guard.position.y = 0.16 * scale;
      weap.add(guard);

      const blade = new THREE.Mesh(swordGeo, kind === 'malakor' ? glowMat : armorMat);
      blade.position.y = 0.18 * scale;
      blade.castShadow = !isSoftwareGl;
      weap.add(blade);
    }

    return { arm, forearm };
  };

  const leftArmBuilt = buildEnemyArm(-1, kind === 'stalker' || kind === 'reaver');
  const rightArmBuilt = buildEnemyArm(1, true);
  torso.add(leftArmBuilt.arm, rightArmBuilt.arm);

  let shieldMesh: THREE.Mesh | null = null;
  if (kind === 'warden') {
    const shGeo = createTowerShieldGeo(0.84, 1.42);
    shieldMesh = new THREE.Mesh(shGeo, trimMat);
    shieldMesh.position.set(-0.16, -0.15, -0.28);
    shieldMesh.castShadow = !isSoftwareGl;
    leftArmBuilt.forearm.add(shieldMesh);
    disposables.push(shGeo);
  }

  let capeMesh: THREE.Mesh | null = null;
  if (kind === 'malakor') {
    const cGeo = new THREE.PlaneGeometry(1.48, 2.35, 4, 4);
    cGeo.translate(0, -1.16, 0);
    capeMesh = new THREE.Mesh(cGeo, capeMat);
    capeMesh.position.set(0, 0.62 * scale, 0.28 * scale);
    capeMesh.rotation.x = 0.16;
    torso.add(capeMesh);
    disposables.push(cGeo);
  }

  let wingL: THREE.Group | null = null;
  let wingR: THREE.Group | null = null;
  if (kind === 'reaver') {
    const wGeo = new THREE.BoxGeometry(1.3, 0.44, 0.045);
    wingL = new THREE.Group();
    wingL.position.set(-0.24, 0.48, 0.24);
    const wmL = new THREE.Mesh(wGeo, glowMat);
    wmL.position.x = -0.64;
    wingL.add(wmL);

    wingR = new THREE.Group();
    wingR.position.set(0.24, 0.48, 0.24);
    const wmR = new THREE.Mesh(wGeo, glowMat);
    wmR.position.x = 0.64;
    wingR.add(wmR);

    torso.add(wingL, wingR);
    disposables.push(wGeo);
  }

  const telGeo = new THREE.RingGeometry(0.82 * scale, 1.12 * scale, 32);
  telGeo.rotateX(-Math.PI / 2);
  const telMat = new THREE.MeshBasicMaterial({
    color: 0xff3b22,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const telegraphRing = new THREE.Mesh(telGeo, telMat);
  telegraphRing.position.y = 0.06;
  telegraphRing.visible = false;
  root.add(telegraphRing);
  disposables.push(telGeo, telMat);

  armorMat.userData.baseEmissiveHex = 0x000000;
  armorMat.userData.baseEmissiveIntensity = 0;
  trimMat.userData.baseEmissiveHex = 0x000000;
  trimMat.userData.baseEmissiveIntensity = 0;

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArm: leftArmBuilt.arm,
    leftForearm: leftArmBuilt.forearm,
    rightArm: rightArmBuilt.arm,
    rightForearm: rightArmBuilt.forearm,
    leftLeg,
    rightLeg,
    capeMesh,
    wingL,
    wingR,
    shieldMesh,
    telegraphRing,
    flashMaterials: [armorMat, trimMat],
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function updateEnemyAnimation(
  rig: EnemyRig,
  kind: EnemyKind,
  state: EnemyState,
  stateTimer: number,
  stateDuration: number,
  elapsed: number,
  dt: number,
  hitFlash: number,
) {
  for (let i = 0; i < rig.flashMaterials.length; i++) {
    const mat = rig.flashMaterials[i];
    if (hitFlash > 0) {
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = hitFlash * 1.1;
    } else {
      const baseHex =
        typeof mat.userData.baseEmissiveHex === 'number' ? mat.userData.baseEmissiveHex : 0x000000;
      const baseInt =
        typeof mat.userData.baseEmissiveIntensity === 'number'
          ? mat.userData.baseEmissiveIntensity
          : 0;
      mat.emissive.setHex(baseHex);
      mat.emissiveIntensity = baseInt;
    }
  }

  rig.telegraphRing.visible = false;
  if (state === 'windup') {
    const p = stateDuration > 0 ? THREE.MathUtils.clamp(stateTimer / stateDuration, 0, 1) : 0;
    rig.telegraphRing.visible = true;
    rig.telegraphRing.scale.setScalar(0.85 + p * 0.65);
    (rig.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.4 + p * 0.55;
  }

  const damp = (cur: number, target: number, lambda = 16) =>
    THREE.MathUtils.damp(cur, target, lambda, dt);
  const p = stateDuration > 0 ? THREE.MathUtils.clamp(stateTimer / stateDuration, 0, 1) : 0;

  let bodyY = kind === 'reaver' ? 0.55 + Math.sin(elapsed * 4.2) * 0.18 : 0;
  let bodyRotX = 0;
  let torsoPitch = 0.08;
  let torsoYaw = 0;
  let rArmX = 0.25,
    lArmX = 0.25,
    lLegX = 0,
    rLegX = 0;

  if (state === 'dead') {
    bodyRotX = -Math.PI * 0.48 * Math.min(1, p * 1.8);
    bodyY = 0.18;
  } else if (state === 'stagger') {
    torsoPitch = -0.35;
    rArmX = -0.45;
    lArmX = -0.45;
  } else if (state === 'chase') {
    const stride = Math.sin(elapsed * (kind === 'stalker' ? 12 : 8.5));
    torsoPitch = kind === 'stalker' ? 0.42 : 0.22;
    lLegX = stride * 0.62;
    rLegX = -stride * 0.62;
    rArmX = -stride * 0.45 + 0.35;
    lArmX = stride * 0.45 + 0.35;
  } else if (state === 'windup') {
    torsoPitch = -0.25;
    torsoYaw = -0.55 * p;
    rArmX = THREE.MathUtils.lerp(0.3, 2.25, p);
    lArmX = kind === 'malakor' ? THREE.MathUtils.lerp(0.2, 1.4, p) : 0.4;
  } else if (state === 'attack') {
    torsoPitch = 0.46;
    torsoYaw = THREE.MathUtils.lerp(-0.55, 0.72, p);
    rArmX = THREE.MathUtils.lerp(2.25, -0.95, Math.min(1, p * 2.2));
  }

  rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, bodyY, 16);
  rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, bodyRotX, 14);
  rig.torso.rotation.x = damp(rig.torso.rotation.x, torsoPitch, 18);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoYaw, 18);
  rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, rArmX, 20);
  rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, lArmX, 20);
  rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, lLegX, 18);
  rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, rLegX, 18);

  if (rig.capeMesh) {
    rig.capeMesh.rotation.x = 0.16 + Math.sin(elapsed * 4.5) * 0.1;
  }
  if (rig.wingL && rig.wingR) {
    const flap = Math.sin(elapsed * 6.5) * 0.32;
    rig.wingL.rotation.y = flap;
    rig.wingR.rotation.y = -flap;
  }
}
