'use client';

import { DIFFICULTY_LEVELS } from '@/components/useChess3D';

const STORAGE_KEY = 'chess-learning';

interface LearningData {
  consecutiveWins: number;
  consecutiveLosses: number;
  totalGames: number;
  currentDifficulty: number;
  history: { result: 'win' | 'loss' | 'draw'; difficulty: number; timestamp: number }[];
}

function loadLearning(): LearningData {
  if (typeof window === 'undefined') {
    return { consecutiveWins: 0, consecutiveLosses: 0, totalGames: 0, currentDifficulty: 3, history: [] };
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { consecutiveWins: 0, consecutiveLosses: 0, totalGames: 0, currentDifficulty: 3, history: [] };
  }
  try {
    return JSON.parse(raw);
  } catch {
    return { consecutiveWins: 0, consecutiveLosses: 0, totalGames: 0, currentDifficulty: 3, history: [] };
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
 * Record a game result and return the new difficulty level.
 * The AI "learns" by increasing difficulty after player wins.
 */
export function recordGameResult(
  result: 'win' | 'loss' | 'draw',
  currentDifficulty: number
): number {
  const data = loadLearning();
  data.totalGames++;
  data.currentDifficulty = currentDifficulty;

  // Record in history
  data.history.push({
    result,
    difficulty: currentDifficulty,
    timestamp: Date.now(),
  });

  // Update consecutive counters
  if (result === 'win') {
    data.consecutiveWins++;
    data.consecutiveLosses = 0;
  } else if (result === 'loss') {
    data.consecutiveLosses++;
    data.consecutiveWins = 0;
  } else {
    // Draw resets both
    data.consecutiveWins = 0;
    data.consecutiveLosses = 0;
  }

  // Auto-adjust difficulty based on performance
  // Use a single adjustment method to prevent double-jumping
  let newDifficulty = currentDifficulty;

  // Check win rate in last 10 games for smarter adjustment (preferred method)
  const recentGames = data.history.slice(-10);
  if (recentGames.length >= 8) {
    const recentWins = recentGames.filter(g => g.result === 'win').length;
    const winRate = recentWins / recentGames.length;

    if (winRate > 0.7) {
      // Dominating — increase difficulty
      newDifficulty = Math.min(currentDifficulty + 1, DIFFICULTY_LEVELS.length - 1);
      data.consecutiveWins = 0;
      data.consecutiveLosses = 0;
    } else if (winRate < 0.3) {
      // Struggling — decrease difficulty
      newDifficulty = Math.max(currentDifficulty - 1, 0);
      data.consecutiveWins = 0;
      data.consecutiveLosses = 0;
    }
  } else if (data.consecutiveWins >= 3) {
    // Fewer than 8 games but on a hot streak — increase
    newDifficulty = Math.min(currentDifficulty + 1, DIFFICULTY_LEVELS.length - 1);
    data.consecutiveWins = 0;
  } else if (data.consecutiveLosses >= 3) {
    // Fewer than 8 games but struggling — decrease
    newDifficulty = Math.max(currentDifficulty - 1, 0);
    data.consecutiveLosses = 0;
  }

  data.currentDifficulty = newDifficulty;
  saveLearning(data);
  return newDifficulty;
}

/**
 * Get the AI's current "skill level" based on learning data.
 * Returns a multiplier that affects evaluation weights.
 */
export function getAISkillMultiplier(): number {
  const data = loadLearning();
  const totalGames = data.totalGames;

  // Calculate base skill from experience
  let baseMultiplier = 1.0;
  if (totalGames >= 100) baseMultiplier = 1.25;
  else if (totalGames >= 50) baseMultiplier = 1.2;
  else if (totalGames >= 20) baseMultiplier = 1.15;
  else if (totalGames >= 10) baseMultiplier = 1.1;
  else if (totalGames >= 5) baseMultiplier = 1.05;

  // Adjust based on recent performance (last 5 games)
  const recentGames = data.history.slice(-5);
  if (recentGames.length >= 3) {
    const recentWins = recentGames.filter(g => g.result === 'win').length;
    const recentWinRate = recentWins / recentGames.length;

    // If player is struggling (< 40% win rate), reduce skill
    if (recentWinRate < 0.4) {
      baseMultiplier = Math.max(1.0, baseMultiplier - 0.05);
    }
    // If player is dominating (> 80% win rate), increase skill
    else if (recentWinRate > 0.8) {
      baseMultiplier = Math.min(1.25, baseMultiplier + 0.05);
    }
  }

  return baseMultiplier;
}

/**
 * Get learning statistics for display.
 */
export function getLearningStats(): {
  totalGames: number;
  consecutiveWins: number;
  consecutiveLosses: number;
  winRate: number;
  currentDifficulty: number;
} {
  const data = loadLearning();
  const recentGames = data.history.slice(-20);
  const wins = recentGames.filter(g => g.result === 'win').length;
  const winRate = recentGames.length > 0 ? wins / recentGames.length : 0;

  return {
    totalGames: data.totalGames,
    consecutiveWins: data.consecutiveWins,
    consecutiveLosses: data.consecutiveLosses,
    winRate,
    currentDifficulty: data.currentDifficulty,
  };
}
