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

// ---------------------------------------------------------------------------
// Lathe profiles
// ---------------------------------------------------------------------------
const v2 = (x: number, y: number) => new THREE.Vector2(x, y);

const PROFILES: Record<string, THREE.Vector2[]> = {
  pawn: [
    v2(0,.00),v2(.18,.00),v2(.20,.04),v2(.16,.06),v2(.10,.10),
    v2(.08,.22),v2(.10,.26),v2(.08,.30),v2(.06,.34),v2(.09,.50),
    v2(.09,.52),v2(.10,.58),v2(.10,.65),v2(.00,.65),
  ],
  rook: [
    v2(0,.00),v2(.20,.00),v2(.22,.04),v2(.18,.06),v2(.13,.12),
    v2(.11,.22),v2(.13,.26),v2(.14,.55),v2(.18,.58),v2(.18,.75),
    v2(.16,.77),v2(.16,.80),v2(.00,.80),
  ],
  knight: [
    v2(0,.00),v2(.21,.00),v2(.23,.04),v2(.19,.07),v2(.13,.14),
    v2(.10,.26),v2(.11,.32),v2(.10,.50),v2(.08,.54),v2(.08,.70),v2(.00,.70),
  ],
  bishop: [
    v2(0,.00),v2(.20,.00),v2(.22,.04),v2(.18,.06),v2(.12,.13),
    v2(.09,.24),v2(.11,.28),v2(.09,.32),v2(.06,.50),v2(.05,.70),
    v2(.04,.80),v2(.05,.86),v2(.04,.90),v2(.00,.90),
  ],
  queen: [
    v2(0,.00),v2(.22,.00),v2(.24,.04),v2(.20,.07),v2(.13,.14),
    v2(.10,.26),v2(.12,.30),v2(.10,.34),v2(.07,.56),v2(.08,.72),
    v2(.12,.78),v2(.13,.84),v2(.10,.90),v2(.07,.96),v2(.05,1.0),v2(.00,1.0),
  ],
  king: [
    v2(0,.00),v2(.23,.00),v2(.25,.04),v2(.21,.07),v2(.14,.15),
    v2(.11,.28),v2(.13,.32),v2(.11,.36),v2(.08,.58),v2(.09,.74),
    v2(.13,.80),v2(.13,.88),v2(.09,.92),v2(.00,.92),
  ],
};

function makePieceMesh(type: string, side: 'white' | 'black'): THREE.Group {
  const mat = new THREE.MeshStandardMaterial(
    side === 'white'
      ? { color: 0xc8a46e, roughness: 0.35, metalness: 0 }
      : { color: 0x2c1a0e, roughness: 0.40, metalness: 0 },
  );
  const g = new THREE.Group();
  const profile = PROFILES[type] ?? PROFILES.pawn;
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), mat);
  body.geometry.computeVertexNormals();
  g.add(body);

  if (type === 'rook') {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.BoxGeometry(.06,.08,.06), mat);
      t.position.set(Math.cos(a)*.12, .84, Math.sin(a)*.12);
      g.add(t);
    }
  }
  if (type === 'knight') {
    const h = new THREE.Mesh(new THREE.BoxGeometry(.14,.26,.20), mat);
    h.position.set(0,.82,.06); h.rotation.x = -.35; g.add(h);
    const s = new THREE.Mesh(new THREE.BoxGeometry(.10,.10,.14), mat);
    s.position.set(0,.76,.18); g.add(s);
  }
  if (type === 'bishop') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(.05,14,10), mat);
    b.position.y = .94; g.add(b);
  }
  if (type === 'queen') {
    for (let i = 0; i < 8; i++) {
      const a = (i/8)*Math.PI*2;
      const p = new THREE.Mesh(new THREE.SphereGeometry(.03,8,6), mat);
      p.position.set(Math.cos(a)*.10, 1.04, Math.sin(a)*.10); g.add(p);
    }
  }
  if (type === 'king') {
    const cv = new THREE.Mesh(new THREE.BoxGeometry(.04,.22,.04), mat);
    cv.position.y = 1.02; g.add(cv);
    const ch = new THREE.Mesh(new THREE.BoxGeometry(.16,.04,.04), mat);
    ch.position.y = 1.06; g.add(ch);
  }

  g.scale.setScalar(0.72);
  return g;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------
