'use client';

import React from 'react';
import useChess from './useChess';

const PIECE_UNICODE: Record<string, string> = {
  'king-white': '\u2654', 'queen-white': '\u2655', 'rook-white': '\u2656',
  'bishop-white': '\u2657', 'knight-white': '\u2658', 'pawn-white': '\u2659',
  'king-black': '\u265A', 'queen-black': '\u265B', 'rook-black': '\u265C',
  'bishop-black': '\u265D', 'knight-black': '\u265E', 'pawn-black': '\u265F',
};

export default function ChessScene() {
  const {
    gameState,
    selectedSquare,
    validMoves,
    isThinking,
    gameStatus,
    moveHistory,
    handleSquareClick,
    handleNewGame,
    handleUndo,
  } = useChess();

  const isSelected = (x: number, y: number) =>
    selectedSquare?.x === x && selectedSquare?.y === y;

  const isValidMove = (x: number, y: number) =>
    validMoves.some(m => m.x === x && m.y === y);

  const getCaptured = (x: number, y: number) => {
    const lastMove = gameState.moveHistory[gameState.moveHistory.length - 1];
    if (lastMove && lastMove.to.x === x && lastMove.to.y === y && lastMove.captured) {
      return true;
    }
    return false;
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 p-4 max-w-7xl mx-auto">
      <div className="flex-1 flex flex-col items-center">
        <div className="mb-2 text-sm text-gray-500 font-mono">
          {['a','b','c','d','e','f','g','h'].map(l => (
            <span key={l} className="inline-block w-[12.5%] text-center">{l}</span>
          ))}
        </div>

        <div className="border-2 border-amber-800 shadow-2xl">
          {[7, 6, 5, 4, 3, 2, 1, 0].map(row => (
            <div key={row} className="flex">
              <span className="w-6 flex items-center justify-center text-xs font-mono text-gray-500 bg-amber-100">
                {row + 1}
              </span>
              {[0, 1, 2, 3, 4, 5, 6, 7].map(col => {
                const piece = gameState.board[col][row];
                const isDark = (col + row) % 2 === 0;
                const selected = isSelected(col, row);
                const valid = isValidMove(col, row);

                return (
                  <button
                    key={`${col}-${row}`}
                    onClick={() => handleSquareClick({ x: col, y: row })}
                    className={`
                      w-[min(10vw,60px)] h-[min(10vw,60px)] flex items-center justify-center text-[min(8vw,42px)] relative cursor-pointer transition-colors
                      ${isDark ? 'bg-emerald-700' : 'bg-emerald-100'}
                      ${selected ? 'ring-4 ring-yellow-400 ring-inset' : ''}
                      ${valid && piece ? 'ring-4 ring-red-400 ring-inset' : ''}
                      ${valid && !piece ? 'after:content-[\"\"] after:absolute after:w-3 after:h-3 after:bg-green-500/60 after:rounded-full' : ''}
                    `}
                    disabled={isThinking || gameState.turn !== 'white'}
                  >
                    {piece && (
                      <span className={piece.side === 'white' ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]' : 'drop-shadow-[0_1px_1px_rgba(255,255,255,0.3)]'}>
                        {PIECE_UNICODE[`${piece.type}-${piece.side}`]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="flex">
            <span className="w-6" />
            {['a','b','c','d','e','f','g','h'].map(l => (
              <span key={l} className="w-[min(10vw,60px)] text-center text-xs font-mono text-gray-500 bg-amber-100 py-1">
                {l}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-4 text-center">
          <p className={`text-lg font-semibold ${
            gameStatus.includes('mate') ? 'text-red-600' :
            gameStatus.includes('Empate') ? 'text-gray-600' :
            gameStatus.includes('Jaque') ? 'text-yellow-600' :
            'text-amber-800'
          }`}>
            {isThinking && (
              <span className="inline-block animate-spin mr-2">&#8635;</span>
            )}
            {gameStatus}
          </p>
        </div>
      </div>

      <div className="w-full lg:w-72 space-y-4">
        <div className="bg-white rounded-lg shadow-md p-4">
          <h3 className="font-bold text-amber-800 mb-3">Controls</h3>
          <div className="flex gap-2">
            <button
              onClick={handleNewGame}
              className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-medium py-2 px-4 rounded transition-colors"
            >
              New Game
            </button>
            <button
              onClick={handleUndo}
              className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 font-medium py-2 px-4 rounded transition-colors disabled:opacity-50"
              disabled={gameState.moveHistory.length < 2 || isThinking}
            >
              Undo
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md p-4">
          <h3 className="font-bold text-amber-800 mb-2">Moves ({moveHistory.length})</h3>
          <div className="max-h-64 overflow-y-auto font-mono text-sm">
            {moveHistory.length === 0 ? (
              <p className="text-gray-400 text-center py-4">No moves yet</p>
            ) : (
              <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-0.5">
                {Array.from({ length: Math.ceil(moveHistory.length / 2) }, (_, i) => (
                  <React.Fragment key={i}>
                    <span className="text-gray-400">{i + 1}.</span>
                    <span className="text-amber-700">{moveHistory[i * 2] || ''}</span>
                    <span className="text-gray-600">{moveHistory[i * 2 + 1] || ''}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <ul className="text-sm text-amber-800 space-y-1">
            <li>Click a white piece to select it</li>
            <li>Green dots = valid moves</li>
            <li>Red ring = capture</li>
            <li>AI plays as black</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
