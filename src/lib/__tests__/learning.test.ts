import { recordGameResult, getLearningStats } from '../learning';

const STORAGE_KEY = 'chess-learning';

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
}

describe('learning', () => {
  beforeEach(() => {
    clearStorage();
  });

  describe('recordGameResult', () => {
    it('records a win', () => {
      recordGameResult('win');
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(1);
    });

    it('records a loss', () => {
      recordGameResult('loss');
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(1);
    });

    it('records a draw', () => {
      recordGameResult('draw');
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(1);
    });

    it('increments total games', () => {
      recordGameResult('win');
      recordGameResult('loss');
      recordGameResult('draw');
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(3);
    });
  });

  describe('getLearningStats', () => {
    it('returns default stats when empty', () => {
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(0);
      expect(stats.winRate).toBe(0);
    });

    it('tracks win rate correctly', () => {
      recordGameResult('win');
      recordGameResult('win');
      recordGameResult('loss');
      const stats = getLearningStats();
      expect(stats.totalGames).toBe(3);
      expect(stats.winRate).toBeCloseTo(2 / 3);
    });
  });
});
