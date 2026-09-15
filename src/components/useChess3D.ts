'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as CANNON from 'cannon-es';
import { GameState, Position, Move } from '@/lib/chess';
import {
  createInitialState, getPiece, getValidMoves,
  applyMoveToState, isInCheck, isCheckmate, isStalemate, toAlgebraic,
} from '@/lib/engine';
import { getBestMoveAsync } from '@/lib/aiWorkerClient';
import { preloadPieceModels } from '@/lib/gltfLoader';
import { recordWin, getEquippedSkin } from '@/lib/rewards';
import { recordGameResult, getAISkillMultiplier } from '@/lib/learning';
import type useGameTimer from './useGameTimer';

export const DIFFICULTY_LEVELS = [
  { label: 'Beginner (4 plies)',      depth: 4,  timeLimit: 2000  },
  { label: 'Easy (5 plies)',          depth: 5,  timeLimit: 4000  },
  { label: 'Medium (6 plies)',        depth: 6,  timeLimit: 8000  },
  { label: 'Hard (7 plies)',          depth: 7,  timeLimit: 15000 },
  { label: 'Expert (8 plies)',        depth: 8,  timeLimit: 25000 },
  { label: 'Master (9 plies)',        depth: 9,  timeLimit: 40000 },
  { label: 'Grandmaster (10 plies)',  depth: 10, timeLimit: 60000 },
  { label: 'Champion (11 plies)',     depth: 11, timeLimit: 90000 },
  { label: 'Legend (12 plies)',       depth: 12, timeLimit: 150000 },
  { label: 'Immortal (14 plies)',     depth: 14, timeLimit: 240000 },
  { label: 'God (16 plies)',          depth: 16, timeLimit: 360000 },
] as const;

const DEFAULT_DIFFICULTY = 3;

// ---------------------------------------------------------------------------
// Lathe profiles — classic Staunton-style silhouettes
// Each profile is the right-hand cross-section revolved 360° around Y.
// Units are normalised to roughly 1.0 tall so PIECE_SCALE controls size.
// ---------------------------------------------------------------------------
const v2 = (x: number, y: number) => new THREE.Vector2(x, y);

// Wide base → waist → round head
const PROFILES: Record<string, THREE.Vector2[]> = {
  pawn: [
    v2(.000,.000), v2(.220,.000), v2(.240,.025), v2(.220,.050),
    v2(.180,.070), v2(.130,.120), v2(.090,.180), v2(.075,.260),
    v2(.085,.300), v2(.075,.340), v2(.110,.420), v2(.140,.480),
    v2(.140,.560), v2(.110,.580), v2(.075,.560), v2(.075,.420),
    // round head approximated with a thick collar + ball on top
    v2(.095,.620), v2(.110,.680), v2(.100,.740), v2(.000,.740),
  ],
  rook: [
    v2(.000,.000), v2(.240,.000), v2(.260,.025), v2(.240,.055),
    v2(.190,.080), v2(.140,.140), v2(.110,.200), v2(.100,.290),
    v2(.115,.330), v2(.105,.370), v2(.120,.600), v2(.170,.630),
    v2(.175,.780), v2(.160,.800), v2(.160,.860), v2(.175,.860),
    v2(.175,.920), v2(.000,.920),
  ],
  knight: [
    // Base + neck only — head is built from separate meshes
    v2(.000,.000), v2(.235,.000), v2(.255,.025), v2(.235,.055),
    v2(.185,.080), v2(.140,.140), v2(.110,.200), v2(.100,.300),
    v2(.115,.340), v2(.105,.380), v2(.095,.500), v2(.080,.580),
    v2(.070,.650), v2(.000,.650),
  ],
  bishop: [
    v2(.000,.000), v2(.230,.000), v2(.250,.025), v2(.230,.055),
    v2(.180,.080), v2(.130,.140), v2(.095,.200), v2(.080,.290),
    v2(.095,.330), v2(.080,.370), v2(.060,.520), v2(.050,.680),
    v2(.055,.760), v2(.065,.820), v2(.060,.870), v2(.045,.910),
    v2(.040,.950), v2(.000,.950),
  ],
  queen: [
    v2(.000,.000), v2(.255,.000), v2(.275,.025), v2(.255,.055),
    v2(.200,.080), v2(.150,.145), v2(.110,.210), v2(.095,.300),
    v2(.110,.345), v2(.095,.385), v2(.070,.560), v2(.080,.700),
    v2(.110,.760), v2(.120,.820), v2(.105,.875), v2(.080,.910),
    v2(.065,.950), v2(.060,.990), v2(.000,.990),
  ],
  king: [
    v2(.000,.000), v2(.265,.000), v2(.285,.025), v2(.265,.055),
    v2(.210,.080), v2(.155,.150), v2(.115,.215), v2(.100,.310),
    v2(.115,.355), v2(.100,.395), v2(.075,.570), v2(.085,.710),
    v2(.120,.775), v2(.130,.840), v2(.115,.895), v2(.085,.930),
    v2(.070,.960), v2(.000,.960),
  ],
};

