'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Plus, Crown, BookOpen, MousePointer2 } from 'lucide-react';
import useChess3D from './useChess3D';
import ChatPanel from './ChatPanel';
import WinMessage from './WinMessage';

export default function ChessScene3D() {
  const {
    canvasRef,
    gameStatus,
    isThinking,
    moveHistory,
    gameState,
    handleNewGame,
    handleUndo,
  } = useChess3D();

  return (
    <div className="max-w-7xl mx-auto px-4 pb-4">
      <div className="flex flex-col lg:flex-row gap-5">
        <div className="flex-1">
          <div className="relative rounded-xl overflow-hidden shadow-[0_0_60px_rgba(201,168,76,0.15)] border border-[#2a2215]">
            <canvas ref={canvasRef} className="w-full aspect-square block" />
            <div className="absolute inset-0 pointer-events-none rounded-xl border border-[#c9a84c]/10" />
          </div>

          <AnimatePresence mode="wait">
            <motion.p
              key={gameStatus}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.3 }}
              className={`text-center mt-3 text-sm font-medium tracking-wide ${
                gameStatus.includes('Congratulations') ? 'text-emerald-400' :
                gameStatus.includes('mate') ? 'text-red-400' :
                gameStatus.includes('Draw') ? 'text-gray-500' :
                gameStatus.includes('Check') ? 'text-[#d4a84c]' :
                'text-[#c9a84c]'
              }`}
            >
              {isThinking && (
                <span className="inline-block animate-spin mr-2 text-[#c9a84c]">&#8635;</span>
              )}
              {gameStatus}
            </motion.p>
          </AnimatePresence>
        </div>

        <div className="w-full lg:w-72 space-y-3">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="bg-[#111110] rounded-xl p-4 border border-[#1f1c15]"
          >
            <h3 className="flex items-center gap-2 font-semibold text-[#c9a84c] mb-3 text-sm uppercase tracking-wider">
              <Crown size={14} />
              Controls
            </h3>
            <div className="flex gap-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleNewGame}
                className="flex-1 flex items-center justify-center gap-2 bg-[#c9a84c] hover:bg-[#d4b35c] text-[#0a0a0a] font-semibold py-2.5 px-4 rounded-lg transition-colors text-sm"
              >
                <Plus size={14} />
                New Game
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleUndo}
                className="flex-1 flex items-center justify-center gap-2 bg-[#1a1812] hover:bg-[#252218] text-[#c9a84c] border border-[#2a2215] font-medium py-2.5 px-4 rounded-lg transition-colors text-sm disabled:opacity-40"
                disabled={gameState.moveHistory.length < 2 || isThinking}
              >
                <RotateCcw size={14} />
                Undo
              </motion.button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="bg-[#111110] rounded-xl p-4 border border-[#1f1c15]"
          >
            <h3 className="flex items-center gap-2 font-semibold text-[#c9a84c] mb-3 text-sm uppercase tracking-wider">
              <BookOpen size={14} />
              Moves ({moveHistory.length})
            </h3>
            <div className="max-h-64 overflow-y-auto font-mono text-xs">
              {moveHistory.length === 0 ? (
                <p className="text-[#5a4a2a] text-center py-6">No moves yet</p>
              ) : (
                <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1">
                  {Array.from({ length: Math.ceil(moveHistory.length / 2) }, (_, i) => (
                    <React.Fragment key={i}>
                      <span className="text-[#3a3220] tabular-nums">{i + 1}.</span>
                      <span className="text-[#c9a84c]">{moveHistory[i * 2]}</span>
                      <span className="text-[#7a6a40]">{moveHistory[i * 2 + 1] || ''}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="bg-[#0e0d0a] border border-[#1a1812] rounded-xl p-4"
          >
            <ul className="text-xs text-[#6a5a35] space-y-2">
              <li className="flex items-center gap-2">
                <MousePointer2 size={12} className="text-[#c9a84c]" />
                Click a gold piece to select
              </li>
              <li className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block" />
                Green markers = valid moves
              </li>
              <li className="flex items-center gap-2">
                <span className="text-[#c9a84c] text-[10px]">&#x21C4;</span>
                Drag to orbit the board
              </li>
              <li className="flex items-center gap-2">
                <span className="text-[#c9a84c] text-[10px]">&#x2195;</span>
                Scroll to zoom in/out
              </li>
            </ul>
          </motion.div>
        </div>
      </div>

      <div className="mt-4">
        <ChatPanel gameState={gameState} />
      </div>

      {gameStatus.includes('Congratulations') && <WinMessage />}
    </div>
  );
}
