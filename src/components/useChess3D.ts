'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as CANNON from 'cannon-es';
import { GameState, Position, Move } from '@/lib/chess';
import {
  createInitialState,
  getPiece,
  getValidMoves,
  applyMoveToState,
  isInCheck,
  isCheckmate,
  isStalemate,
  toAlgebraic,
} from '@/lib/engine';
import { getBestMoveAsync } from '@/lib/aiWorkerClient';

// ---------------------------------------------------------------------------
// Lathe profile helpers — each returns [x, y] points for LatheGeometry
// The profile is the right-hand silhouette of a turned piece; Three.js
// revolves it 360° around the Y axis.
// ---------------------------------------------------------------------------

function pawnProfile(): THREE.Vector2[] {
  return [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.18, 0.00),
    new THREE.Vector2(0.20, 0.04),
    new THREE.Vector2(0.16, 0.06),
    new THREE.Vector2(0.10, 0.10),
    new THREE.Vector2(0.08, 0.22),
    new THREE.Vector2(0.10, 0.26),
    new THREE.Vector2(0.08, 0.30),
    new THREE.Vector2(0.06, 0.34),
    new THREE.Vector2(0.09, 0.50),
    new THREE.Vector2(0.09, 0.52),
    new THREE.Vector2(0.10, 0.58),
    new THREE.Vector2(0.10, 0.65),
    new THREE.Vector2(0.00, 0.65),
  ];
}

function rookProfile(): THREE.Vector2[] {
  return [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.20, 0.00),
    new THREE.Vector2(0.22, 0.04),
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.13, 0.12),
    new THREE.Vector2(0.11, 0.22),
    new THREE.Vector2(0.13, 0.26),
    new THREE.Vector2(0.14, 0.55),
    new THREE.Vector2(0.18, 0.58),
    new THREE.Vector2(0.18, 0.75),
    new THREE.Vector2(0.16, 0.77),
    new THREE.Vector2(0.16, 0.80),
    new THREE.Vector2(0.00, 0.80),
  ];
}

function knightProfile(): THREE.Vector2[] {
  // Knight uses lathe for the base/neck; head detail added separately
  return [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.21, 0.00),
    new THREE.Vector2(0.23, 0.04),
    new THREE.Vector2(0.19, 0.07),
    new THREE.Vector2(0.13, 0.14),
    new THREE.Vector2(0.10, 0.26),
    new THREE.Vector2(0.11, 0.32),
    new THREE.Vector2(0.10, 0.50),
    new THREE.Vector2(0.08, 0.54),
    new THREE.Vector2(0.08, 0.70),
    new THREE.Vector2(0.00, 0.70),
  ];
}

function bishopProfile(): THREE.Vector2[] {
  return [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.20, 0.00),
    new THREE.Vector2(0.22, 0.04),
    new THREE.Vector2(0.18, 0.06),
    new THREE.Vector2(0.12, 0.13),
    new THREE.Vector2(0.09, 0.24),
    new THREE.Vector2(0.11, 0.28),
    new THREE.Vector2(0.09, 0.32),
    new THREE.Vector2(0.06, 0.50),
    new THREE.Vector2(0.05, 0.70),
    new THREE.Vector2(0.04, 0.80),
    new THREE.Vector2(0.05, 0.86),
    new THREE.Vector2(0.04, 0.90),
    new THREE.Vector2(0.00, 0.90),
  ];
}

function queenProfile(): THREE.Vector2[] {
  return [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.22, 0.00),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.20, 0.07),
    new THREE.Vector2(0.13, 0.14),
    new THREE.Vector2(0.10, 0.26),
    new THREE.Vector2(0.12, 0.30),
    new THREE.Vector2(0.10, 0.34),
    new THREE.Vector2(0.07, 0.56),
    new THREE.Vector2(0.08, 0.72),
    new THREE.Vector2(0.12, 0.78),
    new THREE.Vector2(0.13, 0.84),
    new THREE.Vector2(0.10, 0.90),
    new THREE.Vector2(0.07, 0.96),
    new THREE.Vector2(0.05, 1.00),
    new THREE.Vector2(0.00, 1.00),
  ];
}