// ---------------------------------------------------------------------------
// Materials — copper (white side) and charcoal (black side)
// ---------------------------------------------------------------------------
const DEFAULT_WHITE_COLOR = 0xc9943e;
const DEFAULT_BLACK_COLOR = 0x2a2a2a;
const pieceSkinOverride = { white: DEFAULT_WHITE_COLOR, black: DEFAULT_BLACK_COLOR };

export function applySkinColors() {
  const skin = getEquippedSkin('pieces');
  if (skin && skin.colors.white !== undefined && skin.colors.black !== undefined) {
    pieceSkinOverride.white = skin.colors.white;
    pieceSkinOverride.black = skin.colors.black;
  } else {
    pieceSkinOverride.white = DEFAULT_WHITE_COLOR;
    pieceSkinOverride.black = DEFAULT_BLACK_COLOR;
  }
}

function makeMat(side: 'white' | 'black'): THREE.MeshStandardMaterial {
  if (side === 'white') {
    return new THREE.MeshStandardMaterial({
      color:     pieceSkinOverride.white,
      metalness: 0.85,
      roughness: 0.20,
      envMapIntensity: 1.4,
    });
  }
  return new THREE.MeshStandardMaterial({
    color:     pieceSkinOverride.black,
    metalness: 0.60,
    roughness: 0.35,
    envMapIntensity: 1.0,
  });
}

// Board skin overrides
const boardSkinOverride = {
  darkSquare: 0x2c1008,
  lightSquare: 0xd4a96a,
  base: 0x3d1c02,
  border: 0x8b4513,
};

export function applyBoardSkin() {
  const skin = getEquippedSkin('board');
  if (skin && skin.colors.darkSquare !== undefined) {
    boardSkinOverride.darkSquare = skin.colors.darkSquare;
    boardSkinOverride.lightSquare = skin.colors.lightSquare ?? 0xd4a96a;
    boardSkinOverride.base = skin.colors.base ?? 0x3d1c02;
    boardSkinOverride.border = skin.colors.border ?? 0x8b4513;
  } else {
    boardSkinOverride.darkSquare = 0x2c1008;
    boardSkinOverride.lightSquare = 0xd4a96a;
    boardSkinOverride.base = 0x3d1c02;
    boardSkinOverride.border = 0x8b4513;
  }
}

// ---------------------------------------------------------------------------
// Piece factory
// ---------------------------------------------------------------------------
function makePieceMesh(type: string, side: 'white' | 'black'): THREE.Group {
  const mat  = makeMat(side);
  const g    = new THREE.Group();
  const prof = PROFILES[type] ?? PROFILES.pawn;

  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), mat);
  body.geometry.computeVertexNormals();
  body.castShadow    = true;
  body.receiveShadow = true;
  g.add(body);

  // ---- per-type detail meshes ----
  if (type === 'pawn') {
    // Ball head
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.115, 20, 16), mat);
    ball.position.y = .680;
    ball.castShadow = true;
    g.add(ball);
  }

  if (type === 'rook') {
    // Four battlement teeth
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const t = new THREE.Mesh(new THREE.BoxGeometry(.075, .080, .075), mat);
      t.position.set(Math.cos(a) * .125, .950, Math.sin(a) * .125);
      t.castShadow = true;
      g.add(t);
    }
    // Top ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.155, .018, 10, 32), mat);
    ring.position.y = .865;
    ring.castShadow = true;
    g.add(ring);
  }

  if (type === 'knight') {
    // Horse head — built from overlapping boxes to suggest a horse profile
    // Neck block
    const neck = new THREE.Mesh(new THREE.BoxGeometry(.130, .260, .160), mat);
    neck.position.set(0, .800, .030);
    neck.rotation.x = -.18;
    neck.castShadow = true;
    g.add(neck);
    // Head block (slightly forward and larger)
    const head = new THREE.Mesh(new THREE.BoxGeometry(.115, .200, .220), mat);
    head.position.set(0, .890, .090);
    head.rotation.x = -.32;
    head.castShadow = true;
    g.add(head);
    // Snout
    const snout = new THREE.Mesh(new THREE.BoxGeometry(.090, .090, .160), mat);
    snout.position.set(0, .800, .195);
    snout.castShadow = true;
    g.add(snout);
    // Ear bumps
    for (const ex of [-.045, .045]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(.030, 8, 6), mat);
      ear.position.set(ex, .980, .040);
      g.add(ear);
    }
  }

  if (type === 'bishop') {
    // Finial ball
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.058, 16, 12), mat);
    ball.position.y = .990;
    ball.castShadow = true;
    g.add(ball);
    // Collar ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.068, .014, 8, 24), mat);
    ring.position.y = .920;
    g.add(ring);
  }

  if (type === 'queen') {
    // Crown points — 8 small spheres on rim
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.SphereGeometry(.030, 10, 8), mat);
      p.position.set(Math.cos(a) * .088, 1.030, Math.sin(a) * .088);
      p.castShadow = true;
      g.add(p);
    }
    // Top orb
    const orb = new THREE.Mesh(new THREE.SphereGeometry(.048, 14, 10), mat);
    orb.position.y = 1.040;
    g.add(orb);
  }

  if (type === 'king') {
    // Cross — vertical
    const cv = new THREE.Mesh(new THREE.BoxGeometry(.038, .240, .038), mat);
    cv.position.y = 1.020;
    cv.castShadow = true;
    g.add(cv);
    // Cross — horizontal
    const ch = new THREE.Mesh(new THREE.BoxGeometry(.170, .038, .038), mat);
    ch.position.y = 1.080;
    ch.castShadow = true;
    g.add(ch);
  }

  g.scale.setScalar(0.76);
  return g;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------
