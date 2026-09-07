import * as THREE from 'three';
import { BufferGeometryLoader } from 'three/src/loaders/BufferGeometryLoader.js';

const geometryLoader = new BufferGeometryLoader();
const modelCache = new Map<string, THREE.Group>();
let manifestCache: { data: Record<string, any>; promise: Promise<Record<string, any>> | null } = { data: null as any, promise: null };

const PIECE_CODES: Record<string, string> = {
  pawn: 'P',
  rook: 'R',
  knight: 'N',
  bishop: 'B',
  queen: 'Q',
  king: 'K',
};

const TARGET_KING_HEIGHT = 1.4;
const MAX_FOOTPRINT = 0.95;
const SQUARE_SIZE = 1.0;

async function loadManifest(basePath: string): Promise<Record<string, any>> {
  if (manifestCache.data) return manifestCache.data;
  if (!manifestCache.promise) {
    manifestCache.promise = fetch(`${basePath}/manifest.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`manifest ${r.status}`);
        return r.json();
      })
      .then((data) => {
        manifestCache.data = data;
        return data;
      });
  }
  return manifestCache.promise;
}

function computeScale(manifest: Record<string, any>, set: string, code: string): number {
  const report = manifest?.report?.[set];
  if (!report) return 1;
  const entry = report[code];
  const kingHeight = report.K?.height ?? TARGET_KING_HEIGHT;
  const kingScale = TARGET_KING_HEIGHT / kingHeight;
  // Per-piece footprint clamp, else use the global king-scaled size
  const footprint = entry?.footprint ?? [1, 1];
  const footprintScale = MAX_FOOTPRINT / Math.max(footprint[0], footprint[1]);
  return Math.min(kingScale, footprintScale);
}

async function loadPieceGeometry(set: string, code: string, basePath: string): Promise<THREE.BufferGeometry | null> {
  const url = `${basePath}/${set}/${code}.json`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const json = await res.json();
  const geometry = geometryLoader.parse(json);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Center the geometry on XZ=0 and sit its base on Y=0.
// Uses bounding box center for XZ centering and applies the manifest's recenteredBy offset.
function centerGeometry(geometry: THREE.BufferGeometry, recenterBy: [number, number, number]): void {
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox!;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const baseY = bb.min.y;
  const m = new THREE.Matrix4();
  m.makeTranslation(
    -cx + recenterBy[0],
    -baseY + recenterBy[1],
    -cz + recenterBy[2],
  );
  geometry.applyMatrix4(m);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export async function loadPieceModel(type: string, side: 'white' | 'black', set = 'classic'): Promise<THREE.Group | null> {
  const key = `${set}_${type}_${side}`;
  const cached = modelCache.get(key);
  if (cached) return cached.clone(true);

  const basePath = '/models';
  const manifest = await loadManifest(basePath);
  const code = PIECE_CODES[type];
  if (!code) return null;

  const geometry = await loadPieceGeometry(set, code, basePath);
  if (!geometry) return null;

  const report = manifest?.report?.[set]?.[code];
  const recenterBy: [number, number, number] = (report?.recenteredBy as [number, number, number]) ?? [0, 0, 0];

  centerGeometry(geometry, recenterBy);

  const scale = computeScale(manifest, set, code);

  const mat = new THREE.MeshStandardMaterial({
    color: side === 'white' ? 0xf5f0e1 : 0x1a1a1a,
    metalness: side === 'white' ? 0.20 : 0.50,
    roughness: side === 'white' ? 0.35 : 0.40,
    envMapIntensity: side === 'white' ? 1.0 : 0.8,
  });

  const mesh = new THREE.Mesh(geometry, mat);
  mesh.scale.setScalar(scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);

  if (side === 'black') {
    group.rotation.y = Math.PI;
  }

  const radius = (geometry.boundingSphere?.radius ?? 1) * scale;
  group.userData.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);

  const prototype = group.clone(true);
  modelCache.set(key, prototype);
  return prototype.clone(true);
}

export async function preloadPieceModels(types: string[], set = 'classic'): Promise<Map<string, THREE.Group>> {
  const results = new Map<string, THREE.Group>();
  const pending: Promise<void>[] = [];
  for (const type of types) {
    for (const side of ['white', 'black'] as const) {
      const key = `${type}_${side}`;
      pending.push(
        loadPieceModel(type, side, set).then((model) => {
          if (model) results.set(key, model);
        }),
      );
    }
  }
  await Promise.all(pending);
  return results;
}