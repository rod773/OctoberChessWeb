'use client';

import { useState, useCallback, useRef } from 'react';
import { GameState, Position, Move } from '@/lib/chess';
import { createInitialState, getPiece, getValidMoves, applyMoveToState, isInCheck, isCheckmate, isStalemate, toAlgebraic } from '@/lib/engine';
import { getBestMoveAsync } from '@/lib/aiWorkerClient';

export default function useChess() {
  const [gameState, setGameState] = useState<GameState>(createInitialState());
  const [selectedSquare, setSelectedSquare] = useState<Position | null>(null);
  const [validMoves, setValidMoves] = useState<Position[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [gameStatus, setGameStatus] = useState<string>('Your turn');
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const thinkingRef = useRef(false);

  const doAiMove = useCallback(async (currentState: GameState, currentHistory: string[]) => {
    thinkingRef.current = true;
    setIsThinking(true);
    setGameStatus('AI thinking...');

    const aiMove = await getBestMoveAsync(currentState, 'black', 3);
    if (aiMove) {
      const aiState = applyMoveToState(currentState, aiMove);
      const aiMoveStr = `${toAlgebraic(aiMove.from)}${toAlgebraic(aiMove.to)}`;
      const aiHistory = [...currentHistory, aiMoveStr];

      setGameState(aiState);
      setMoveHistory(aiHistory);

      let status = 'Your turn';
      if (isCheckmate(aiState, 'white')) {
        status = 'Checkmate - AI wins!';
      } else if (isStalemate(aiState, 'white')) {
        status = 'Draw by stalemate';
      } else if (isInCheck(aiState, 'white')) {
        status = 'Check! Your turn';
      }
      setGameStatus(status);
    } else {
      setGameStatus('Draw - no moves available');
    }
    thinkingRef.current = false;
    setIsThinking(false);
  }, []);

  const executeMove = useCallback((move: Move) => {
    const newState = applyMoveToState(gameState, move);
    const moveStr = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
    const newHistory = [...moveHistory, moveStr];

    setGameState(newState);
    setSelectedSquare(null);
    setValidMoves([]);
    setMoveHistory(newHistory);

    if (isCheckmate(newState, 'black')) {
      setGameStatus('Congratulations! You win by checkmate!');
      return;
    }
    if (isStalemate(newState, 'black')) {
      setGameStatus('Draw by stalemate');
      return;
    }
    if (isInCheck(newState, 'black')) {
      setGameStatus('Check! AI thinking...');
    } else {
      setGameStatus('AI thinking...');
    }

    doAiMove(newState, newHistory);
  }, [gameState, moveHistory, doAiMove]);

  const handleSquareClick = useCallback((pos: Position) => {
    if (thinkingRef.current) return;
    if (gameState.turn !== 'white') return;

    const piece = getPiece(gameState.board, pos);

    if (selectedSquare) {
      const isValid = validMoves.some(m => m.x === pos.x && m.y === pos.y);
      if (isValid) {
        const moves = getValidMoves(gameState, selectedSquare).filter(
          m => m.to.x === pos.x && m.to.y === pos.y
        );
        const move = moves.find(m => m.promotion === 'queen') || moves[0];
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
  }, [gameState, selectedSquare, validMoves, executeMove]);

  const handleNewGame = useCallback(() => {
    const fresh = createInitialState();
    setGameState(fresh);
    setSelectedSquare(null);
    setValidMoves([]);
    setIsThinking(false);
    thinkingRef.current = false;
    setGameStatus('Your turn');
    setMoveHistory([]);
  }, []);

  const handleUndo = useCallback(() => {
    if (gameState.moveHistory.length < 2 || thinkingRef.current) return;

    const newHistory = gameState.moveHistory.slice(0, -2);
    let state = createInitialState();
    for (const move of newHistory) {
      state = applyMoveToState(state, move);
    }

    const historyStrings = newHistory.map(m => `${toAlgebraic(m.from)}${toAlgebraic(m.to)}`);
    setGameState(state);
    setSelectedSquare(null);
    setValidMoves([]);
    setMoveHistory(historyStrings);
    setGameStatus('Your turn');
  }, [gameState]);

  return {
    gameState,
    selectedSquare,
    validMoves,
    isThinking,
    gameStatus,
    moveHistory,
    handleSquareClick,
    handleNewGame,
    handleUndo,
  };
}
