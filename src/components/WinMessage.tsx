'use client';

import { motion } from 'framer-motion';
import { Trophy, Timer, Gift, Sparkles, Minus } from 'lucide-react';
import { ALL_REWARDS } from '@/lib/rewards';

interface WinMessageProps {
  isTimeout?: boolean;
  isDraw?: boolean;
  loser?: 'white' | 'black' | null;
  newlyUnlocked?: string[];
  onDismiss?: () => void;
}

export default function WinMessage({ isTimeout, isDraw, loser, newlyUnlocked = [], onDismiss }: WinMessageProps) {
  const unlockedRewards = newlyUnlocked
    .map(id => ALL_REWARDS.find(r => r.id === id))
    .filter(Boolean);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.5, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 200,
        damping: 15,
        duration: 0.8,
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onDismiss}
    >
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="relative mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Glow effect */}
        <motion.div
          animate={{
            boxShadow: isTimeout ? [
              '0 0 20px rgba(239, 68, 68, 0.3)',
              '0 0 60px rgba(239, 68, 68, 0.5)',
              '0 0 20px rgba(239, 68, 68, 0.3)',
            ] : isDraw ? [
              '0 0 20px rgba(156, 163, 175, 0.3)',
              '0 0 60px rgba(156, 163, 175, 0.5)',
              '0 0 20px rgba(156, 163, 175, 0.3)',
            ] : [
              '0 0 20px rgba(34, 197, 94, 0.3)',
              '0 0 60px rgba(34, 197, 94, 0.5)',
              '0 0 20px rgba(34, 197, 94, 0.3)',
            ],
          }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-2xl"
        />

        {/* Main card */}
        <div className={`relative bg-gradient-to-br ${
          isTimeout
            ? 'from-[#1a0a0a] to-[#2a1010] border-red-500/50'
            : isDraw
            ? 'from-[#111318] to-[#1a1c24] border-gray-500/50'
            : 'from-[#0f1a0a] to-[#1a2a10] border-emerald-500/50'
        } border-2 rounded-2xl p-8 md:p-12 text-center shadow-2xl min-w-[320px]`}>
          {/* Icon */}
          <motion.div
            initial={{ rotate: -20, scale: 0 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ delay: 0.4, type: 'spring', stiffness: 300 }}
            className="flex justify-center mb-6"
          >
            <div className="relative">
              {isTimeout ? (
                <Timer size={64} className="text-red-400" strokeWidth={1.5} />
              ) : isDraw ? (
                <Minus size={64} className="text-gray-400" strokeWidth={1.5} />
              ) : (
                <Trophy size={64} className="text-emerald-400" strokeWidth={1.5} />
              )}
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className={`absolute inset-0 blur-xl rounded-full ${
                  isTimeout ? 'bg-red-500/30' : isDraw ? 'bg-gray-500/30' : 'bg-emerald-500/30'
                }`}
              />
            </div>
          </motion.div>

          {/* Main text */}
          <motion.h2
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className={`text-3xl md:text-5xl font-bold mb-4 tracking-tight ${
              isTimeout ? 'text-red-400' : isDraw ? 'text-gray-400' : 'text-emerald-400'
            }`}
            style={{
              textShadow: isTimeout
                ? '0 0 30px rgba(239, 68, 68, 0.5)'
                : isDraw
                ? '0 0 30px rgba(156, 163, 175, 0.5)'
                : '0 0 30px rgba(34, 197, 94, 0.5)',
            }}
          >
            {isTimeout ? "Time's Up!" : isDraw ? 'Draw Game' : 'Congratulations!'}
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 }}
            className={`text-lg md:text-xl font-medium ${
              isTimeout ? 'text-red-300/80' : isDraw ? 'text-gray-300/80' : 'text-emerald-300/80'
            }`}
          >
            {isTimeout
              ? `${loser === 'white' ? 'White' : 'Black'} ran out of time!`
              : isDraw
              ? 'The game ended in a draw.'
              : 'You win by checkmate!'}
          </motion.p>

          {/* Reward unlocks */}
          {unlockedRewards.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.0 }}
              className="mt-6 space-y-2"
            >
              {unlockedRewards.map((reward, i) => (
                <motion.div
                  key={reward!.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 1.2 + i * 0.2 }}
                  className="flex items-center justify-center gap-2 bg-[#1a2a10]/80 border border-emerald-500/30 rounded-lg px-4 py-2"
                >
                  <Gift size={16} className="text-emerald-400" />
                  <span className="text-emerald-300 text-sm font-medium">
                    Unlocked: {reward!.name}
                  </span>
                  <Sparkles size={14} className="text-yellow-400" />
                </motion.div>
              ))}
            </motion.div>
          )}

          {/* Dismiss button */}
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.5 }}
            onClick={onDismiss}
            className={`mt-6 px-6 py-2 rounded-lg font-medium text-sm transition-colors ${
              isTimeout
                ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30'
                : isDraw
                ? 'bg-gray-500/20 hover:bg-gray-500/30 text-gray-300 border border-gray-500/30'
                : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {newlyUnlocked.length > 0 ? 'Claim Rewards' : 'Close'}
          </motion.button>

          {/* Decorative sparkles */}
          {[...Array(6)].map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0 }}
              animate={{
                opacity: [0, 1, 0],
                scale: [0, 1, 0],
                y: [0, -20 - i * 5],
                x: [(i % 2 === 0 ? -1 : 1) * (20 + i * 10)],
              }}
              transition={{
                delay: 1 + i * 0.15,
                duration: 1,
                ease: 'easeOut',
              }}
              className={`absolute top-1/2 left-1/2 w-2 h-2 rounded-full ${
                isTimeout ? 'bg-red-400' : isDraw ? 'bg-gray-400' : 'bg-emerald-400'
              }`}
              style={{ filter: 'blur(1px)' }}
            />
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