function kingProfile(): THREE.Vector2[] {
  return [
    new THREE.Vector2(0.00, 0.00),
    new THREE.Vector2(0.23, 0.00),
    new THREE.Vector2(0.25, 0.04),
    new THREE.Vector2(0.21, 0.07),
    new THREE.Vector2(0.14, 0.15),
    new THREE.Vector2(0.11, 0.28),
    new THREE.Vector2(0.13, 0.32),
    new THREE.Vector2(0.11, 0.36),
    new THREE.Vector2(0.08, 0.58),
    new THREE.Vector2(0.09, 0.74),
    new THREE.Vector2(0.13, 0.80),
    new THREE.Vector2(0.13, 0.88),
    new THREE.Vector2(0.09, 0.92),
    new THREE.Vector2(0.00, 0.92),
  ];
}

// ---------------------------------------------------------------------------
// Piece factory
// Returns a THREE.Group containing the lathe body + any detail meshes.
// All pieces are scaled to fit in a 1-unit tall bounding box and then
// uniformly scaled by `scale` to fit the board square size.
// ---------------------------------------------------------------------------

const PIECE_SCALE = 0.72; // world units per piece height

function makeMaterial(side: 'white' | 'black'): THREE.MeshStandardMaterial {
  if (side === 'white') {
    return new THREE.MeshStandardMaterial({
      color: 0xc8a46e,       // warm maple
      roughness: 0.35,
      metalness: 0.0,
      envMapIntensity: 0.6,
    });
  } else {
    return new THREE.MeshStandardMaterial({
      color: 0x2c1a0e,       // dark walnut
      roughness: 0.40,
      metalness: 0.0,
      envMapIntensity: 0.5,
    });
  }
}

function buildLathe(
  profile: THREE.Vector2[],
  mat: THREE.MeshStandardMaterial,
  segments = 48,
): THREE.Mesh {
  const geo = new THREE.LatheGeometry(profile, segments);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function makePieceMesh(type: string, side: 'white' | 'black'): THREE.Group {
  const mat = makeMaterial(side);
  const group = new THREE.Group();

  switch (type) {
    case 'pawn': {
      const body = buildLathe(pawnProfile(), mat);
      group.add(body);
      break;
    }
    case 'rook': {
      const body = buildLathe(rookProfile(), mat);
      group.add(body);
      // Battlements — 4 small boxes on top
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.08, 0.06),
          mat,
        );
        tooth.position.set(
          Math.cos(angle) * 0.12,
          0.84,
          Math.sin(angle) * 0.12,
        );
        group.add(tooth);
      }
      break;
    }
    case 'knight': {
      const base = buildLathe(knightProfile(), mat);
      group.add(base);
      // Horse head: elongated box tilted forward
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.26, 0.20),
        mat,
      );
      head.position.set(0, 0.82, 0.06);
      head.rotation.x = -0.35;
      group.add(head);
      // Snout
      const snout = new THREE.Mesh(
        new THREE.BoxGeometry(0.10, 0.10, 0.14),
        mat,
      );
      snout.position.set(0, 0.76, 0.18);
      group.add(snout);
      break;
    }
    case 'bishop': {
      const body = buildLathe(bishopProfile(), mat);
      group.add(body);
      // Small sphere finial
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 16, 12),
        mat,
      );
      ball.position.y = 0.94;
      group.add(ball);
      break;
    }
    case 'queen': {
      const body = buildLathe(queenProfile(), mat);
      group.add(body);
      // Crown points — 8 small spheres around the rim
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const point = new THREE.Mesh(
          new THREE.SphereGeometry(0.03, 10, 8),
          mat,
        );
        point.position.set(
          Math.cos(angle) * 0.10,
          1.04,
          Math.sin(angle) * 0.10,
        );
        group.add(point);
      }
      break;
    }
    case 'king': {
      const body = buildLathe(kingProfile(), mat);
      group.add(body);
      // Cross: vertical bar
      const crossV = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.22, 0.04),
        mat,
      );
      crossV.position.y = 1.02;
      group.add(crossV);
      // Cross: horizontal bar
      const crossH = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.04, 0.04),
        mat,
      );
      crossH.position.y = 1.06;
      group.add(crossH);
      break;
    }
    default: {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat));
    }
  }

  group.scale.setScalar(PIECE_SCALE);
  return group;
}

// ---------------------------------------------------------------------------
// Physics helpers
// ---------------------------------------------------------------------------

function makePieceBody(x: number, y: number, dropHeight: number): CANNON.Body {
  const shape = new CANNON.Cylinder(0.15, 0.20, 0.70, 12);
  const body = new CANNON.Body({ mass: 1, shape });
  body.position.set(x - 3.5, dropHeight, y - 3.5);
  body.linearDamping = 0.6;
  body.angularDamping = 0.9;
  return body;
}

