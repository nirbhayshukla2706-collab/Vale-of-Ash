import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CharacterAssetKey = 'barbarian' | 'knight' | 'skeleton_warrior' | 'skeleton_minion';

const KAYKIT_URLS: Record<CharacterAssetKey, string> = {
  barbarian:
    'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/main/addons/kaykit_character_pack_adventures/Characters/gltf/Barbarian.glb',
  knight:
    'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0/main/addons/kaykit_character_pack_adventures/Characters/gltf/Knight.glb',
  skeleton_warrior:
    'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0/main/addons/kaykit_character_pack_skeletons/Characters/gltf/Skeleton_Warrior.glb',
  skeleton_minion:
    'https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0/main/addons/kaykit_character_pack_skeletons/Characters/gltf/Skeleton_Minion.glb',
};

const cache = new Map<CharacterAssetKey, Promise<GLTF | null>>();
const loader = new GLTFLoader();
loader.setCrossOrigin('anonymous');

export function loadCharacterGlb(key: CharacterAssetKey): Promise<GLTF | null> {
  const existing = cache.get(key);
  if (existing) return existing;

  const promise = new Promise<GLTF | null>((resolve) => {
    loader.load(
      KAYKIT_URLS[key],
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null),
    );
  });
  cache.set(key, promise);
  return promise;
}

export function preloadAllCharacterGlbs(): Promise<void> {
  return Promise.all([
    loadCharacterGlb('barbarian'),
    loadCharacterGlb('knight'),
    loadCharacterGlb('skeleton_warrior'),
    loadCharacterGlb('skeleton_minion'),
  ]).then(() => undefined);
}

export interface ClonedCharacterGlb {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
}

export function instantiateCharacterGlb(gltf: GLTF): ClonedCharacterGlb {
  const cloned = SkeletonUtils.clone(gltf.scene);
  // KayKit GLBs face +Z; rotate 180 deg so forward is -Z matching game orientation
  cloned.rotation.y = Math.PI;
  const mixer = new THREE.AnimationMixer(cloned);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of gltf.animations) {
    actions.set(clip.name, mixer.clipAction(clip));
  }
  return { scene: cloned, mixer, actions };
}
