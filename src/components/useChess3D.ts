'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { GameState, Position, Move } from '@/lib/chess';
import { createInitialState, getPiece, getValidMoves, applyMoveToState, isInCheck, isCheckmate, isStalemate, toAlgebraic } from '@/lib/engine';
import { getBestMove } from '@/lib/ai';

function makePiece(B: any, scene: any, type: string, side: 'white' | 'black', x: number, y: number, shadowGen: any) {
  const pos = new B.Vector3(x - 3.5, 0.05, y - 3.5);
  let mesh: any;
  const id = `${side}_${type}_${x}_${y}`;
  const mat = new B.StandardMaterial(`mat_${id}`, scene);

  if (side === 'white') {
    mat.diffuseColor = new B.Color3(0.52, 0.28, 0.14);
    mat.specularColor = new B.Color3(0.7, 0.5, 0.3);
    mat.specularPower = 32;
    mat.emissiveColor = new B.Color3(0.04, 0.02, 0.01);
    mat.backFaceCulling = true;
  } else {
    mat.diffuseColor = new B.Color3(0.04, 0.03, 0.03);
    mat.specularColor = new B.Color3(0.35, 0.35, 0.35);
    mat.specularPower = 24;
    mat.emissiveColor = new B.Color3(0.008, 0.006, 0.005);
    mat.backFaceCulling = true;
  }

  switch (type) {
    case 'pawn': {
      const body = B.MeshBuilder.CreateCylinder(`p_${id}`, { height: 0.55, diameterTop: 0.16, diameterBottom: 0.34, tessellation: 24 }, scene);
      const head = B.MeshBuilder.CreateSphere(`ph_${id}`, { diameter: 0.2, segments: 16 }, scene);
      head.position.y = 0.33;
      head.parent = body;
      const collar = B.MeshBuilder.CreateTorus(`pc_${id}`, { diameter: 0.2, thickness: 0.03, tessellation: 20 }, scene);
      collar.position.y = 0.12;
      collar.parent = body;
      const base = B.MeshBuilder.CreateCylinder(`pb_${id}`, { height: 0.08, diameter: 0.38, tessellation: 24 }, scene);
      base.position.y = -0.24;
      base.parent = body;
      mesh = body;
      break;
    }
    case 'knight': {
      const body = B.MeshBuilder.CreateCylinder(`k_${id}`, { height: 0.5, diameterTop: 0.18, diameterBottom: 0.38, tessellation: 24 }, scene);
      const neck = B.MeshBuilder.CreateBox(`kn_${id}`, { width: 0.14, height: 0.42, depth: 0.28 }, scene);
      neck.position.y = 0.38;
      neck.position.z = 0.04;
      neck.parent = body;
      const headBox = B.MeshBuilder.CreateBox(`kh_${id}`, { width: 0.1, height: 0.15, depth: 0.22 }, scene);
      headBox.position.y = 0.6;
      headBox.position.z = 0.08;
      headBox.rotation.x = -0.2;
      headBox.parent = body;
      const base = B.MeshBuilder.CreateCylinder(`kb_${id}`, { height: 0.08, diameter: 0.42, tessellation: 24 }, scene);
      base.position.y = -0.21;
      base.parent = body;
      mesh = body;
      break;
    }
    case 'bishop': {
      const body = B.MeshBuilder.CreateCylinder(`b_${id}`, { height: 0.72, diameterTop: 0.1, diameterBottom: 0.36, tessellation: 24 }, scene);
      const tip = B.MeshBuilder.CreateSphere(`bt_${id}`, { diameter: 0.13, segments: 16 }, scene);
      tip.position.y = 0.4;
      tip.parent = body;
      const collar = B.MeshBuilder.CreateTorus(`bc_${id}`, { diameter: 0.22, thickness: 0.035, tessellation: 20 }, scene);
      collar.position.y = 0.18;
      collar.parent = body;
      const slit = B.MeshBuilder.CreateBox(`bs_${id}`, { width: 0.02, height: 0.08, depth: 0.12 }, scene);
      slit.position.y = 0.42;
      slit.parent = body;
      const base = B.MeshBuilder.CreateCylinder(`bb_${id}`, { height: 0.08, diameter: 0.4, tessellation: 24 }, scene);
      base.position.y = -0.32;
      base.parent = body;
      mesh = body;
      break;
    }
    case 'rook': {
      const body = B.MeshBuilder.CreateCylinder(`r_${id}`, { height: 0.65, diameterTop: 0.28, diameterBottom: 0.36, tessellation: 24 }, scene);
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const b = B.MeshBuilder.CreateBox(`rb_${id}_${i}`, { width: 0.08, height: 0.12, depth: 0.08 }, scene);
        b.position.y = 0.38;
        b.position.x = Math.cos(angle) * 0.12;
        b.position.z = Math.sin(angle) * 0.12;
        b.parent = body;
      }
      const top = B.MeshBuilder.CreateTorus(`rt_${id}`, { diameter: 0.3, thickness: 0.04, tessellation: 24 }, scene);
      top.position.y = 0.32;
      top.parent = body;
      const base = B.MeshBuilder.CreateCylinder(`rb2_${id}`, { height: 0.08, diameter: 0.4, tessellation: 24 }, scene);
      base.position.y = -0.29;
      base.parent = body;
      mesh = body;
      break;
    }
    case 'queen': {
      const body = B.MeshBuilder.CreateCylinder(`q_${id}`, { height: 0.85, diameterTop: 0.12, diameterBottom: 0.4, tessellation: 24 }, scene);
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const p = B.MeshBuilder.CreateCylinder(`qp_${id}_${i}`, { height: 0.1, diameterTop: 0, diameterBottom: 0.03, tessellation: 8 }, scene);
        p.position.y = 0.45;
        p.position.x = Math.cos(angle) * 0.14;
        p.position.z = Math.sin(angle) * 0.14;
        p.parent = body;
      }
      const orb = B.MeshBuilder.CreateSphere(`qo_${id}`, { diameter: 0.1, segments: 16 }, scene);
      orb.position.y = 0.52;
      orb.parent = body;
      const collar = B.MeshBuilder.CreateTorus(`qc_${id}`, { diameter: 0.28, thickness: 0.035, tessellation: 20 }, scene);
      collar.position.y = 0.2;
      collar.parent = body;
      const base = B.MeshBuilder.CreateCylinder(`qb_${id}`, { height: 0.08, diameter: 0.44, tessellation: 24 }, scene);
      base.position.y = -0.39;
      base.parent = body;
      mesh = body;
      break;
    }
    case 'king': {
      const body = B.MeshBuilder.CreateCylinder(`kg_${id}`, { height: 0.95, diameterTop: 0.14, diameterBottom: 0.42, tessellation: 24 }, scene);
      const crossV = B.MeshBuilder.CreateBox(`kv_${id}`, { width: 0.04, height: 0.2, depth: 0.04 }, scene);
      crossV.position.y = 0.55;
      crossV.parent = body;
      const crossH = B.MeshBuilder.CreateBox(`kh_${id}`, { width: 0.14, height: 0.04, depth: 0.04 }, scene);
      crossH.position.y = 0.58;
      crossH.parent = body;
      const orb = B.MeshBuilder.CreateSphere(`ko_${id}`, { diameter: 0.08, segments: 12 }, scene);
      orb.position.y = 0.5;
      orb.parent = body;
      const collar = B.MeshBuilder.CreateTorus(`kc_${id}`, { diameter: 0.3, thickness: 0.035, tessellation: 20 }, scene);
      collar.position.y = 0.22;
      collar.parent = body;
      const base = B.MeshBuilder.CreateCylinder(`kb_${id}`, { height: 0.08, diameter: 0.46, tessellation: 24 }, scene);
      base.position.y = -0.43;
      base.parent = body;
      mesh = body;
      break;
    }
    default:
      mesh = B.MeshBuilder.CreateBox(`def_${id}`, { size: 0.4 }, scene);
  }

  mesh.material = mat;
  mesh.position = pos;
  if (shadowGen) shadowGen.addShadowCaster(mesh);
  mesh.receiveShadows = true;
  return mesh;
}

