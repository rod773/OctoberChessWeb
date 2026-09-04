'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Engine, Scene, ArcRotateCamera, HemisphericLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial, Mesh, PointerEventTypes, PointerInfo } from '@babylonjs/core';
import { Piece, GameState, Position } from '@/lib/chess';
import { createInitialState, getPiece, getValidMoves, applyMove, isInCheck, isCheckmate, isStalemate, toAlgebraic } from '@/lib/engine';
import { getBestMove } from '@/lib/ai';

interface BoardSquare {
  mesh: Mesh;
  position: Position;
  isDark: boolean;
}

interface PieceMesh {
  mesh: Mesh;
  piece: Piece;
  position: Position;
}

export default function BabylonChessScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const [selectedSquare, setSelectedSquare] = useState<Position | null>(null);
  const [validMoves, setValidMoves] = useState<Position[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [gameStatus, setGameStatus] = useState<string>('Tu turno');
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const boardSquaresRef = useRef<BoardSquare[]>([]);
  const pieceMeshesRef = useRef<PieceMesh[]>([]);

  const createChessPieceMesh = useCallback((scene: Scene, type: string, side: 'white' | 'black', position: Vector3): Mesh => {
    const color = side === 'white' ? new Color3(0.95, 0.95, 0.95) : new Color3(0.15, 0.15, 0.15);
    const material = new StandardMaterial(`piece_${side}_${type}`, scene);
    material.diffuseColor = color;
    material.specularColor = new Color3(0.3, 0.3, 0.3);

    let mesh: Mesh;

    switch (type) {
      case 'king':
        mesh = MeshBuilder.CreateCylinder(`king_${side}`, { height: 1.2, diameterTop: 0.3, diameterBottom: 0.5, tessellation: 32 }, scene);
        const crossV = MeshBuilder.CreateBox(`cross_v_${side}`, { width: 0.05, height: 0.25, depth: 0.05 }, scene);
        crossV.position.y = 0.7;
        crossV.material = material;
        const crossH = MeshBuilder.CreateBox(`cross_h_${side}`, { width: 0.2, height: 0.05, depth: 0.05 }, scene);
        crossH.position.y = 0.75;
        crossH.material = material;
        crossV.parent = mesh;
        crossH.parent = mesh;
        break;
      case 'queen':
        mesh = MeshBuilder.CreateCylinder(`queen_${side}`, { height: 1.1, diameterTop: 0.2, diameterBottom: 0.5, tessellation: 32 }, scene);
        const crown = MeshBuilder.CreateTorus(`crown_${side}`, { diameter: 0.35, thickness: 0.05, tessellation: 16 }, scene);
        crown.position.y = 0.5;
        crown.material = material;
        crown.parent = mesh;
        break;
      case 'rook':
        mesh = MeshBuilder.CreateCylinder(`rook_${side}`, { height: 0.9, diameterTop: 0.4, diameterBottom: 0.5, tessellation: 4 }, scene);
        break;
      case 'bishop':
        mesh = MeshBuilder.CreateCylinder(`bishop_${side}`, { height: 1.0, diameterTop: 0.15, diameterBottom: 0.45, tessellation: 32 }, scene);
        const tip = MeshBuilder.CreateSphere(`tip_${side}`, { diameter: 0.15 }, scene);
        tip.position.y = 0.55;
        tip.material = material;
        tip.parent = mesh;
        break;
      case 'knight':
        mesh = MeshBuilder.CreateCylinder(`knight_${side}`, { height: 0.85, diameterTop: 0.25, diameterBottom: 0.45, tessellation: 32 }, scene);
        const head = MeshBuilder.CreateBox(`head_${side}`, { width: 0.3, height: 0.25, depth: 0.2 }, scene);
        head.position.y = 0.55;
        head.position.z = 0.05;
        head.material = material;
        head.parent = mesh;
        break;
      case 'pawn':
      default:
        mesh = MeshBuilder.CreateCylinder(`pawn_${side}`, { height: 0.7, diameterTop: 0.2, diameterBottom: 0.4, tessellation: 32 }, scene);
        const ball = MeshBuilder.CreateSphere(`ball_${side}`, { diameter: 0.22 }, scene);
        ball.position.y = 0.4;
        ball.material = material;
        ball.parent = mesh;
        break;
    }

    mesh.material = material;
    mesh.position = position;
    mesh.metadata = { type, side };

    return mesh;
  }, []);

  const updatePiecePositions = useCallback((scene: Scene, state: GameState) => {
    pieceMeshesRef.current.forEach(pm => pm.mesh.dispose());
    pieceMeshesRef.current = [];

    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const piece = state.board[x][y];
        if (piece) {
          const pos = new Vector3(x - 3.5, 0.5, y - 3.5);
          const mesh = createChessPieceMesh(scene, piece.type, piece.side, pos);
          pieceMeshesRef.current.push({ mesh, piece, position: { x, y } });
        }
      }
    }
  }, [createChessPieceMesh]);

  const highlightSquares = useCallback((scene: Scene, positions: Position[], color: Color3) => {
    boardSquaresRef.current.forEach(sq => {
      if (sq.mesh.material) {
        const mat = sq.mesh.material as StandardMaterial;
        mat.emissiveColor = Color3.Black();
      }
    });

    positions.forEach(pos => {
      const square = boardSquaresRef.current.find(
        sq => sq.position.x === pos.x && sq.position.y === pos.y
      );
      if (square && square.mesh.material) {
        const mat = square.mesh.material as StandardMaterial;
        mat.emissiveColor = color.scale(0.3);
      }
    });
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;

    const engine = new Engine(canvasRef.current, true, { antialias: true });
    engineRef.current = engine;

    const scene = new Scene(engine);
    sceneRef.current = scene;
    scene.clearColor = new Color4(0.85, 0.92, 0.98, 1);

    const camera = new ArcRotateCamera('camera', -Math.PI / 4, Math.PI / 3, 12, new Vector3(0, 0, 0), scene);
    camera.attachControl(canvasRef.current, true);
    camera.lowerRadiusLimit = 6;
    camera.upperRadiusLimit = 18;
    camera.lowerBetaLimit = 0.3;
    camera.upperBetaLimit = Math.PI / 2.2;

    const light = new HemisphericLight('light', new Vector3(1, 2, 1), scene);
    light.intensity = 0.9;
    light.diffuse = new Color3(1, 0.95, 0.9);

    // Create board base
    const boardBase = MeshBuilder.CreateBox('boardBase', { width: 8.4, height: 0.3, depth: 8.4 }, scene);
    const baseMat = new StandardMaterial('baseMat', scene);
    baseMat.diffuseColor = new Color3(0.35, 0.22, 0.14);
    boardBase.material = baseMat;
    boardBase.position.y = -0.2;

    // Create squares
    boardSquaresRef.current = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const isDark = (x + y) % 2 === 1;
        const square = MeshBuilder.CreateBox(`square_${x}_${y}`, { width: 1, height: 0.1, depth: 1 }, scene);
        const mat = new StandardMaterial(`mat_${x}_${y}`, scene);
        mat.diffuseColor = isDark ? new Color3(0.46, 0.59, 0.34) : new Color3(0.93, 0.93, 0.82);
        square.material = mat;
        square.position = new Vector3(x - 3.5, 0.05, y - 3.5);
        boardSquaresRef.current.push({ mesh: square, position: { x, y }, isDark });
      }
    }

    updatePiecePositions(scene, gameState);

    scene.onPointerObservable.add((pointerInfo: PointerInfo) => {
      if (pointerInfo.type === PointerEventTypes.POINTERTAP) {
        const pickResult = pointerInfo.pickInfo;
        if (pickResult?.hit && pickResult.pickedMesh) {
          const pickedMesh = pickResult.pickedMesh;
          const square = boardSquaresRef.current.find(sq => sq.mesh === pickedMesh);
          if (square) {
            handleSquareClick(square.position);
          }
        }
      }
    });

    engine.runRenderLoop(() => scene.render());

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      scene.dispose();
      engine.dispose();
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      updatePiecePositions(sceneRef.current, gameState);
    }
  }, [gameState, updatePiecePositions]);

  useEffect(() => {
    if (sceneRef.current) {
      highlightSquares(sceneRef.current, validMoves, new Color3(0, 1, 0));
    }
  }, [validMoves, highlightSquares]);

  const handleSquareClick = useCallback((pos: Position) => {
    if (isThinking) return;
    if (gameState.turn !== 'white') return;

    const piece = getPiece(gameState.board, pos);

    if (selectedSquare) {
      const isValid = validMoves.some(m => m.x === pos.x && m.y === pos.y);
      if (isValid) {
        const move = getValidMoves(gameState, selectedSquare).find(
          m => m.to.x === pos.x && m.to.y === pos.y
        );
        if (move) {
          executeMove(move);
          return;
        }
      }
    }

    if (piece && piece.side === 'white') {
      setSelectedSquare(pos);
      const moves = getValidMoves(gameState, pos);
      setValidMoves(moves.map(m => m.to));
    } else {
      setSelectedSquare(null);
      setValidMoves([]);
    }
  }, [gameState, selectedSquare, validMoves, isThinking]);

  const executeMove = useCallback(async (move: any) => {
    const newBoard = applyMove(gameState.board, move);
    const moveStr = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
    const newHistory = [...moveHistory, moveStr];

    const newState: GameState = {
      ...gameState,
      board: newBoard,
      turn: 'black',
      moveHistory: [...gameState.moveHistory, move],
    };

    setGameState(newState);
    setSelectedSquare(null);
    setValidMoves([]);
    setMoveHistory(newHistory);

    if (isCheckmate(newState, 'black')) {
      setGameStatus('¡Jaque mate!');
      return;
    }
    if (isStalemate(newState, 'black')) {
      setGameStatus('¡Empate por ahogado!');
      return;
    }
    if (isInCheck(newState.board, 'black')) {
      setGameStatus('¡Jaque! IA pensando...');
    } else {
      setGameStatus('IA pensando...');
    }

    setIsThinking(true);

    setTimeout(() => {
      const aiMove = getBestMove(newState, 'black', 3);
      if (aiMove) {
        const aiBoard = applyMove(newState.board, aiMove);
        const aiMoveStr = `${toAlgebraic(aiMove.from)}${toAlgebraic(aiMove.to)}`;
        const aiHistory = [...newHistory, aiMoveStr];

        const aiState: GameState = {
          ...newState,
          board: aiBoard,
          turn: 'white',
          moveHistory: [...newState.moveHistory, aiMove],
        };

        setGameState(aiState);
        setMoveHistory(aiHistory);

        if (isCheckmate(aiState, 'white')) {
          setGameStatus('¡Jaque mate!');
        } else if (isStalemate(aiState, 'white')) {
          setGameStatus('¡Empate por ahogado!');
        } else if (isInCheck(aiState.board, 'white')) {
          setGameStatus('¡Jaque! Tu turno');
        } else {
          setGameStatus('Tu turno');
        }
      }
      setIsThinking(false);
    }, 100);
  }, [gameState, moveHistory]);

  const handleNewGame = useCallback(() => {
    setGameState(createInitialState());
    setSelectedSquare(null);
    setValidMoves([]);
    setIsThinking(false);
    setGameStatus('Tu turno');
    setMoveHistory([]);
  }, []);

  const handleUndo = useCallback(() => {
    if (gameState.moveHistory.length < 2 || isThinking) return;

    const newHistory = gameState.moveHistory.slice(0, -2);
    let state = createInitialState();
    for (const move of newHistory) {
      const newBoard = applyMove(state.board, move);
      state = {
        ...state,
        board: newBoard,
        turn: state.turn === 'white' ? 'black' : 'white',
        moveHistory: [...state.moveHistory, move],
      };
    }

    setGameState(state);
    setSelectedSquare(null);
    setValidMoves([]);
    setMoveHistory(newHistory.map(m => `${toAlgebraic(m.from)}${toAlgebraic(m.to)}`));
    setGameStatus('Tu turno');
  }, [gameState, isThinking]);

  return { canvasRef, gameStatus, isThinking, moveHistory, gameState, handleNewGame, handleUndo };
}
