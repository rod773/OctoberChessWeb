'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Plus, Crown, BookOpen, MousePointer2, Cog, Timer, Trophy } from 'lucide-react';
import useChess3D from './useChess3D';
import useGameTimer, { TIME_CONTROLS } from './useGameTimer';
import ChatPanel from './ChatPanel';
import WinMessage from './WinMessage';
import RewardPanel from './RewardPanel';

function TimerDisplay({
  whiteTime, blackTime, isTimerRunning, timerExpiredSide, isWarning, isCritical, formatTime, activeSide,
}: {
  whiteTime: number;
  blackTime: number;
  isTimerRunning: boolean;
  timerExpiredSide: 'white' | 'black' | null;
  isWarning: (side: 'white' | 'black') => boolean;
  isCritical: (side: 'white' | 'black') => boolean;
  formatTime: (s: number) => string;
  activeSide: 'white' | 'black' | null;
}) {
  const isNoClock = TIME_CONTROLS[TIME_CONTROLS.length - 1].initialTime === 0 &&
    whiteTime === 0 && blackTime === 0;

  if (isNoClock) return null;

  const TimerBlock = ({ side }: { side: 'white' | 'black' }) => {
    const time = side === 'white' ? whiteTime : blackTime;
    const isActive = activeSide === side && isTimerRunning;
    const expired = timerExpiredSide === side;
    const warning = isWarning(side);
    const critical = isCritical(side);

    return (
      <div className={`flex items-center gap-3 px-4 py-2.5 rounded-lg border transition-all ${
        expired
          ? 'border-red-500/60 bg-red-900/20'
          : isActive
            ? 'border-[#c9a84c]/40 bg-[#1a1812]'
            : 'border-[#1f1c15] bg-[#111110]'
      }`}>
        <div className={`w-3 h-3 rounded-full ${
          expired ? 'bg-red-500' :
          isActive ? 'bg-[#c9a84c] animate-pulse' : 'bg-[#3a3220]'
        }`} />
        <span className={`text-[10px] uppercase tracking-wider font-medium ${
          side === 'white' ? 'text-[#c9a84c]' : 'text-[#7a6a40]'
        }`}>
          {side === 'white' ? 'White' : 'Black'}
        </span>
        <span className={`font-mono text-lg font-bold tabular-nums ${
          expired ? 'text-red-400' :
          critical ? 'text-red-400 animate-pulse' :
          warning ? 'text-yellow-400' :
          isActive ? 'text-[#c9a84c]' : 'text-[#7a6a40]'
        }`}>
          {formatTime(time)}
        </span>
        {expired && (
          <span className="text-red-400 text-[10px] font-medium">TIME</span>
        )}
      </div>
    );
  };

  return (
    <div className="flex items-center justify-between gap-4 mb-3">
      <TimerBlock side="black" />
      <TimerBlock side="white" />
    </div>
  );
}

