import { recordGameResult, getAISkillMultiplier, getLearningStats } from '../learning';

const STORAGE_KEY = 'chess-learning';

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
}

// We need to mock DIFFICULTY_LEVELS from useChess3D
jest.mock('@/components/useChess3D', () => ({
  DIFFICULTY_LEVELS: Array.from({ length: 11 }, (_, i) => ({
    label: `Level ${i}`,
    depth: i + 4,
    timeLimit: (i + 1) * 2000,
  })),
}));

describe('learning', () => {
  beforeEach(() => {
    clearStorage();
  });

  describe('recordGameResult', () => {
    it('returns current difficulty for single win', () => {
      const result = recordGameResult('win', 5);
      expect(result).toBe(5);
    });

    it('returns current difficulty for single loss', () => {
      const result = recordGameResult('loss', 5);
      expect(result).toBe(5);
    });

    it('increases difficulty after 2 consecutive wins', () => {
      recordGameResult('win', 5);
      const result = recordGameResult('win', 5);
      expect(result).toBe(6);
    });

    it('does not exceed max difficulty', () => {
      recordGameResult('win', 10);
      const result = recordGameResult('win', 10);
      expect(result).toBe(10);
    });

    it('decreases difficulty after 3 consecutive losses', () => {
      recordGameResult('loss', 5);
      recordGameResult('loss', 5);
      const result = recordGameResult('loss', 5);
      expect(result).toBe(4);
    });

    it('does not go below 0 difficulty', () => {
      recordGameResult('loss', 0);
      recordGameResult('loss', 0);
      const result = recordGameResult('loss', 0);
      expect(result).toBe(0);
    });

    it('resets consecutive wins on draw', () => {
      recordGameResult('win', 5);
      recordGameResult('draw', 5);
      const result = recordGameResult('win', 5);
      expect(result).toBe(5);
    });

    it('resets consecutive losses on win', () => {
      recordGameResult('loss', 5);
      recordGameResult('loss', 5);
      recordGameResult('win', 5);
      recordGameResult('loss', 5);
      const result = recordGameResult('loss', 5);
      expect(result).toBe(5);
    });

    it('increments total games', () => {
      recordGameResult('win', 3);
      recordGameResult('loss', 3);
      recordGameResult('draw', 3);
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(3);
    });

    it('records history', () => {
      recordGameResult('win', 3);
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(1);
    });
  });

  describe('getAISkillMultiplier', () => {
    it('returns 1.0 for 0 games', () => {
      expect(getAISkillMultiplier()).toBe(1.0);
    });

    it('returns 1.0 for 4 games', () => {
      for (let i = 0; i < 4; i++) recordGameResult('win', 3);
      expect(getAISkillMultiplier()).toBe(1.0);
    });

    it('returns 1.05 for 5-9 games', () => {
      for (let i = 0; i < 5; i++) recordGameResult('win', 3);
      expect(getAISkillMultiplier()).toBe(1.05);
    });

    it('returns 1.1 for 10-19 games', () => {
      for (let i = 0; i < 10; i++) recordGameResult('win', 3);
      expect(getAISkillMultiplier()).toBe(1.1);
    });

    it('returns 1.15 for 20-49 games', () => {
      for (let i = 0; i < 20; i++) recordGameResult('win', 3);
      expect(getAISkillMultiplier()).toBe(1.15);
    });

    it('returns 1.2 for 50-99 games', () => {
      for (let i = 0; i < 50; i++) recordGameResult('win', 3);
      expect(getAISkillMultiplier()).toBe(1.2);
    });

    it('returns 1.25 for 100+ games', () => {
      for (let i = 0; i < 100; i++) recordGameResult('win', 3);
      expect(getAISkillMultiplier()).toBe(1.25);
    });
  });

  describe('getLearningStats', () => {
    it('returns default stats when empty', () => {
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(0);
      expect(stats.consecutiveWins).toBe(0);
      expect(stats.consecutiveLosses).toBe(0);
      expect(stats.winRate).toBe(0);
    });

    it('tracks win rate correctly', () => {
      recordGameResult('win', 3);
      recordGameResult('win', 3);
      recordGameResult('loss', 3);
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(3);
      expect(stats.winRate).toBeCloseTo(2 / 3);
    });
  });
});