// ---------------------------------------------------------------------------
// Main hook
// ---------------------------------------------------------------------------

export default function useChess3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Three.js
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef    = useRef<THREE.Scene | null>(null);
  const cameraRef   = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rafRef      = useRef<number>(0);
  const shadowLightRef = useRef<THREE.DirectionalLight | null>(null);

  // cannon-es
  const physicsWorldRef = useRef<CANNON.World | null>(null);

  // Board & piece objects
  const boardSquaresRef = useRef<{ mesh: THREE.Mesh; position: Position }[]>([]);
  const pieceMeshesRef  = useRef<{ group: THREE.Group; body: CANNON.Body | null; position: Position }[]>([]);
  const highlightMeshesRef = useRef<THREE.Mesh[]>([]);
  const boardReadyRef   = useRef(false);

  // Game state (refs for BabylonJS-free callbacks)
  const gameStateRef    = useRef<GameState>(createInitialState());
  const moveHistoryRef  = useRef<string[]>([]);
  const selectedSquareRef = useRef<Position | null>(null);
  const validMovesRef   = useRef<Position[]>([]);
  const isThinkingRef   = useRef(false);

  // React state for UI
  const [gameState, setGameState]     = useState<GameState>(createInitialState());
  const [selectedSquare, setSelectedSquare] = useState<Position | null>(null);
  const [validMoves, setValidMoves]   = useState<Position[]>([]);
  const [isThinking, setIsThinking]   = useState(false);
  const [gameStatus, setGameStatus]   = useState('Your turn');
  const [moveHistory, setMoveHistory] = useState<string[]>([]);

  // -------------------------------------------------------------------------
  // UI sync
  // -------------------------------------------------------------------------
  const syncUI = useCallback((
    state: GameState,
    history: string[],
    thinking: boolean,
    status: string,
  ) => {
    setGameState({ ...state });
    setMoveHistory([...history]);
    setIsThinking(thinking);
    if (status) setGameStatus(status);
  }, []);

  // -------------------------------------------------------------------------
  // Highlights
  // -------------------------------------------------------------------------
  const clearHighlights = useCallback(() => {
    if (!sceneRef.current) return;
    highlightMeshesRef.current.forEach(m => sceneRef.current!.remove(m));
    highlightMeshesRef.current = [];
  }, []);

  const showHighlights = useCallback((positions: Position[]) => {
    if (!sceneRef.current) return;
    clearHighlights();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x22cc44,
      transparent: true,
      opacity: 0.65,
      roughness: 1,
      metalness: 0,
    });
    positions.forEach(pos => {
      const geo = new THREE.CylinderGeometry(0.22, 0.22, 0.04, 24);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x - 3.5, 0.12, pos.y - 3.5);
      m.receiveShadow = false;
      sceneRef.current!.add(m);
      highlightMeshesRef.current.push(m);
    });
  }, [clearHighlights]);

  // -------------------------------------------------------------------------
  // Pieces
  // -------------------------------------------------------------------------
  const clearPieces = useCallback(() => {
    const world = physicsWorldRef.current;
    pieceMeshesRef.current.forEach(({ group, body }) => {
      sceneRef.current?.remove(group);
      if (body && world) world.removeBody(body);
    });
    pieceMeshesRef.current = [];
  }, []);

  const spawnPieces = useCallback((state: GameState, animate = false) => {
    if (!sceneRef.current) return;
    clearPieces();
    const world = physicsWorldRef.current;

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const piece = state.board[x][y];
        if (!piece) continue;

        const group = makePieceMesh(piece.type, piece.side);
        const wx = x - 3.5;
        const wz = y - 3.5;

        if (animate && world) {
          // drop from above with physics
          const dropH = 1.5 + Math.random() * 1.2;
          const body = makePieceBody(x, y, dropH);
          world.addBody(body);
          group.position.set(wx, dropH, wz);
          sceneRef.current.add(group);
          pieceMeshesRef.current.push({ group, body, position: { x, y } });
        } else {
          group.position.set(wx, 0.10, wz);
          sceneRef.current.add(group);
          pieceMeshesRef.current.push({ group, body: null, position: { x, y } });
        }
      }
    }
  }, [clearPieces]);

  // -------------------------------------------------------------------------
  // Square-colour update (selection)
  // -------------------------------------------------------------------------
  const refreshSquareColors = useCallback((
    selected: Position | null,
    highlights: Position[],
  ) => {
    boardSquaresRef.current.forEach(({ mesh, position: p }) => {
      const isDark = (p.x + p.y) % 2 === 1;
      const isSelected = selected && selected.x === p.x && selected.y === p.y;
      const isHighlight = highlights.some(h => h.x === p.x && h.y === p.y);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (isSelected) {
        mat.color.setHex(0xc9a84c);
        mat.emissive.setHex(0x443010);
      } else if (isHighlight) {
        mat.color.setHex(0x336622);
        mat.emissive.setHex(0x112208);
      } else if (isDark) {
        mat.color.setHex(0x3b2a1a);
        mat.emissive.setHex(0x000000);
      } else {
        mat.color.setHex(0xe8d5b0);
        mat.emissive.setHex(0x000000);
      }
    });
  }, []);

  // -------------------------------------------------------------------------
  // AI move
  // -------------------------------------------------------------------------
  const doAiMove = useCallback(async (
    currentState: GameState,
    currentHistory: string[],
  ) => {
    isThinkingRef.current = true;
    syncUI(currentState, currentHistory, true, 'AI thinking...');

    const aiMove = await getBestMoveAsync(currentState, 'black', 3);
    if (aiMove) {
      const aiState = applyMoveToState(currentState, aiMove);
      const aiMoveStr = `${toAlgebraic(aiMove.from)}${toAlgebraic(aiMove.to)}`;
      const aiHistory = [...currentHistory, aiMoveStr];

      gameStateRef.current = aiState;
      moveHistoryRef.current = aiHistory;
      isThinkingRef.current = false;

      // Move the piece mesh
      const src = pieceMeshesRef.current.find(
        p => p.position.x === aiMove.from.x && p.position.y === aiMove.from.y,
      );
      const dst = pieceMeshesRef.current.find(
        p => p.position.x === aiMove.to.x && p.position.y === aiMove.to.y,
      );
      if (dst) {
        sceneRef.current?.remove(dst.group);
        if (dst.body && physicsWorldRef.current) physicsWorldRef.current.removeBody(dst.body);
        pieceMeshesRef.current = pieceMeshesRef.current.filter(p => p !== dst);
      }
      if (src) {
        src.position = { x: aiMove.to.x, y: aiMove.to.y };
        src.group.position.set(aiMove.to.x - 3.5, 0.10, aiMove.to.y - 3.5);
      }

      let status = 'Your turn';
      if (isCheckmate(aiState, 'white')) status = 'Checkmate — AI wins!';
      else if (isStalemate(aiState, 'white')) status = 'Draw by stalemate';
      else if (isInCheck(aiState.board, 'white')) status = 'Check! Your turn';

      syncUI(aiState, aiHistory, false, status);
    } else {
      isThinkingRef.current = false;
      syncUI(currentState, currentHistory, false, 'Draw — no moves');
    }
  }, [syncUI]);

  // -------------------------------------------------------------------------
  // Execute player move
  // -------------------------------------------------------------------------
  const executeMove = useCallback((move: Move) => {
    const current = gameStateRef.current;
    const newState = applyMoveToState(current, move);
    const moveStr = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
    const newHistory = [...moveHistoryRef.current, moveStr];

    gameStateRef.current = newState;
    selectedSquareRef.current = null;
    validMovesRef.current = [];
    moveHistoryRef.current = newHistory;

    // Move the piece mesh immediately
    const dst = pieceMeshesRef.current.find(
      p => p.position.x === move.to.x && p.position.y === move.to.y,
    );
    const src = pieceMeshesRef.current.find(
      p => p.position.x === move.from.x && p.position.y === move.from.y,
    );
    if (dst) {
      sceneRef.current?.remove(dst.group);
      if (dst.body && physicsWorldRef.current) physicsWorldRef.current.removeBody(dst.body);
      pieceMeshesRef.current = pieceMeshesRef.current.filter(p => p !== dst);
    }
    if (src) {
      src.position = { x: move.to.x, y: move.to.y };
      src.group.position.set(move.to.x - 3.5, 0.10, move.to.y - 3.5);
    }

    clearHighlights();
    refreshSquareColors(null, []);
    setSelectedSquare(null);
    setValidMoves([]);

    if (isCheckmate(newState, 'black')) { syncUI(newState, newHistory, false, 'Checkmate — You win!'); return; }
    if (isStalemate(newState, 'black')) { syncUI(newState, newHistory, false, 'Draw by stalemate'); return; }

    const status = isInCheck(newState.board, 'black') ? 'Check! AI thinking...' : 'AI thinking...';
    syncUI(newState, newHistory, false, status);
    doAiMove(newState, newHistory);
  }, [syncUI, doAiMove, clearHighlights, refreshSquareColors]);

  // -------------------------------------------------------------------------
  // Click / square selection
  // -------------------------------------------------------------------------
  const handleSquareClick = useCallback((pos: Position) => {
    if (isThinkingRef.current) return;
    if (gameStateRef.current.turn !== 'white') return;

    const current = gameStateRef.current;
    const piece = getPiece(current.board, pos);

    if (selectedSquareRef.current) {
      const isValid = validMovesRef.current.some(m => m.x === pos.x && m.y === pos.y);
      if (isValid) {
        const move = getValidMoves(current, selectedSquareRef.current).find(
          m => m.to.x === pos.x && m.to.y === pos.y,
        );
        if (move) { executeMove(move); return; }
      }
    }

    if (piece && piece.side === 'white') {
      selectedSquareRef.current = pos;
      const moves = getValidMoves(current, pos);
      validMovesRef.current = moves.map(m => m.to);
      setSelectedSquare(pos);
      setValidMoves(moves.map(m => m.to));
      refreshSquareColors(pos, moves.map(m => m.to));
      showHighlights(moves.map(m => m.to));
    } else {
      selectedSquareRef.current = null;
      validMovesRef.current = [];
      setSelectedSquare(null);
      setValidMoves([]);
      refreshSquareColors(null, []);
      clearHighlights();
    }
  }, [executeMove, refreshSquareColors, showHighlights, clearHighlights]);

  // -------------------------------------------------------------------------
  // Scene setup (runs once on mount)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!canvasRef.current || rendererRef.current) return;
    let disposed = false;

    // --- Renderer ---
    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(canvasRef.current.clientWidth, canvasRef.current.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    rendererRef.current = renderer;

    // --- Scene ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0907);
    scene.fog = new THREE.Fog(0x0a0907, 18, 32);
    sceneRef.current = scene;

    // --- Camera ---
    const aspect = canvasRef.current.clientWidth / canvasRef.current.clientHeight;
    const camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 60);
    camera.position.set(0, 9, 9);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // --- Controls ---
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.minDistance = 5;
    controls.maxDistance = 18;
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controlsRef.current = controls;

    // --- Lighting ---
    // Warm key light with shadows
    const keyLight = new THREE.DirectionalLight(0xfff3e0, 2.2);
    keyLight.position.set(5, 10, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);
    shadowLightRef.current = keyLight;

    // Cool fill
    const fillLight = new THREE.DirectionalLight(0xd0e8ff, 0.5);
    fillLight.position.set(-4, 6, -3);
    scene.add(fillLight);

    // Ambient
    scene.add(new THREE.AmbientLight(0x403020, 0.8));

    // Rim light (behind-below, adds depth to pieces)
    const rimLight = new THREE.PointLight(0xc9a84c, 0.6, 20);
    rimLight.position.set(-3, 1, -5);
    scene.add(rimLight);

    // Environment map (simple RoomEnvironment replacement with PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // --- Physics world ---
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    (world.solver as any).iterations = 10;
    physicsWorldRef.current = world;

    // Ground plane for physics
    const groundBody = new CANNON.Body({
      type: CANNON.Body.STATIC,
      shape: new CANNON.Plane(),
    });
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    groundBody.position.set(0, 0.05, 0);
    world.addBody(groundBody);

    // --- Board base ---
    const baseGeo = new THREE.BoxGeometry(9.2, 0.35, 9.2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1a1008,
      roughness: 0.6,
      metalness: 0.1,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.225;
    base.receiveShadow = true;
    scene.add(base);

    // Subtle border trim
    const borderGeo = new THREE.BoxGeometry(9.4, 0.06, 9.4);
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: 0.3, metalness: 0.4 });
    const border = new THREE.Mesh(borderGeo, borderMat);
    border.position.y = -0.02;
    border.receiveShadow = true;
    scene.add(border);

    // --- Board squares ---
    boardSquaresRef.current = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const isDark = (x + y) % 2 === 1;
        const sqGeo = new THREE.BoxGeometry(1.0, 0.08, 1.0);
        const sqMat = new THREE.MeshStandardMaterial({
          color: isDark ? 0x3b2a1a : 0xe8d5b0,
          roughness: isDark ? 0.70 : 0.45,
          metalness: 0.0,
        });
        const sq = new THREE.Mesh(sqGeo, sqMat);
        sq.position.set(x - 3.5, 0.04, y - 3.5);
        sq.receiveShadow = true;
        scene.add(sq);
        boardSquaresRef.current.push({ mesh: sq, position: { x, y } });
      }
    }

    boardReadyRef.current = true;

    // --- Spawn initial pieces with drop animation ---
    spawnPieces(gameStateRef.current, true);

    // --- Raycaster for click ---
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const squareMeshes = boardSquaresRef.current.map(s => s.mesh);
      const hits = raycaster.intersectObjects(squareMeshes);
      if (hits.length > 0) {
        const sq = boardSquaresRef.current.find(s => s.mesh === hits[0].object);
        if (sq) handleSquareClick(sq.position);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    // --- Resize handler ---
    const onResize = () => {
      if (!canvasRef.current) return;
      const w = canvasRef.current.clientWidth;
      const h = canvasRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // --- Render loop ---
    const clock = new THREE.Clock();
    let physicsAccum = 0;
    const FIXED_STEP = 1 / 60;

    const animate = () => {
      if (disposed) return;
      rafRef.current = requestAnimationFrame(animate);
      controls.update();

      // Step physics
      const dt = clock.getDelta();
      physicsAccum += dt;
      while (physicsAccum >= FIXED_STEP) {
        world.step(FIXED_STEP);
        physicsAccum -= FIXED_STEP;
      }

      // Sync physics bodies → Three.js meshes (only while piece is still airborne)
      pieceMeshesRef.current.forEach(({ group, body, position }) => {
        if (!body) return;
        const restY = 0.10;
        if (body.position.y <= restY + 0.02 && body.velocity.y > -0.5) {
          // settled — snap to grid and detach physics
          group.position.set(position.x - 3.5, restY, position.y - 3.5);
          group.rotation.set(0, 0, 0);
          world.removeBody(body);
          // mutate in place so the ref sees the change
          (({ group: _g, body: _b, position: _p }) => {
            pieceMeshesRef.current.forEach(p => {
              if (p.body === body) p.body = null;
            });
          })({} as any);
        } else {
          group.position.copy(body.position as unknown as THREE.Vector3);
          group.quaternion.copy(body.quaternion as unknown as THREE.Quaternion);
        }
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      boardReadyRef.current = false;
      cancelAnimationFrame(rafRef.current);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep piece/highlight meshes in sync when React state updates
  // (only needed when the board is already built and a non-physics move happens)
  useEffect(() => {
    if (!boardReadyRef.current) return;
    refreshSquareColors(selectedSquare, validMoves);
  }, [selectedSquare, validMoves, refreshSquareColors]);

  // -------------------------------------------------------------------------
  // Controls exposed to UI
  // -------------------------------------------------------------------------
  const handleNewGame = useCallback(() => {
    const fresh = createInitialState();
    gameStateRef.current = fresh;
    selectedSquareRef.current = null;
    validMovesRef.current = [];
    isThinkingRef.current = false;
    moveHistoryRef.current = [];
    clearHighlights();
    refreshSquareColors(null, []);
    syncUI(fresh, [], false, 'Your turn');
    // Respawn with drop animation
    spawnPieces(fresh, true);
  }, [syncUI, clearHighlights, refreshSquareColors, spawnPieces]);

  const handleUndo = useCallback(() => {
    if (gameStateRef.current.moveHistory.length < 2 || isThinkingRef.current) return;
    const newMoveHistory = gameStateRef.current.moveHistory.slice(0, -2);
    let state = createInitialState();
    for (const move of newMoveHistory) state = applyMoveToState(state, move);
    const historyStrings = newMoveHistory.map(
      m => `${toAlgebraic(m.from)}${toAlgebraic(m.to)}`,
    );
    gameStateRef.current = state;
    selectedSquareRef.current = null;
    validMovesRef.current = [];
    moveHistoryRef.current = historyStrings;
    clearHighlights();
    refreshSquareColors(null, []);
    syncUI(state, historyStrings, false, 'Your turn');
    spawnPieces(state, false);
  }, [syncUI, clearHighlights, refreshSquareColors, spawnPieces]);

  return {
    canvasRef,
    gameStatus,
    isThinking,
    moveHistory,
    gameState,
    handleNewGame,
    handleUndo,
  };
}
