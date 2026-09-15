'use client';

const STORAGE_KEY = 'chess-learning';

interface LearningData {
  totalGames: number;
  history: { result: 'win' | 'loss' | 'draw'; timestamp: number }[];
}

function loadLearning(): LearningData {
  if (typeof window === 'undefined') {
    return { totalGames: 0, history: [] };
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { totalGames: 0, history: [] };
  }
  try {
    return JSON.parse(raw);
  } catch {
    return { totalGames: 0, history: [] };
  }
}

function saveLearning(data: LearningData) {
  if (typeof window !== 'undefined') {
    // Keep only last 50 games in history
    if (data.history.length > 50) {
      data.history = data.history.slice(-50);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}

/**
 * Record a game result.
 */
export function recordGameResult(result: 'win' | 'loss' | 'draw'): void {
  const data = loadLearning();
  data.totalGames++;
  data.history.push({
    result,
    timestamp: Date.now(),
  });
  saveLearning(data);
}

/**
 * Get learning statistics for display.
 */
export function getLearningStats(): {
  totalGames: number;
  winRate: number;
} {
  const data = loadLearning();
  const recentGames = data.history.slice(-20);
  const wins = recentGames.filter(g => g.result === 'win').length;
  const winRate = recentGames.length > 0 ? wins / recentGames.length : 0;

  return {
    totalGames: data.totalGames,
    winRate,
  };
}
