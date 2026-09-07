'use client';

import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';

export default function WinMessage() {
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
    >
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.5 }}
        className="relative mx-4"
      >
        {/* Glow effect */}
        <motion.div
          animate={{
            boxShadow: [
              '0 0 20px rgba(34, 197, 94, 0.3)',
              '0 0 60px rgba(34, 197, 94, 0.5)',
              '0 0 20px rgba(34, 197, 94, 0.3)',
            ],
          }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 rounded-2xl"
        />

        {/* Main card */}
        <div className="relative bg-gradient-to-br from-[#0f1a0a] to-[#1a2a10] border-2 border-emerald-500/50 rounded-2xl p-8 md:p-12 text-center shadow-2xl">
          {/* Trophy icon */}
          <motion.div
            initial={{ rotate: -20, scale: 0 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ delay: 0.4, type: 'spring', stiffness: 300 }}
            className="flex justify-center mb-6"
          >
            <div className="relative">
              <Trophy size={64} className="text-emerald-400" strokeWidth={1.5} />
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="absolute inset-0 blur-xl bg-emerald-500/30 rounded-full"
              />
            </div>
          </motion.div>

          {/* Main text */}
          <motion.h2
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="text-3xl md:text-5xl font-bold text-emerald-400 mb-4 tracking-tight"
            style={{
              textShadow: '0 0 30px rgba(34, 197, 94, 0.5)',
            }}
          >
            Congratulations!
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 }}
            className="text-lg md:text-xl text-emerald-300/80 font-medium"
          >
            You win by checkmate!
          </motion.p>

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
              className="absolute top-1/2 left-1/2 w-2 h-2 bg-emerald-400 rounded-full"
              style={{
                filter: 'blur(1px)',
              }}
            />
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
