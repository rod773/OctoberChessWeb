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
  let newDifficulty = currentDifficulty;

  // After 2 consecutive wins, increase difficulty
  if (data.consecutiveWins >= 2) {
    newDifficulty = Math.min(currentDifficulty + 1, DIFFICULTY_LEVELS.length - 1);
    data.consecutiveWins = 0; // Reset counter after adjustment
  }

  // After 3 consecutive losses, decrease difficulty
  if (data.consecutiveLosses >= 3) {
    newDifficulty = Math.max(currentDifficulty - 1, 0);
    data.consecutiveLosses = 0; // Reset counter after adjustment
  }

  // Check win rate in last 10 games for smarter adjustment
  const recentGames = data.history.slice(-10);
  if (recentGames.length >= 5) {
    const recentWins = recentGames.filter(g => g.result === 'win').length;
    const winRate = recentWins / recentGames.length;

    // If winning > 70% of recent games, increase difficulty
    if (winRate > 0.7 && recentGames.length >= 8) {
      newDifficulty = Math.min(newDifficulty + 1, DIFFICULTY_LEVELS.length - 1);
    }
    // If winning < 30% of recent games, decrease difficulty
    else if (winRate < 0.3 && recentGames.length >= 8) {
      newDifficulty = Math.max(newDifficulty - 1, 0);
    }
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

  // Gradually increase skill based on total games played
  // This simulates the AI "learning" from experience
  if (totalGames < 5) return 1.0;
  if (totalGames < 10) return 1.05;
  if (totalGames < 20) return 1.1;
  if (totalGames < 50) return 1.15;
  if (totalGames < 100) return 1.2;
  return 1.25;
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
