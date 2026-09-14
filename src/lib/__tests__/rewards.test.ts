import { recordWin, isUnlocked, getNextReward, equipReward, getEquippedSkin, getWins, ALL_REWARDS } from '../rewards';

const STORAGE_KEY = 'chess-rewards';

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
}

describe('rewards', () => {
  beforeEach(() => {
    clearStorage();
  });

  describe('recordWin', () => {
    it('increments win count', () => {
      recordWin(3);
      expect(getWins()).toBe(1);
    });

    it('unlocks Emerald Realm after 1 win', () => {
      const unlocks = recordWin(0);
      expect(unlocks).toContain('board-emerald');
      expect(isUnlocked('board-emerald')).toBe(true);
    });

    it('unlocks Sterling Silver after 3 wins', () => {
      recordWin(3);
      recordWin(3);
      const unlocks = recordWin(3);
      expect(unlocks).toContain('pieces-silver');
    });

    it('does not unlock reward when difficulty too low', () => {
      // Royal Blue requires minDifficulty 3
      for (let i = 0; i < 5; i++) recordWin(0);
      expect(isUnlocked('board-royal-blue')).toBe(false);
    });

    it('unlocks reward when difficulty meets requirement', () => {
      for (let i = 0; i < 5; i++) recordWin(3);
      expect(isUnlocked('board-royal-blue')).toBe(true);
    });

    it('does not unlock same reward twice', () => {
      recordWin(0); // unlocks board-emerald
      const second = recordWin(0);
      expect(second).not.toContain('board-emerald');
    });
  });

  describe('isUnlocked', () => {
    it('returns false for unreward', () => {
      expect(isUnlocked('board-emerald')).toBe(false);
    });

    it('returns true after unlock', () => {
      recordWin(0);
      expect(isUnlocked('board-emerald')).toBe(true);
    });
  });

  describe('getNextReward', () => {
    it('returns Emerald Realm as first reward', () => {
      const next = getNextReward();
      expect(next).not.toBeNull();
      expect(next!.id).toBe('board-emerald');
    });

    it('returns next locked reward', () => {
      recordWin(0); // unlock board-emerald
      const next = getNextReward();
      expect(next).not.toBeNull();
      expect(next!.id).not.toBe('board-emerald');
    });

    it('returns null when all unlocked', () => {
      for (const reward of ALL_REWARDS) {
        // Unlock with high wins and difficulty
        for (let i = 0; i < reward.unlockCondition.wins; i++) {
          recordWin(10);
        }
      }
      // Run recordWin once more to ensure all are unlocked
      for (let i = 0; i < 50; i++) recordWin(10);
      expect(getNextReward()).toBeNull();
    });
  });

  describe('equipReward', () => {
    it('equips unlocked board reward', () => {
      recordWin(0); // unlock board-emerald
      equipReward('board-emerald');
      const skin = getEquippedSkin('board');
      expect(skin).not.toBeNull();
      expect(skin!.id).toBe('board-emerald');
    });

    it('unequips board reward on second call', () => {
      recordWin(0);
      equipReward('board-emerald');
      equipReward('board-emerald');
      const skin = getEquippedSkin('board');
      expect(skin).toBeNull();
    });

    it('does not equip locked reward', () => {
      equipReward('board-emerald');
      const skin = getEquippedSkin('board');
      expect(skin).toBeNull();
    });

    it('equips unlocked piece reward', () => {
      recordWin(3);
      recordWin(3);
      recordWin(3); // 3 wins, unlock pieces-silver
      equipReward('pieces-silver');
      const skin = getEquippedSkin('pieces');
      expect(skin).not.toBeNull();
      expect(skin!.id).toBe('pieces-silver');
    });
  });

  describe('getEquippedSkin', () => {
    it('returns null when nothing equipped', () => {
      expect(getEquippedSkin('board')).toBeNull();
      expect(getEquippedSkin('pieces')).toBeNull();
    });

    it('returns equipped board accent for both types', () => {
      // accent-neon-cyber requires 30 wins + minDifficulty 6
      for (let i = 0; i < 35; i++) recordWin(6);
      equipReward('accent-neon-cyber');
      const boardSkin = getEquippedSkin('board');
      expect(boardSkin).not.toBeNull();
      expect(boardSkin!.id).toBe('accent-neon-cyber');
    });
  });
});
