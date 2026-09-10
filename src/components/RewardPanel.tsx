'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Lock, Check, ChevronDown, ChevronUp, Palette, Crown } from 'lucide-react';
import {
  ALL_REWARDS, getRewardsData, equipReward, isUnlocked, getNextReward, type Reward,
} from '@/lib/rewards';

function RewardCard({ reward, unlocked, equipped, onEquip }: {
  reward: Reward;
  unlocked: boolean;
  equipped: boolean;
  onEquip: () => void;
}) {
  const colorPreview = reward.type === 'pieces'
    ? `bg-[${reward.colors.white ? '#' + reward.colors.white.toString(16).padStart(6, '0') : '#ccc'}]`
    : '';

  return (
    <motion.button
      whileHover={unlocked ? { scale: 1.03 } : {}}
      whileTap={unlocked ? { scale: 0.97 } : {}}
      onClick={unlocked ? onEquip : undefined}
      className={`relative w-full text-left rounded-lg p-3 border transition-all ${
        equipped
          ? 'border-[#c9a84c] bg-[#1a1812] shadow-[0_0_15px_rgba(201,168,76,0.2)]'
          : unlocked
            ? 'border-[#2a2215] bg-[#111110] hover:border-[#c9a84c]/40'
            : 'border-[#1a1812] bg-[#0a0a08] opacity-50 cursor-default'
      }`}
    >
      <div className="flex items-center gap-3">
        {/* Color swatch */}
        <div className="flex-shrink-0 w-8 h-8 rounded-md overflow-hidden border border-[#2a2215]">
          {reward.type === 'board' || reward.type === 'boardAccent' ? (
            <div className="w-full h-full grid grid-cols-2 grid-rows-2">
              <div style={{ backgroundColor: '#' + (reward.colors.darkSquare || 0).toString(16).padStart(6, '0') }} />
              <div style={{ backgroundColor: '#' + (reward.colors.lightSquare || 0).toString(16).padStart(6, '0') }} />
              <div style={{ backgroundColor: '#' + (reward.colors.base || 0).toString(16).padStart(6, '0') }} />
              <div style={{ backgroundColor: '#' + (reward.colors.border || 0).toString(16).padStart(6, '0') }} />
            </div>
          ) : (
            <div className="w-full h-full flex">
              <div className="flex-1" style={{ backgroundColor: '#' + (reward.colors.white || 0xc9943e).toString(16).padStart(6, '0') }} />
              <div className="flex-1" style={{ backgroundColor: '#' + (reward.colors.black || 0x2a2a2a).toString(16).padStart(6, '0') }} />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={`text-xs font-semibold truncate ${unlocked ? 'text-[#c9a84c]' : 'text-[#5a4a2a]'}`}>
              {reward.name}
            </span>
            {equipped && <Check size={10} className="text-emerald-400 flex-shrink-0" />}
          </div>
          <span className={`text-[10px] ${unlocked ? 'text-[#7a6a40]' : 'text-[#3a3220]'}`}>
            {reward.description}
          </span>
        </div>

        {!unlocked && <Lock size={12} className="text-[#3a3220] flex-shrink-0" />}
      </div>
    </motion.button>
  );
}

export default function RewardPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const data = getRewardsData();
  const nextReward = getNextReward();

  const boardRewards = ALL_REWARDS.filter(r => r.type === 'board');
  const pieceRewards = ALL_REWARDS.filter(r => r.type === 'pieces');
  const accentRewards = ALL_REWARDS.filter(r => r.type === 'boardAccent');

  const handleEquip = (rewardId: string) => {
    equipReward(rewardId);
    setRefreshKey(k => k + 1);
  };

  const progressPercent = nextReward
    ? Math.min(100, (data.wins / nextReward.unlockCondition.wins) * 100)
    : 100;

  return (
    <div key={refreshKey}>
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.55 }}
        className="bg-[#111110] rounded-xl border border-[#1f1c15] overflow-hidden"
      >
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-full flex items-center justify-between p-4 text-left"
        >
          <h3 className="flex items-center gap-2 font-semibold text-[#c9a84c] text-sm uppercase tracking-wider">
            <Trophy size={14} />
            Rewards ({data.wins} wins)
          </h3>
          {isOpen ? <ChevronUp size={14} className="text-[#7a6a40]" /> : <ChevronDown size={14} className="text-[#7a6a40]" />}
        </button>

        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 space-y-4">
                {/* Progress bar */}
                {nextReward && (
                  <div>
                    <div className="flex justify-between text-[10px] mb-1">
                      <span className="text-[#7a6a40]">Next: {nextReward.name}</span>
                      <span className="text-[#c9a84c]">{data.wins}/{nextReward.unlockCondition.wins} wins</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#1a1812] rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progressPercent}%` }}
                        className="h-full bg-gradient-to-r from-[#c9a84c] to-[#e8c84c] rounded-full"
                      />
                    </div>
                  </div>
                )}

                {/* Board Themes */}
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Palette size={10} className="text-[#7a6a40]" />
                    <span className="text-[10px] text-[#5a4a2a] uppercase tracking-wider font-medium">Board Themes</span>
                  </div>
                  <div className="space-y-1.5">
                    {boardRewards.map(r => (
                      <RewardCard
                        key={r.id}
                        reward={r}
                        unlocked={isUnlocked(r.id)}
                        equipped={(data.equippedBoardAccent || data.equippedBoard) === r.id}
                        onEquip={() => handleEquip(r.id)}
                      />
                    ))}
                  </div>
                </div>

                {/* Piece Skins */}
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Crown size={10} className="text-[#7a6a40]" />
                    <span className="text-[10px] text-[#5a4a2a] uppercase tracking-wider font-medium">Piece Skins</span>
                  </div>
                  <div className="space-y-1.5">
                    {pieceRewards.map(r => (
                      <RewardCard
                        key={r.id}
                        reward={r}
                        unlocked={isUnlocked(r.id)}
                        equipped={(data.equippedBoardAccent || data.equippedPieces) === r.id}
                        onEquip={() => handleEquip(r.id)}
                      />
                    ))}
                  </div>
                </div>

                {/* Premium Combos */}
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Trophy size={10} className="text-[#7a6a40]" />
                    <span className="text-[10px] text-[#5a4a2a] uppercase tracking-wider font-medium">Premium Combos</span>
                  </div>
                  <div className="space-y-1.5">
                    {accentRewards.map(r => (
                      <RewardCard
                        key={r.id}
                        reward={r}
                        unlocked={isUnlocked(r.id)}
                        equipped={data.equippedBoardAccent === r.id}
                        onEquip={() => handleEquip(r.id)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