export default function useChess3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<any>(null);
  const engineRef = useRef<any>(null);
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const gameStateRef = useRef<GameState>(createInitialState());
  const selectedSquareRef = useRef<Position | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Position | null>(null);
  const validMovesRef = useRef<Position[]>([]);
  const [validMoves, setValidMoves] = useState<Position[]>([]);
  const isThinkingRef = useRef(false);
  const [isThinking, setIsThinking] = useState(false);
  const [gameStatus, setGameStatus] = useState<string>('Your turn');
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const moveHistoryRef = useRef<string[]>([]);
  const boardSquaresRef = useRef<any[]>([]);
  const pieceMeshesRef = useRef<any[]>([]);
  const highlightMeshesRef = useRef<any[]>([]);
  const boardReadyRef = useRef(false);

  const updatePieces = useCallback((B: any, scene: any, state: GameState, shadowGen: any) => {
    pieceMeshesRef.current.forEach(p => p.dispose());
    pieceMeshesRef.current = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const piece = state.board[x][y];
        if (piece) {
          const m = makePiece(B, scene, piece.type, piece.side, x, y, shadowGen);
          pieceMeshesRef.current.push(m);
        }
      }
    }
  }, []);

  const updateHighlights = useCallback((B: any, scene: any, positions: Position[]) => {
    highlightMeshesRef.current.forEach(h => h.dispose());
    highlightMeshesRef.current = [];
    positions.forEach(pos => {
      const marker = B.MeshBuilder.CreateCylinder(`hl_${pos.x}_${pos.y}`, {
        height: 0.02, diameter: 0.35, tessellation: 20
      }, scene);
      const mat = new B.StandardMaterial(`hlMat_${pos.x}_${pos.y}`, scene);
      mat.diffuseColor = new B.Color3(0.1, 0.6, 0.2);
      mat.emissiveColor = new B.Color3(0.03, 0.2, 0.05);
      mat.alpha = 0.75;
      marker.material = mat;
      marker.position = new B.Vector3(pos.x - 3.5, 0.12, pos.y - 3.5);
      highlightMeshesRef.current.push(marker);
    });
  }, []);

  const syncUI = useCallback((state: GameState, history: string[], thinking: boolean, status: string) => {
    setGameState({ ...state });
    setMoveHistory([...history]);
    setIsThinking(thinking);
    setGameStatus(status);
  }, []);

  const doAiMove = useCallback((currentState: GameState, currentHistory: string[]) => {
    isThinkingRef.current = true;
    syncUI(currentState, currentHistory, true, 'AI thinking...');

    setTimeout(() => {
      const aiMove = getBestMove(currentState, 'black', 3);
      if (aiMove) {
        const aiState = applyMoveToState(currentState, aiMove);
        const aiMoveStr = `${toAlgebraic(aiMove.from)}${toAlgebraic(aiMove.to)}`;
        const aiHistory = [...currentHistory, aiMoveStr];

        gameStateRef.current = aiState;
        moveHistoryRef.current = aiHistory;
        isThinkingRef.current = false;

        let status = 'Your turn';
        if (isCheckmate(aiState, 'white')) status = 'Checkmate - AI wins!';
        else if (isStalemate(aiState, 'white')) status = 'Draw by stalemate';
        else if (isInCheck(aiState.board, 'white')) status = 'Check! Your turn';

        syncUI(aiState, aiHistory, false, status);
      } else {
        isThinkingRef.current = false;
        syncUI(currentState, currentHistory, false, 'Draw - no moves');
      }
    }, 50);
  }, [syncUI]);

  const executeMove = useCallback((move: Move) => {
    const current = gameStateRef.current;
    const newState = applyMoveToState(current, move);
    const moveStr = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
    const newHistory = [...moveHistoryRef.current, moveStr];

    gameStateRef.current = newState;
    selectedSquareRef.current = null;
    validMovesRef.current = [];
    moveHistoryRef.current = newHistory;

    syncUI(newState, newHistory, false, '');

    if (isCheckmate(newState, 'black')) { syncUI(newState, newHistory, false, 'Checkmate - You win!'); return; }
    if (isStalemate(newState, 'black')) { syncUI(newState, newHistory, false, 'Draw by stalemate'); return; }

    const status = isInCheck(newState.board, 'black') ? 'Check! AI thinking...' : 'AI thinking...';
    syncUI(newState, newHistory, false, status);
    doAiMove(newState, newHistory);
  }, [syncUI, doAiMove]);

  const handleSquareClick = useCallback((pos: Position) => {
    if (isThinkingRef.current) return;
    if (gameStateRef.current.turn !== 'white') return;

    const current = gameStateRef.current;
    const piece = getPiece(current.board, pos);

    if (selectedSquareRef.current) {
      const isValid = validMovesRef.current.some(m => m.x === pos.x && m.y === pos.y);
      if (isValid) {
        const move = getValidMoves(current, selectedSquareRef.current).find(m => m.to.x === pos.x && m.to.y === pos.y);
        if (move) { executeMove(move); return; }
      }
    }

    if (piece && piece.side === 'white') {
      selectedSquareRef.current = pos;
      const moves = getValidMoves(current, pos);
      validMovesRef.current = moves.map(m => m.to);
      setSelectedSquare(pos);
      setValidMoves(moves.map(m => m.to));
    } else {
      selectedSquareRef.current = null;
      validMovesRef.current = [];
      setSelectedSquare(null);
      setValidMoves([]);
    }
  }, [executeMove]);

  useEffect(() => {
    if (!canvasRef.current || sceneRef.current) return;

    let disposed = false;

    (async () => {
      const B = await import('@babylonjs/core');
      if (disposed) return;

      const engine = new B.Engine(canvasRef.current!, true, { antialias: true });
      engineRef.current = engine;

      const scene = new B.Scene(engine);
      sceneRef.current = scene;

      scene.clearColor = new B.Color4(0.02, 0.02, 0.02, 1);
      scene.ambientColor = new B.Color3(0.05, 0.04, 0.03);

      const camera = new B.ArcRotateCamera('cam', -Math.PI / 3.5, Math.PI / 3.2, 11, new B.Vector3(0, -0.5, 0), scene);
      camera.attachControl(canvasRef.current!, true);
      camera.lowerRadiusLimit = 6;
      camera.upperRadiusLimit = 18;
      camera.lowerBetaLimit = 0.3;
      camera.upperBetaLimit = Math.PI / 2.2;
      camera.wheelPrecision = 25;
      camera.panningSensibility = 0;

      const mainLight = new B.DirectionalLight('mainLight', new B.Vector3(-1.5, -3, -1), scene);
      mainLight.position = new B.Vector3(5, 10, 5);
      mainLight.intensity = 1.8;
      mainLight.diffuse = new B.Color3(1, 0.95, 0.85);
      mainLight.specular = new B.Color3(1, 0.95, 0.8);

      const fillLight = new B.DirectionalLight('fillLight', new B.Vector3(2, -1, 1), scene);
      fillLight.intensity = 0.5;
      fillLight.diffuse = new B.Color3(0.9, 0.85, 0.75);
      fillLight.specular = new B.Color3(0.8, 0.75, 0.6);

      const hemiLight = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), scene);
      hemiLight.intensity = 0.6;
      hemiLight.diffuse = new B.Color3(0.95, 0.9, 0.8);
      hemiLight.groundColor = new B.Color3(0.15, 0.1, 0.07);

      const pointLight = new B.PointLight('point', new B.Vector3(2, 6, -2), scene);
      pointLight.intensity = 0.8;
      pointLight.diffuse = new B.Color3(1, 0.95, 0.85);
      pointLight.specular = new B.Color3(1, 0.95, 0.85);

      const shadowGen = new B.ShadowGenerator(1024, mainLight);
      shadowGen.useBlurExponentialShadowMap = true;
      shadowGen.blurKernel = 16;

      const base = B.MeshBuilder.CreateBox('base', { width: 9.0, height: 0.4, depth: 9.0 }, scene);
      const baseMat = new B.StandardMaterial('baseMat', scene);
      baseMat.diffuseColor = new B.Color3(0.04, 0.04, 0.04);
      baseMat.specularColor = new B.Color3(0.2, 0.2, 0.2);
      baseMat.specularPower = 64;
      base.material = baseMat;
      base.position.y = -0.3;
      base.receiveShadows = true;

      boardSquaresRef.current = [];
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const isDark = (x + y) % 2 === 1;
          const sq = B.MeshBuilder.CreateBox(`sq_${x}_${y}`, { width: 1.0, height: 0.1, depth: 1.0 }, scene);
          const mat = new B.StandardMaterial(`sqMat_${x}_${y}`, scene);

          if (isDark) {
            mat.diffuseColor = new B.Color3(0.08, 0.08, 0.08);
            mat.specularColor = new B.Color3(0.5, 0.5, 0.5);
            mat.specularPower = 64;
          } else {
            mat.diffuseColor = new B.Color3(0.85, 0.85, 0.82);
            mat.specularColor = new B.Color3(0.7, 0.7, 0.7);
            mat.specularPower = 64;
          }

          sq.material = mat;
          sq.position = new B.Vector3(x - 3.5, 0.05, y - 3.5);
          sq.receiveShadows = true;
          boardSquaresRef.current.push({ mesh: sq, position: { x, y } });
        }
      }

      boardReadyRef.current = true;
      highlightMeshesRef.current = [];

      scene.onPointerObservable.add((info: any) => {
        if (info.type === B.PointerEventTypes.POINTERTAP) {
          const pick = info.pickInfo;
          if (pick?.hit && pick.pickedMesh) {
            const sq = boardSquaresRef.current.find(s => s.mesh === pick.pickedMesh);
            if (sq) handleSquareClick(sq.position);
          }
        }
      });

      engine.runRenderLoop(() => scene.render());
      window.addEventListener('resize', () => engine.resize());

      updatePieces(B, scene, gameStateRef.current, shadowGen);
    })();

    return () => {
      disposed = true;
      boardReadyRef.current = false;
      engineRef.current?.dispose();
      sceneRef.current = null;
      engineRef.current = null;
    };
  }, [handleSquareClick, updatePieces, updateHighlights]);

  useEffect(() => {
    if (!sceneRef.current || !boardReadyRef.current) return;
    (async () => {
      const B = await import('@babylonjs/core');
      const shadowGen = sceneRef.current.lights.find((l: any) => l.getShadowGenerator)?.getShadowGenerator();
      updatePieces(B, sceneRef.current, gameState, shadowGen);
      updateHighlights(B, sceneRef.current, validMoves);
    })();
  }, [gameState, validMoves, updatePieces, updateHighlights]);

  const handleNewGame = useCallback(() => {
    const fresh = createInitialState();
    gameStateRef.current = fresh;
    selectedSquareRef.current = null;
    validMovesRef.current = [];
    isThinkingRef.current = false;
    moveHistoryRef.current = [];
    syncUI(fresh, [], false, 'Your turn');
  }, [syncUI]);

  const handleUndo = useCallback(() => {
    if (gameStateRef.current.moveHistory.length < 2 || isThinkingRef.current) return;
    const newHistory = gameStateRef.current.moveHistory.slice(0, -2);
    let state = createInitialState();
    for (const move of newHistory) { state = applyMoveToState(state, move); }
    const historyStrings = newHistory.map(m => `${toAlgebraic(m.from)}${toAlgebraic(m.to)}`);
    gameStateRef.current = state;
    selectedSquareRef.current = null;
    validMovesRef.current = [];
    moveHistoryRef.current = historyStrings;
    syncUI(state, historyStrings, false, 'Your turn');
  }, [syncUI]);

  return { canvasRef, gameStatus, isThinking, moveHistory, gameState, handleNewGame, handleUndo };
}
