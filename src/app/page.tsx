'use client';

import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';

const ChessScene3D = dynamic(() => import('@/components/ChessScene3D'), { ssr: false });

export default function Home() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] flex flex-col">
      <motion.header
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="text-center py-6"
      >
        <h1 className="text-4xl font-bold text-[#c9a84c] mb-1 tracking-wide">
          October Chess
        </h1>
        <p className="text-[#8b7340] text-sm tracking-widest uppercase">
          3D Chess with AI
        </p>
      </motion.header>

      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.2, ease: 'easeOut' }}
        className="flex-1"
      >
        <ChessScene3D />
      </motion.div>

      <footer className="text-center py-3 text-[#5a4a2a] text-xs">
        <p>Inspired by OctoberChess &middot; Babylon.js</p>
      </footer>
    </div>
  );
}
