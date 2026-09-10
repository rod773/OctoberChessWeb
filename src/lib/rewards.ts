'use client';

export interface Reward {
  id: string;
  name: string;
  description: string;
  type: 'board' | 'pieces' | 'boardAccent';
  unlockCondition: { wins: number; minDifficulty?: number };
  colors: {
    darkSquare?: number;
    lightSquare?: number;
    base?: number;
    border?: number;
    white?: number;
    black?: number;
  };
}

export const ALL_REWARDS: Reward[] = [
  // Board themes
  {
    id: 'board-emerald',
    name: 'Emerald Realm',
    description: 'Rich green board',
    type: 'board',
    unlockCondition: { wins: 1 },
    colors: { darkSquare: 0x0d5c2e, lightSquare: 0x4ade80, base: 0x064e20, border: 0x15803d },
  },
  {
    id: 'board-royal-blue',
    name: 'Royal Blue',
    description: 'Deep ocean board',
    type: 'board',
    unlockCondition: { wins: 5, minDifficulty: 3 },
    colors: { darkSquare: 0x1e3a5f, lightSquare: 0x7dd3fc, base: 0x0c1929, border: 0x2563eb },
  },
  {
    id: 'board-marble',
    name: 'Marble Palace',
    description: 'Elegant marble board',
    type: 'board',
    unlockCondition: { wins: 10 },
    colors: { darkSquare: 0x57534e, lightSquare: 0xfafaf9, base: 0x292524, border: 0xa8a29e },
  },
  {
    id: 'board-obsidian',
    name: 'Obsidian Night',
    description: 'Dark volcanic glass',
    type: 'board',
    unlockCondition: { wins: 20, minDifficulty: 4 },
    colors: { darkSquare: 0x1c1917, lightSquare: 0x44403c, base: 0x0c0a09, border: 0x78716c },
  },
  {
    id: 'board-crimson',
    name: 'Crimson Throne',
    description: 'Blood red board',
    type: 'board',
    unlockCondition: { wins: 30, minDifficulty: 5 },
    colors: { darkSquare: 0x7f1d1d, lightSquare: 0xfca5a5, base: 0x450a0a, border: 0xdc2626 },
  },
  // Piece skins
  {
    id: 'pieces-silver',
    name: 'Sterling Silver',
    description: 'Shiny silver pieces',
    type: 'pieces',
    unlockCondition: { wins: 3 },
    colors: { white: 0xc0c0c0, black: 0x1a1a2e },
  },
  {
    id: 'pieces-royal-purple',
    name: 'Royal Purple',
    description: 'Majestic purple pieces',
    type: 'pieces',
    unlockCondition: { wins: 8, minDifficulty: 4 },
    colors: { white: 0xb366ff, black: 0x2d1b4e },
  },
  {
    id: 'pieces-gold',
    name: 'Pure Gold',
    description: 'Solid gold pieces',
    type: 'pieces',
    unlockCondition: { wins: 15, minDifficulty: 4 },
    colors: { white: 0xffd700, black: 0x3d2b00 },
  },
  {
    id: 'pieces-neon',
    name: 'Neon Glow',
    description: 'Electric neon pieces',
    type: 'pieces',
    unlockCondition: { wins: 20, minDifficulty: 5 },
    colors: { white: 0x00ffcc, black: 0xff006e },
  },
  {
    id: 'pieces-ice',
    name: 'Frozen Ice',
    description: 'Crystalline ice pieces',
    type: 'pieces',
    unlockCondition: { wins: 25, minDifficulty: 5 },
    colors: { white: 0xbfdbfe, black: 0x1e3a5f },
  },
  // Board accent (combined board + pieces)
  {
    id: 'accent-neon-cyber',
    name: 'Cyber Neon',
    description: 'Full neon board & pieces',
    type: 'boardAccent',
    unlockCondition: { wins: 30, minDifficulty: 6 },
    colors: {
      darkSquare: 0x0a0a2e, lightSquare: 0x1a1a4e,
      base: 0x050520, border: 0x00ffcc,
      white: 0x00ffcc, black: 0xff006e,
    },
  },
];

const STORAGE_KEY = 'chess-rewards';

interface RewardsData {
  wins: number;
  maxDifficultyUsed: number;
  unlockedIds: string[];
  equippedBoard: string | null;
  equippedPieces: string | null;
  equippedBoardAccent: string | null;
}

function loadRewards(): RewardsData {
  if (typeof window === 'undefined') {
    return { wins: 0, maxDifficultyUsed: 0, unlockedIds: [], equippedBoard: null, equippedPieces: null, equippedBoardAccent: null };
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { wins: 0, maxDifficultyUsed: 0, unlockedIds: [], equippedBoard: null, equippedPieces: null, equippedBoardAccent: null };
  }
  try {
    return JSON.parse(raw);
  } catch {
    return { wins: 0, maxDifficultyUsed: 0, unlockedIds: [], equippedBoard: null, equippedPieces: null, equippedBoardAccent: null };
  }
}

function saveRewards(data: RewardsData) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}

export function getRewardsData(): RewardsData {
  return loadRewards();
}

export function getWins(): number {
  return loadRewards().wins;
}

export function recordWin(difficultyIndex: number): string[] {
  const data = loadRewards();
  data.wins += 1;
  if (difficultyIndex > data.maxDifficultyUsed) {
    data.maxDifficultyUsed = difficultyIndex;
  }

  const newUnlocks: string[] = [];
  for (const reward of ALL_REWARDS) {
    if (data.unlockedIds.includes(reward.id)) continue;
    const meetsWins = data.wins >= reward.unlockCondition.wins;
    const meetsDiff = !reward.unlockCondition.minDifficulty ||
      data.maxDifficultyUsed >= reward.unlockCondition.minDifficulty;
    if (meetsWins && meetsDiff) {
      data.unlockedIds.push(reward.id);
      newUnlocks.push(reward.id);
    }
  }

  saveRewards(data);
  return newUnlocks;
}

export function equipReward(rewardId: string) {
  const data = loadRewards();
  const reward = ALL_REWARDS.find(r => r.id === rewardId);
  if (!reward || !data.unlockedIds.includes(rewardId)) return;

  if (reward.type === 'board') {
    data.equippedBoard = data.equippedBoard === rewardId ? null : rewardId;
  } else if (reward.type === 'pieces') {
    data.equippedPieces = data.equippedPieces === rewardId ? null : rewardId;
  } else if (reward.type === 'boardAccent') {
    data.equippedBoardAccent = data.equippedBoardAccent === rewardId ? null : rewardId;
  }

  saveRewards(data);
}

export function getEquippedSkin(type: 'board' | 'pieces'): Reward | null {
  const data = loadRewards();
  let id: string | null = null;
  if (type === 'board') {
    id = data.equippedBoardAccent || data.equippedBoard;
  } else {
    id = data.equippedBoardAccent || data.equippedPieces;
  }
  if (!id) return null;
  return ALL_REWARDS.find(r => r.id === id) || null;
}

export function isUnlocked(rewardId: string): boolean {
  return loadRewards().unlockedIds.includes(rewardId);
}

export function getNextReward(): Reward | null {
  const data = loadRewards();
  for (const reward of ALL_REWARDS) {
    if (data.unlockedIds.includes(reward.id)) continue;
    return reward;
  }
  return null;
}