type PieceEntry = { group: THREE.Group; body: CANNON.Body | null; pos: Position };

interface UseChess3DTimer {
  whiteTime: number;
  blackTime: number;
  isTimerRunning: boolean;
  timerExpiredSide: 'white' | 'black' | null;
  timeControlIndex: number;
  setTimeControlIndex: (idx: number) => void;
  startTimer: (side: 'white' | 'black') => void;
  stopTimer: () => void;
  switchTurn: (side: 'white' | 'black') => void;
  resetTimer: () => void;
  formatTime: (seconds: number) => string;
  isWarning: (side: 'white' | 'black') => boolean;
  isCritical: (side: 'white' | 'black') => boolean;
}

export default function useChess3D(timerHook?: UseChess3DTimer) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Three + cannon refs (stable across renders)
  const rendererRef    = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef       = useRef<THREE.Scene | null>(null);
  const cameraRef      = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef    = useRef<OrbitControls | null>(null);
  const worldRef       = useRef<CANNON.World | null>(null);
  const rafRef         = useRef(0);

  const squaresRef     = useRef<{ mesh: THREE.Mesh; pos: Position }[]>([]);
  const piecesRef      = useRef<PieceEntry[]>([]);
  const hlRef          = useRef<THREE.Mesh[]>([]);
  const readyRef       = useRef(false);
  const loadedModelsRef = useRef<Map<string, THREE.Group>>(new Map());

  // Game state — all in refs so Three.js callbacks always see current values
  const gsRef   = useRef<GameState>(createInitialState());
  const histRef = useRef<string[]>([]);
  const selRef  = useRef<Position | null>(null);
  const vmRef   = useRef<Position[]>([]);
  const aiRef   = useRef(false);

  // Stable callback ref — avoids stale closure in the pointer listener
  const clickRef = useRef<(p: Position) => void>(() => {});

  // Audio refs
  const moveSoundPoolRef = useRef<HTMLAudioElement[]>([]);
  const audioUnlockedRef = useRef(false);

  // Reward tracking
  const [newlyUnlocked, setNewlyUnlocked] = useState<string[]>([]);

  // React UI state
  const [gameState, setGameState]   = useState<GameState>(() => createInitialState());
  const [selSq, setSelSq]           = useState<Position | null>(null);
  const [vm, setVm]                 = useState<Position[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [status, setStatus]         = useState('Your turn');
  const [winDismissed, setWinDismissed] = useState(false);
  const [history, setHistory]       = useState<string[]>([]);
  const [difficulty, setDifficultyState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('chess-difficulty');
      if (saved !== null) {
        const n = parseInt(saved, 10);
        if (n >= 0 && n < DIFFICULTY_LEVELS.length) return n;
      }
    }
    return DEFAULT_DIFFICULTY;
  });

  const syncUI = useCallback((s: GameState, h: string[], ai: boolean, st: string) => {
    setGameState({ ...s });
    setHistory([...h]);
    setIsThinking(ai);
    if (st) setStatus(st);
  }, []);

  const setDifficulty = useCallback((idx: number) => {
    setDifficultyState(idx);
    localStorage.setItem('chess-difficulty', String(idx));
  }, []);

  // ---- highlights ----
  const clearHL = useCallback(() => {
    hlRef.current.forEach(m => sceneRef.current?.remove(m));
    hlRef.current = [];
  }, []);

  const showHL = useCallback((positions: Position[]) => {
    clearHL();
    const sc = sceneRef.current; if (!sc) return;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x22cc44, transparent: true, opacity: 0.70,
      roughness: 1, metalness: 0, depthWrite: false,
    });
    for (const p of positions) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.20,.20,.03,24), mat);
      m.position.set(p.x - 3.5, .13, 3.5 - p.y);
      m.renderOrder = 1;
      sc.add(m);
      hlRef.current.push(m);
    }
  }, [clearHL]);

  // ---- square colours ----
  const refreshColors = useCallback((sel: Position | null, highs: Position[]) => {
    for (const { mesh, pos: p } of squaresRef.current) {
      const dark = (p.x + p.y) % 2 === 0;
      const isSel = sel && sel.x === p.x && sel.y === p.y;
      const isHL  = highs.some(h => h.x === p.x && h.y === p.y);
      const mat   = mesh.material as THREE.MeshStandardMaterial;
      if (isSel)      { mat.color.setHex(0xffd700); mat.emissive.setHex(0x554400); }
      else if (isHL)  { mat.color.setHex(0x22cc44); mat.emissive.setHex(0x0a2210); }
      else if (dark)  { mat.color.setHex(boardSkinOverride.darkSquare); mat.emissive.setHex(0x000000); }
      else            { mat.color.setHex(boardSkinOverride.lightSquare); mat.emissive.setHex(0x000000); }
    }
  }, []);

  // ---- piece mesh management ----
  const clearPieces = useCallback(() => {
    for (const { group, body } of piecesRef.current) {
      sceneRef.current?.remove(group);
      try {
        if (body && worldRef.current && worldRef.current.bodies) {
          worldRef.current.removeBody(body);
        }
      } catch (_) { /* body already removed or world disposed */ }
    }
    piecesRef.current = [];
  }, []);

  const spawnPieces = useCallback((gs: GameState, physics = false) => {
    if (!sceneRef.current) return;
    clearPieces();
    const w = worldRef.current;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const piece = gs.board[x][y];
        if (!piece) continue;
        const wx = x - 3.5, wz = 3.5 - y;
        const model = loadedModelsRef.current.get(`${piece.type}_${piece.side}`);
        const group = model
          ? model.clone(true)
          : makePieceMesh(piece.type, piece.side);

        group.userData.baseRotation = group.rotation.clone();

        if (model) {
          group.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = makeMat(piece.side);
            }
          });
        }

        if (physics && w && typeof w.addBody === 'function') {
          const dh = 1.8 + Math.random() * 1.4;
          const bd = new CANNON.Body({
            mass: 1,
            shape: new CANNON.Cylinder(.14,.19,.60,10),
            linearDamping: .6, angularDamping: .9,
          });
          bd.position.set(wx, dh, wz);
          w.addBody(bd);
          group.position.set(wx, dh, wz);
          group.rotation.copy(group.userData.baseRotation || new THREE.Euler());
          sceneRef.current.add(group);
          piecesRef.current.push({ group, body: bd, pos: { x, y } });
        } else {
          group.position.set(wx, 0.08, wz);
          group.rotation.copy(group.userData.baseRotation || new THREE.Euler());
          sceneRef.current.add(group);
          piecesRef.current.push({ group, body: null, pos: { x, y } });
        }
      }
    }
  }, [clearPieces]);

  // Replace procedural pieces with loaded 3D models without physics reset
  const replaceWithModels = useCallback(() => {
    if (!sceneRef.current || loadedModelsRef.current.size === 0) return;
    for (const entry of piecesRef.current) {
      const gs = gsRef.current;
      const piece = gs.board[entry.pos.x][entry.pos.y];
      if (!piece) continue;
      const model = loadedModelsRef.current.get(`${piece.type}_${piece.side}`);
      if (!model) continue;
      const newGroup = model.clone(true);
      newGroup.userData.baseRotation = entry.group.userData.baseRotation?.clone() || new THREE.Euler();
      newGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as THREE.Mesh).material = makeMat(piece.side);
        }
      });
      newGroup.position.copy(entry.group.position);
      newGroup.rotation.copy(entry.group.rotation);
      sceneRef.current.remove(entry.group);
      sceneRef.current.add(newGroup);
      entry.group = newGroup;
    }
  }, []);

  // ---- move a single piece on the board ----
  const moveMesh = useCallback((from: Position, to: Position, castling?: 'kingside' | 'queenside', promotion?: string, enPassant?: boolean) => {
    // remove captured piece if any
    // For en passant, the captured pawn is at {to.x, from.y}, not at {to.x, to.y}
    const capPos = enPassant ? { x: to.x, y: from.y } : to;
    const cap = piecesRef.current.find(p => p.pos.x === capPos.x && p.pos.y === capPos.y);
    if (cap) {
      sceneRef.current?.remove(cap.group);
      try { if (cap.body && worldRef.current) worldRef.current.removeBody(cap.body); } catch (_) {}
      piecesRef.current = piecesRef.current.filter(p => p !== cap);
    }
    // move source piece
    const src = piecesRef.current.find(p => p.pos.x === from.x && p.pos.y === from.y);
    if (src) {
      try { if (src.body && worldRef.current) { worldRef.current.removeBody(src.body); src.body = null; } } catch (_) {}
      src.pos = { x: to.x, y: to.y };
      src.group.position.set(to.x - 3.5, 0.08, 3.5 - to.y);
      src.group.rotation.copy(src.group.userData.baseRotation || new THREE.Euler());
      // Handle promotion: replace pawn mesh with promoted piece mesh
      if (promotion) {
        const gs = gsRef.current;
        const side = gs.board[from.x][from.y]?.side || 'white';
        const model = loadedModelsRef.current.get(`${promotion}_${side}`);
        const newGroup = model
          ? model.clone(true)
          : makePieceMesh(promotion, side);
        newGroup.userData.baseRotation = new THREE.Euler();
        if (model) {
          newGroup.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = makeMat(side);
            }
          });
        }
        newGroup.position.set(to.x - 3.5, 0.08, 3.5 - to.y);
        sceneRef.current?.remove(src.group);
        sceneRef.current?.add(newGroup);
        src.group = newGroup;
      }
    }
    // move rook for castling
    if (castling) {
      const baseRow = from.y;
      const rookFromX = castling === 'kingside' ? 7 : 0;
      const rookToX   = castling === 'kingside' ? 5 : 3;
      const rook = piecesRef.current.find(p => p.pos.x === rookFromX && p.pos.y === baseRow);
      if (rook) {
        try { if (rook.body && worldRef.current) { worldRef.current.removeBody(rook.body); rook.body = null; } } catch (_) {}
        rook.pos = { x: rookToX, y: baseRow };
        rook.group.position.set(rookToX - 3.5, 0.08, 3.5 - baseRow);
        rook.group.rotation.copy(rook.group.userData.baseRotation || new THREE.Euler());
      }
    }
  }, []);

  // ---- safety net: resync 3D meshes with the logical board state ----
  const syncPiecesWithBoard = useCallback(() => {
    const scene = sceneRef.current;
    const gs = gsRef.current;
    if (!scene) return;

    const boardPieces: { pos: Position; type: string; side: 'white' | 'black' }[] = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const p = gs.board[x][y];
        if (p) boardPieces.push({ pos: { x, y }, type: p.type, side: p.side });
      }
    }

    // Build a map of what piecesRef thinks is on the board
    const refMap = new Map<string, PieceEntry>();
    for (const e of piecesRef.current) {
      refMap.set(`${e.pos.x},${e.pos.y}`, e);
    }

    // Check: every piece on the board must exist in piecesRef at the right position
    for (const bp of boardPieces) {
      const key = `${bp.pos.x},${bp.pos.y}`;
      const entry = refMap.get(key);
      if (!entry) {
        // Piece is on the board but missing from 3D — re-add it
        const model = loadedModelsRef.current.get(`${bp.type}_${bp.side}`);
        const group = model ? model.clone(true) : makePieceMesh(bp.type, bp.side);
        group.userData.baseRotation = group.rotation.clone();
        if (model) {
          group.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              (child as THREE.Mesh).material = makeMat(bp.side);
            }
          });
        }
        const wx = bp.pos.x - 3.5, wz = 3.5 - bp.pos.y;
        group.position.set(wx, 0.08, wz);
        group.rotation.copy(group.userData.baseRotation || new THREE.Euler());
        scene.add(group);
        piecesRef.current.push({ group, body: null, pos: bp.pos });
      } else if (entry.pos.x !== bp.pos.x || entry.pos.y !== bp.pos.y) {
        // Piece exists but at wrong position — snap it
        entry.pos = bp.pos;
        entry.group.position.set(bp.pos.x - 3.5, 0.08, 3.5 - bp.pos.y);
        entry.group.rotation.copy(entry.group.userData.baseRotation || new THREE.Euler());
      }
    }

    // Check: every entry in piecesRef must correspond to a board piece
    const staleEntries: PieceEntry[] = [];
    for (const e of piecesRef.current) {
      const boardPiece = gs.board[e.pos.x][e.pos.y];
      if (!boardPiece || boardPiece.type !== (e.group.userData.type) ) {
        // Extra piece in 3D that's not on the board — remove it
        // (but be careful: userData.type may not be set, so check differently)
      }
      const key = `${e.pos.x},${e.pos.y}`;
      const bp = boardPieces.find(b => `${b.pos.x},${b.pos.y}` === key);
      if (!bp) {
        staleEntries.push(e);
      }
    }
    for (const e of staleEntries) {
      scene.remove(e.group);
      try { if (e.body && worldRef.current) worldRef.current.removeBody(e.body); } catch (_) {}
      piecesRef.current = piecesRef.current.filter(p => p !== e);
    }
  }, []);

  // ---- AI ----
  const doAiMove = useCallback(async (gs: GameState, hist: string[]) => {
    aiRef.current = true;
    syncUI(gs, hist, true, 'AI thinking...');
    try {
      const aiMove = await getBestMoveAsync(gs, 'black', DIFFICULTY_LEVELS[difficulty].depth, DIFFICULTY_LEVELS[difficulty].timeLimit, getAISkillMultiplier());
      if (aiMove) {
        // Stockfish only returns from/to — detect castling and en passant
        const movingPiece = gs.board[aiMove.from.x][aiMove.from.y];
        const targetPiece = gs.board[aiMove.to.x][aiMove.to.y];
        if (movingPiece?.type === 'king' && Math.abs(aiMove.to.x - aiMove.from.x) === 2) {
          aiMove.castling = aiMove.to.x > aiMove.from.x ? 'kingside' : 'queenside';
        }
        if (movingPiece?.type === 'pawn' && aiMove.from.x !== aiMove.to.x && !targetPiece) {
          aiMove.enPassant = true;
        }

        const next = applyMoveToState(gs, aiMove);
        const str  = `${toAlgebraic(aiMove.from)}${toAlgebraic(aiMove.to)}`;
        const nh   = [...hist, str];
        moveMesh(aiMove.from, aiMove.to, aiMove.castling, aiMove.promotion, aiMove.enPassant);
        syncPiecesWithBoard();
        if (audioUnlockedRef.current) (window as any).__playChessSound?.();
        gsRef.current   = next;
        histRef.current = nh;
        aiRef.current   = false;
        selRef.current  = null;
        vmRef.current   = [];
        setSelSq(null);
        setVm([]);
        clearHL();
        let st = 'Your turn';
        if (isCheckmate(next, 'white')) {
          st = 'Checkmate — AI wins!';
          // Learning: record loss and auto-adjust difficulty
          const newDiff = recordGameResult('loss', difficulty);
          if (newDiff !== difficulty) setDifficulty(newDiff);
        } else if (isStalemate(next, 'white')) {
          st = 'Draw by stalemate';
          // Learning: record draw
          const newDiff = recordGameResult('draw', difficulty);
          if (newDiff !== difficulty) setDifficulty(newDiff);
        } else if (isInCheck(next, 'white')) {
          st = 'Check! Your turn';
        }
        syncUI(next, nh, false, st);
        if (timerHook && !st.includes('mate') && !st.includes('Draw')) {
          timerHook.switchTurn('white');
        } else if (timerHook && (st.includes('mate') || st.includes('Draw'))) {
          timerHook.stopTimer();
        }
      } else {
        aiRef.current = false;
        const newDiff = recordGameResult('draw', difficulty);
        if (newDiff !== difficulty) setDifficulty(newDiff);
        syncUI(gs, hist, false, 'Draw by stalemate');
        if (timerHook) timerHook.stopTimer();
      }
    } catch (err) {
      console.error('AI move failed:', err);
      aiRef.current = false;
      syncUI(gs, hist, false, 'Error — AI failed. Try again.');
      if (timerHook) timerHook.stopTimer();
    }
  }, [syncUI, moveMesh, syncPiecesWithBoard, difficulty, timerHook]);

  // ---- execute player move ----
  const executeMove = useCallback((move: Move) => {
    const gs      = gsRef.current;
    const next    = applyMoveToState(gs, move);
    const str     = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
    const nh      = [...histRef.current, str];
    moveMesh(move.from, move.to, move.castling, move.promotion, move.enPassant);
    syncPiecesWithBoard();
    if (audioUnlockedRef.current) (window as any).__playChessSound?.();
    gsRef.current      = next;
    selRef.current     = null;
    vmRef.current      = [];
    histRef.current    = nh;
    clearHL();
    refreshColors(null, []);
    setSelSq(null); setVm([]);
    if (isCheckmate(next, 'black')) {
      // Record win for rewards
      const unlocked = recordWin(difficulty);
      if (unlocked.length > 0) setNewlyUnlocked(unlocked);
      // Learning: record win and auto-adjust difficulty
      const newDiff = recordGameResult('win', difficulty);
      if (newDiff !== difficulty) setDifficulty(newDiff);
      syncUI(next, nh, false, 'Congratulations! You win by checkmate!');
      if (timerHook) timerHook.stopTimer();
      return;
    }
    if (isStalemate(next, 'black')) {
      // Learning: record draw
      const newDiff = recordGameResult('draw', difficulty);
      if (newDiff !== difficulty) setDifficulty(newDiff);
      syncUI(next, nh, false, 'Draw by stalemate');
      if (timerHook) timerHook.stopTimer();
      return;
    }
    const st = isInCheck(next, 'black') ? 'Check! AI thinking...' : 'AI thinking...';
    syncUI(next, nh, false, st);
    // Switch timer to black's turn after player moves
    if (timerHook) timerHook.switchTurn('black');
    doAiMove(next, nh);
  }, [syncUI, doAiMove, moveMesh, syncPiecesWithBoard, clearHL, refreshColors, difficulty, timerHook]);

  // ---- click handler (always latest via ref) ----
  const handleSquareClick = useCallback((pos: Position) => {
    if (aiRef.current) return;
    if (gsRef.current.turn !== 'white') return;
    // Block clicks if timer expired for white
    if (timerHook && timerHook.timerExpiredSide === 'white') return;
    // Block clicks after game-ending conditions (check both React state and engine directly)
    if (status.includes('mate') || status.includes('Draw')) return;
    if (isCheckmate(gsRef.current, 'white') || isCheckmate(gsRef.current, 'black') ||
        isStalemate(gsRef.current, 'white') || isStalemate(gsRef.current, 'black')) return;
    const gs    = gsRef.current;
    const piece = getPiece(gs.board, pos);

    if (selRef.current) {
      if (vmRef.current.some(m => m.x === pos.x && m.y === pos.y)) {
        const move = getValidMoves(gs, selRef.current)
          .find(m => m.to.x === pos.x && m.to.y === pos.y);
        if (move) { executeMove(move); return; }
      }
    }

    if (piece && piece.side === 'white') {
      const moves = getValidMoves(gs, pos);
      selRef.current = pos;
      vmRef.current  = moves.map(m => m.to);
      setSelSq(pos); setVm(moves.map(m => m.to));
      refreshColors(pos, moves.map(m => m.to));
      showHL(moves.map(m => m.to));
    } else {
      selRef.current = null; vmRef.current = [];
      setSelSq(null); setVm([]);
      refreshColors(null, []);
      clearHL();
    }
  }, [executeMove, refreshColors, showHL, clearHL, timerHook, status]);

  // Keep clickRef always pointing at the latest handleSquareClick
  useEffect(() => { clickRef.current = handleSquareClick; });

  // ---- scene setup — once ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let rafInit  = 0;
    let cleanup  = () => {};

    const boot = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) { rafInit = requestAnimationFrame(boot); return; }
      if (disposed) return;

      // renderer
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled   = true;
      renderer.shadowMap.type      = THREE.PCFSoftShadowMap;
      renderer.toneMapping         = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.4;
      renderer.outputColorSpace    = THREE.SRGBColorSpace;
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a0907);
      scene.fog = new THREE.Fog(0x0a0907, 18, 32);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(42, w / h, .1, 60);
      camera.position.set(0, 9, 9);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0, 0); controls.minDistance = 5; controls.maxDistance = 18;
      controls.minPolarAngle = .2; controls.maxPolarAngle = Math.PI / 2.1;
      controls.enableDamping = true; controls.dampingFactor = .08; controls.enablePan = false;
      controlsRef.current = controls;

      // lighting
      const key = new THREE.DirectionalLight(0xfff3e0, 2.2);
      key.position.set(5, 10, 6); key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = .5; key.shadow.camera.far = 30;
      key.shadow.camera.left = -8; key.shadow.camera.right = 8;
      key.shadow.camera.top = 8; key.shadow.camera.bottom = -8;
      key.shadow.bias = -.001;
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xd0e8ff, .5);
      fill.position.set(-4, 6, -3); scene.add(fill);
      scene.add(new THREE.AmbientLight(0x403020, .8));
      const rim = new THREE.PointLight(0xc9a84c, .6, 20);
      rim.position.set(-3, 1, -5); scene.add(rim);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
      pmrem.dispose();

      // physics
      const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
      world.broadphase = new CANNON.NaiveBroadphase();
      (world.solver as any).iterations = 10;
      worldRef.current = world;
      const gnd = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
      gnd.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      gnd.position.set(0, .05, 0);
      world.addBody(gnd);

      // board geometry — apply skin colors
      applyBoardSkin();
      applySkinColors();

      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, .35, 9.2),
        new THREE.MeshStandardMaterial({ color: boardSkinOverride.base, roughness: .5, metalness: .05 }),
      );
      baseMesh.position.y = -.225; baseMesh.receiveShadow = true; scene.add(baseMesh);

      const borderMesh = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, .06, 9.6),
        new THREE.MeshStandardMaterial({ color: boardSkinOverride.border, roughness: .35, metalness: .1 }),
      );
      borderMesh.position.y = -.02; scene.add(borderMesh);

      squaresRef.current = [];
      for (let sy = 0; sy < 8; sy++) {
        for (let sx = 0; sx < 8; sx++) {
          const dark = (sx + sy) % 2 === 0;
          const sq = new THREE.Mesh(
            new THREE.BoxGeometry(1.0, .08, 1.0),
            new THREE.MeshStandardMaterial({
              color:     dark ? boardSkinOverride.darkSquare : boardSkinOverride.lightSquare,
              roughness: dark ? .30      : .35,
              metalness: dark ? .10      : .05,
            }),
          );
          sq.position.set(sx - 3.5, .04, 3.5 - sy);
          sq.receiveShadow = true;
          scene.add(sq);
          squaresRef.current.push({ mesh: sq, pos: { x: sx, y: sy } });
        }
      }

      readyRef.current = true;
      spawnPieces(gsRef.current, true);

      preloadPieceModels(['pawn', 'rook', 'knight', 'bishop', 'queen', 'king']).then((models) => {
        loadedModelsRef.current = models;
        if (readyRef.current) replaceWithModels();
      });

      // ---- pointer handling ----
      // Use a board-level plane so piece meshes never block clicks
      const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.08);
      const hitPt      = new THREE.Vector3();
      const raycaster  = new THREE.Raycaster();
      let dragDist = 0, pdx = 0, pdy = 0, pdTime = 0;

      const onPD = (e: PointerEvent) => { pdx = e.clientX; pdy = e.clientY; dragDist = 0; pdTime = Date.now(); };
      const onPM = (e: PointerEvent) => {
        dragDist = Math.hypot(e.clientX - pdx, e.clientY - pdy);
      };
      const onPU = (e: PointerEvent) => {
        const elapsed = Date.now() - pdTime;
        // On mobile, even a tap causes slight movement (~10-30px).
        // Use time + distance: short taps with small movement are clicks.
        if (dragDist > 20 && elapsed > 100) return; // was a drag, not a click
        const rect = canvas.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width)  *  2 - 1;
        const ny = ((e.clientY - rect.top)  / rect.height) * -2 + 1;
        raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);

        // Try to hit a square mesh directly first
        const hits = raycaster.intersectObjects(squaresRef.current.map(s => s.mesh), false);
        if (hits.length > 0) {
          const sq = squaresRef.current.find(s => s.mesh === hits[0].object);
          if (sq) { clickRef.current(sq.pos); return; }
        }

        // Fallback: intersect the board plane (works when pieces occlude squares)
        if (raycaster.ray.intersectPlane(boardPlane, hitPt)) {
          const sx = Math.round(hitPt.x + 3.5);
          const sy = Math.round(hitPt.z + 3.5);
          if (sx >= 0 && sx < 8 && sy >= 0 && sy < 8) {
            clickRef.current({ x: sx, y: sy });
          }
        }
      };

      canvas.style.touchAction = 'none';
      canvas.addEventListener('pointerdown', onPD);
      canvas.addEventListener('pointermove', onPM);
      canvas.addEventListener('pointerup',   onPU);

      // resize
      const ro = new ResizeObserver(() => {
        const rw = canvas.clientWidth, rh = canvas.clientHeight;
        if (!rw || !rh) return;
        camera.aspect = rw / rh; camera.updateProjectionMatrix();
        renderer.setSize(rw, rh, false);
      });
      ro.observe(canvas);

      // render loop
      const clock = new THREE.Clock();
      let acc = 0;
      const STEP = 1 / 60;

      const loop = () => {
        if (disposed) return;
        rafRef.current = requestAnimationFrame(loop);
        controls.update();
        acc += clock.getDelta();
        while (acc >= STEP) { world.step(STEP); acc -= STEP; }

        for (const e of piecesRef.current) {
          if (!e.body) continue;
          if (e.body.position.y <= .50 && Math.abs(e.body.velocity.y) < 1.5) {
            e.group.position.set(e.pos.x - 3.5, 0.08, 3.5 - e.pos.y);
            e.group.rotation.copy(e.group.userData.baseRotation || new THREE.Euler());
            world.removeBody(e.body);
            e.body = null;
          } else {
            const p = e.body.position, q = e.body.quaternion;
            e.group.position.set(p.x, p.y, p.z);
            e.group.quaternion.set(q.x, q.y, q.z, q.w);
          }
        }

        renderer.render(scene, camera);
      };
      loop();

      cleanup = () => {
        disposed = true; readyRef.current = false;
        cancelAnimationFrame(rafRef.current);
        canvas.removeEventListener('pointerdown', onPD);
        canvas.removeEventListener('pointermove', onPM);
        canvas.removeEventListener('pointerup',   onPU);
        ro.disconnect();
        controls.dispose(); renderer.dispose();
        rendererRef.current = null; sceneRef.current = null; worldRef.current = null;
      };
    };

    rafInit = requestAnimationFrame(boot);
    return () => { disposed = true; cancelAnimationFrame(rafInit); cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (readyRef.current) refreshColors(selSq, vm);
  }, [selSq, vm, refreshColors]);

  // ---- audio ----
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const POOL_SIZE = 8;
    const pool: HTMLAudioElement[] = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const a = new Audio('/ficha.mp3');
      a.preload = 'auto';
      pool.push(a);
    }
    moveSoundPoolRef.current = pool;
    let idx = 0;
    let cascadeQueue: number[] = [];
    let cascadeTimer: ReturnType<typeof setTimeout> | null = null;

    const processCascade = () => {
      if (cascadeQueue.length === 0) { cascadeTimer = null; return; }
      const delay = cascadeQueue.shift()!;
      cascadeTimer = setTimeout(() => {
        const a = pool[idx % POOL_SIZE];
        a.currentTime = 0;
        a.play().catch(() => {});
        idx++;
        processCascade();
      }, delay);
    };

    (window as any).__playChessSound = (delayMs = 0) => {
      cascadeQueue.push(delayMs);
      if (!cascadeTimer) processCascade();
    };

    const unlock = () => {
      if (audioUnlockedRef.current) return;
      audioUnlockedRef.current = true;
      const a = pool[0];
      a.currentTime = 0;
      a.play().catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      if (cascadeTimer) clearTimeout(cascadeTimer);
      moveSoundPoolRef.current = [];
      delete (window as any).__playChessSound;
    };
  }, []);

  // ---- public API ----
  const handleNewGame = useCallback(() => {
    const fresh = createInitialState();
    gsRef.current = fresh; selRef.current = null; vmRef.current = [];
    aiRef.current = false; histRef.current = [];
    clearHL(); refreshColors(null, []);
    setNewlyUnlocked([]);
    setWinDismissed(false);
    syncUI(fresh, [], false, 'Your turn');
    spawnPieces(fresh, true);
    if (audioUnlockedRef.current) (window as any).__playChessSound?.();
    applyBoardSkin();
    applySkinColors();
    if (timerHook) {
      timerHook.resetTimer();
      timerHook.startTimer('white');
    }
  }, [syncUI, clearHL, refreshColors, spawnPieces, timerHook]);

  const handleUndo = useCallback(() => {
    if (gsRef.current.moveHistory.length < 2 || aiRef.current) return;
    const prev = gsRef.current.moveHistory.slice(0, -2);
    let state = createInitialState();
    for (const m of prev) state = applyMoveToState(state, m);
    const hs = prev.map(m => `${toAlgebraic(m.from)}${toAlgebraic(m.to)}`);
    gsRef.current = state; selRef.current = null; vmRef.current = [];
    histRef.current = hs;
    clearHL(); refreshColors(null, []);
    syncUI(state, hs, false, 'Your turn');
    spawnPieces(state, false);
    // Clear win/reward state when undoing
    setNewlyUnlocked([]);
    setWinDismissed(false);
  }, [syncUI, clearHL, refreshColors, spawnPieces]);

  return {
    canvasRef, gameStatus: status, isThinking, moveHistory: history,
    gameState, handleNewGame, handleUndo, difficulty, setDifficulty,
    newlyUnlocked, clearNewlyUnlocked: () => setNewlyUnlocked([]),
    winDismissed, dismissWin: () => setWinDismissed(true),
  };
}
