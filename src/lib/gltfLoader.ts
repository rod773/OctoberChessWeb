import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';

const objLoader = new OBJLoader();
const mtlLoader = new MTLLoader();
const modelCache = new Map<string, THREE.Group>();

export function getCachedPieceModel(key: string): THREE.Group | undefined {
  return modelCache.get(key);
}

export function loadPieceModel(type: string, side: 'white' | 'black'): Promise<THREE.Group | null> {
  const key = `${type}_${side}`;
  const cached = modelCache.get(key);
  if (cached) return Promise.resolve(cached);

  const materialPath = `/chessboard/obj/${type}_${side === 'white' ? 'w' : 'b'}.mtl`;
  const objectPath = `/chessboard/obj/${type}_${side === 'white' ? 'w' : 'b'}.obj`;

  return new Promise((resolve) => {
    mtlLoader.load(
      materialPath,
      (materials) => {
        materials.preload();
        objLoader.setMaterials(materials);
        objLoader.load(
          objectPath,
          (obj) => {
            const scene = obj as THREE.Group;
            scene.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
              }
            });
            modelCache.set(key, scene);
            resolve(scene);
          },
          undefined,
          () => {
            resolve(null);
          },
        );
      },
      undefined,
      () => {
        resolve(null);
      },
    );
  });
}

export function preloadPieceModels(types: string[]): Promise<Map<string, THREE.Group>> {
  const results = new Map<string, THREE.Group>();
  const pending: Promise<void>[] = [];
  for (const type of types) {
    for (const side of ['white', 'black'] as const) {
      const key = `${type}_${side}`;
      pending.push(
        loadPieceModel(type, side).then((model) => {
          if (model) results.set(key, model);
        }),
      );
    }
  }
  return Promise.all(pending).then(() => results);
}