type PieceEntry = { group: THREE.Group; body: CANNON.Body | null; pos: Position };

export default function useChess3D() {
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

  // Game state — all in refs so Three.js callbacks always see current values
  const gsRef   = useRef<GameState>(createInitialState());
  const histRef = useRef<string[]>([]);
  const selRef  = useRef<Position | null>(null);
  const vmRef   = useRef<Position[]>([]);
  const aiRef   = useRef(false);

  // Stable callback ref — avoids stale closure in the pointer listener
  const clickRef = useRef<(p: Position) => void>(() => {});

  // React UI state
  const [gameState, setGameState]   = useState<GameState>(() => createInitialState());
  const [selSq, setSelSq]           = useState<Position | null>(null);
  const [vm, setVm]                 = useState<Position[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [status, setStatus]         = useState('Your turn');
  const [history, setHistory]       = useState<string[]>([]);

  const syncUI = useCallback((s: GameState, h: string[], ai: boolean, st: string) => {
    setGameState({ ...s });
    setHistory([...h]);
    setIsThinking(ai);
    if (st) setStatus(st);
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
      m.position.set(p.x - 3.5, .13, p.y - 3.5);
      m.renderOrder = 1;
      sc.add(m);
      hlRef.current.push(m);
    }
  }, [clearHL]);

  // ---- square colours ----
  const refreshColors = useCallback((sel: Position | null, highs: Position[]) => {
    for (const { mesh, pos: p } of squaresRef.current) {
      const dark = (p.x + p.y) % 2 === 1;
      const isSel = sel && sel.x === p.x && sel.y === p.y;
      const isHL  = highs.some(h => h.x === p.x && h.y === p.y);
      const mat   = mesh.material as THREE.MeshStandardMaterial;
      if (isSel)      { mat.color.setHex(0xc9a84c); mat.emissive.setHex(0x443010); }
      else if (isHL)  { mat.color.setHex(0x336622); mat.emissive.setHex(0x112208); }
      else if (dark)  { mat.color.setHex(0x3b2a1a); mat.emissive.setHex(0x000000); }
      else            { mat.color.setHex(0xe8d5b0); mat.emissive.setHex(0x000000); }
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
        const group = makePieceMesh(piece.type, piece.side);
        const wx = x - 3.5, wz = y - 3.5;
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
          sceneRef.current.add(group);
          piecesRef.current.push({ group, body: bd, pos: { x, y } });
        } else {
          group.position.set(wx, .10, wz);
          group.rotation.set(0, 0, 0);
          sceneRef.current.add(group);
          piecesRef.current.push({ group, body: null, pos: { x, y } });
        }
      }
    }
  }, [clearPieces]);

  // ---- move a single piece on the board ----
  const moveMesh = useCallback((from: Position, to: Position) => {
    // remove captured piece if any
    const cap = piecesRef.current.find(p => p.pos.x === to.x && p.pos.y === to.y);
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
      src.group.position.set(to.x - 3.5, .10, to.y - 3.5);
      src.group.rotation.set(0, 0, 0);
    }
  }, []);

  // ---- AI ----
  const doAiMove = useCallback(async (gs: GameState, hist: string[]) => {
    aiRef.current = true;
    syncUI(gs, hist, true, 'AI thinking...');
    const aiMove = await getBestMoveAsync(gs, 'black', 3);
    if (aiMove) {
      const next = applyMoveToState(gs, aiMove);
      const str  = `${toAlgebraic(aiMove.from)}${toAlgebraic(aiMove.to)}`;
      const nh   = [...hist, str];
      moveMesh(aiMove.from, aiMove.to);
      gsRef.current   = next;
      histRef.current = nh;
      aiRef.current   = false;
      let st = 'Your turn';
      if (isCheckmate(next, 'white'))          st = 'Checkmate — AI wins!';
      else if (isStalemate(next, 'white'))     st = 'Draw by stalemate';
      else if (isInCheck(next.board, 'white')) st = 'Check! Your turn';
      syncUI(next, nh, false, st);
    } else {
      aiRef.current = false;
      syncUI(gs, hist, false, 'Draw — no moves');
    }
  }, [syncUI, moveMesh]);

  // ---- execute player move ----
  const executeMove = useCallback((move: Move) => {
    const gs      = gsRef.current;
    const next    = applyMoveToState(gs, move);
    const str     = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
    const nh      = [...histRef.current, str];
    moveMesh(move.from, move.to);
    gsRef.current      = next;
    selRef.current     = null;
    vmRef.current      = [];
    histRef.current    = nh;
    clearHL();
    refreshColors(null, []);
    setSelSq(null); setVm([]);
    if (isCheckmate(next, 'black')) { syncUI(next, nh, false, 'Checkmate — You win!'); return; }
    if (isStalemate(next, 'black')) { syncUI(next, nh, false, 'Draw by stalemate');    return; }
    const st = isInCheck(next.board, 'black') ? 'Check! AI thinking...' : 'AI thinking...';
    syncUI(next, nh, false, st);
    doAiMove(next, nh);
  }, [syncUI, doAiMove, moveMesh, clearHL, refreshColors]);

  // ---- click handler (always latest via ref) ----
  const handleSquareClick = useCallback((pos: Position) => {
    if (aiRef.current) return;
    if (gsRef.current.turn !== 'white') return;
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
  }, [executeMove, refreshColors, showHL, clearHL]);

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
      renderer.toneMappingExposure = 1.1;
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

      // board geometry
      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, .35, 9.2),
        new THREE.MeshStandardMaterial({ color: 0x1a1008, roughness: .6, metalness: .1 }),
      );
      baseMesh.position.y = -.225; baseMesh.receiveShadow = true; scene.add(baseMesh);

      const borderMesh = new THREE.Mesh(
        new THREE.BoxGeometry(9.4, .06, 9.4),
        new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: .3, metalness: .4 }),
      );
      borderMesh.position.y = -.02; scene.add(borderMesh);

      squaresRef.current = [];
      for (let sy = 0; sy < 8; sy++) {
        for (let sx = 0; sx < 8; sx++) {
          const dark = (sx + sy) % 2 === 1;
          const sq = new THREE.Mesh(
            new THREE.BoxGeometry(1.0, .08, 1.0),
            new THREE.MeshStandardMaterial({
              color: dark ? 0x3b2a1a : 0xe8d5b0,
              roughness: dark ? .70 : .45, metalness: 0,
            }),
          );
          sq.position.set(sx - 3.5, .04, sy - 3.5);
          sq.receiveShadow = true;
          scene.add(sq);
          squaresRef.current.push({ mesh: sq, pos: { x: sx, y: sy } });
        }
      }

      readyRef.current = true;
      spawnPieces(gsRef.current, true);

      // ---- pointer handling ----
      // Use a board-level plane so piece meshes never block clicks
      const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.08);
      const hitPt      = new THREE.Vector3();
      const raycaster  = new THREE.Raycaster();
      let dragDist = 0, pdx = 0, pdy = 0;

      const onPD = (e: PointerEvent) => { pdx = e.clientX; pdy = e.clientY; dragDist = 0; };
      const onPM = (e: PointerEvent) => {
        dragDist = Math.hypot(e.clientX - pdx, e.clientY - pdy);
      };
      const onPU = (e: PointerEvent) => {
        if (dragDist > 6) return; // was a drag, not a click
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
          if (e.body.position.y <= .12 && Math.abs(e.body.velocity.y) < 1.0) {
            e.group.position.set(e.pos.x - 3.5, .10, e.pos.y - 3.5);
            e.group.rotation.set(0, 0, 0);
            world.removeBody(e.body); e.body = null;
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

  // ---- public API ----
  const handleNewGame = useCallback(() => {
    const fresh = createInitialState();
    gsRef.current = fresh; selRef.current = null; vmRef.current = [];
    aiRef.current = false; histRef.current = [];
    clearHL(); refreshColors(null, []);
    syncUI(fresh, [], false, 'Your turn');
    spawnPieces(fresh, true);
  }, [syncUI, clearHL, refreshColors, spawnPieces]);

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
  }, [syncUI, clearHL, refreshColors, spawnPieces]);

  return { canvasRef, gameStatus: status, isThinking, moveHistory: history, gameState, handleNewGame, handleUndo };
}