export default function ChessScene3D() {
  const timerHook = useGameTimer();
  const {
    canvasRef,
    gameStatus,
    isThinking,
    moveHistory,
    gameState,
    handleNewGame,
    handleUndo,
    depth,
    setDepth,
    movetime,
    setMovetime,
    gameMode,
    setGameMode,
    newlyUnlocked,
    clearNewlyUnlocked,
    winDismissed,
    dismissWin,
  } = useChess3D(timerHook);

  const activeSide = isThinking ? 'black' : gameStatus === 'Your turn' ? 'white' : null;

  return (
    <div className="max-w-7xl mx-auto px-4 pb-4">
      <div className="flex flex-col lg:flex-row gap-5">
        <div className="flex-1">
          {/* Timer display */}
          <TimerDisplay
            whiteTime={timerHook.whiteTime}
            blackTime={timerHook.blackTime}
            isTimerRunning={timerHook.isTimerRunning}
            timerExpiredSide={timerHook.timerExpiredSide}
            isWarning={timerHook.isWarning}
            isCritical={timerHook.isCritical}
            formatTime={timerHook.formatTime}
            activeSide={activeSide}
          />

          <div className="relative rounded-xl overflow-hidden shadow-[0_0_60px_rgba(201,168,76,0.15)] border border-[#2a2215]">
            <canvas ref={canvasRef} className="w-full aspect-square block" style={{ touchAction: 'none' }} />
            <div className="absolute inset-0 pointer-events-none rounded-xl border border-[#c9a84c]/10" />
          </div>

          {/* Timer expired overlay */}
          <AnimatePresence>
            {timerHook.timerExpiredSide && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-xl"
                style={{ position: 'relative', marginTop: '-100%', marginBottom: '0' }}
              >
                <div className="bg-gradient-to-br from-[#1a0a0a] to-[#2a1010] border-2 border-red-500/50 rounded-xl p-6 text-center">
                  <Timer size={40} className="text-red-400 mx-auto mb-3" />
                  <p className="text-red-400 font-bold text-lg">
                    Time's up! {timerHook.timerExpiredSide === 'white' ? 'White' : 'Black'} loses!
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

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

          {/* Game Mode */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.35 }}
            className="bg-[#111110] rounded-xl p-4 border border-[#1f1c15]"
          >
            <h3 className="flex items-center gap-2 font-semibold text-[#c9a84c] mb-3 text-sm uppercase tracking-wider">
              <Crown size={14} />
              Game Mode
            </h3>
            <div className="flex gap-2">
              <button
                onClick={() => setGameMode('ai')}
                className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors ${
                  gameMode === 'ai'
                    ? 'bg-[#c9a84c] text-[#0a0a0a]'
                    : 'bg-[#1a1812] text-[#c9a84c] border border-[#2a2215]'
                }`}
              >
                vs AI
              </button>
              <button
                onClick={() => setGameMode('local')}
                className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors ${
                  gameMode === 'local'
                    ? 'bg-[#c9a84c] text-[#0a0a0a]'
                    : 'bg-[#1a1812] text-[#c9a84c] border border-[#2a2215]'
                }`}
              >
                Local
              </button>
            </div>
          </motion.div>

          {/* AI Settings */}
          {gameMode === 'ai' && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.4 }}
              className="bg-[#111110] rounded-xl p-4 border border-[#1f1c15]"
            >
              <h3 className="flex items-center gap-2 font-semibold text-[#c9a84c] mb-3 text-sm uppercase tracking-wider">
                <Cog size={14} />
                AI Settings
              </h3>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs text-[#7a6a40] mb-2">
                    <span>Depth</span>
                    <span className="text-[#c9a84c] font-mono">{depth} plies</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={depth}
                    onChange={(e) => setDepth(Number(e.target.value))}
                    className="w-full h-2 bg-[#1a1812] rounded-lg appearance-none cursor-pointer accent-[#c9a84c]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-[#7a6a40] mb-2">
                    <span>Move Time</span>
                    <span className="text-[#c9a84c] font-mono">{movetime}ms</span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={10000}
                    step={500}
                    value={movetime}
                    onChange={(e) => setMovetime(Number(e.target.value))}
                    className="w-full h-2 bg-[#1a1812] rounded-lg appearance-none cursor-pointer accent-[#c9a84c]"
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* Time Control */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="bg-[#111110] rounded-xl p-4 border border-[#1f1c15]"
          >
            <h3 className="flex items-center gap-2 font-semibold text-[#c9a84c] mb-3 text-sm uppercase tracking-wider">
              <Timer size={14} />
              Time Control
            </h3>
            <select
              value={timerHook.timeControlIndex}
              onChange={(e) => timerHook.setTimeControlIndex(Number(e.target.value))}
              className="w-full bg-[#1a1812] text-[#c9a84c] border border-[#2a2215] rounded-lg px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-[#c9a84c]/50 cursor-pointer appearance-none"
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23c9a84c' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 12px center',
              }}
            >
              {TIME_CONTROLS.map((tc, i) => (
                <option key={i} value={i} className="bg-[#1a1812] text-[#c9a84c]">
                  {tc.label}
                </option>
              ))}
            </select>
          </motion.div>

          {/* Moves */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.45 }}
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

          {/* Rewards Panel */}
          <RewardPanel />

          {/* Tips */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.6 }}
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
                <Trophy size={12} className="text-[#c9a84c]" />
                Win games to unlock rewards!
              </li>
              <li className="flex items-center gap-2">
                <Timer size={12} className="text-[#c9a84c]" />
                Time controls add pressure
              </li>
            </ul>
          </motion.div>
        </div>
      </div>

      <div className="mt-4">
        <ChatPanel gameState={gameState} />
      </div>

      {/* Win message with reward notification */}
      {!winDismissed && (gameStatus.includes('Congratulations') || gameStatus.includes('Draw') || timerHook.timerExpiredSide) && (
        <WinMessage
          isTimeout={!!timerHook.timerExpiredSide}
          isDraw={gameStatus.includes('Draw')}
          loser={timerHook.timerExpiredSide}
          newlyUnlocked={newlyUnlocked}
          onDismiss={() => { dismissWin(); clearNewlyUnlocked(); }}
        />
      )}
    </div>
  );
}
