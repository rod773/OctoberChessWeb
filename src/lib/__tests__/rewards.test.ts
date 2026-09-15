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
      recordWin();
      expect(getWins()).toBe(1);
    });

    it('unlocks Emerald Realm after 1 win', () => {
      const unlocks = recordWin();
      expect(unlocks).toContain('board-emerald');
      expect(isUnlocked('board-emerald')).toBe(true);
    });

    it('unlocks Sterling Silver after 3 wins', () => {
      recordWin();
      recordWin();
      const unlocks = recordWin();
      expect(unlocks).toContain('pieces-silver');
    });

    it('does not unlock same reward twice', () => {
      recordWin(); // unlocks board-emerald
      const second = recordWin();
      expect(second).not.toContain('board-emerald');
    });
  });

  describe('isUnlocked', () => {
    it('returns false for unreward', () => {
      expect(isUnlocked('board-emerald')).toBe(false);
    });

    it('returns true after unlock', () => {
      recordWin();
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
      recordWin(); // unlock board-emerald
      const next = getNextReward();
      expect(next).not.toBeNull();
      expect(next!.id).not.toBe('board-emerald');
    });

    it('returns null when all unlocked', () => {
      for (const reward of ALL_REWARDS) {
        // Unlock with high wins
        for (let i = 0; i < reward.unlockCondition.wins; i++) {
          recordWin();
        }
      }
      // Run recordWin once more to ensure all are unlocked
      for (let i = 0; i < 50; i++) recordWin();
      expect(getNextReward()).toBeNull();
    });
  });

  describe('equipReward', () => {
    it('equips unlocked board reward', () => {
      recordWin(); // unlock board-emerald
      equipReward('board-emerald');
      const skin = getEquippedSkin('board');
      expect(skin).not.toBeNull();
      expect(skin!.id).toBe('board-emerald');
    });

    it('unequips board reward on second call', () => {
      recordWin();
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
      recordWin();
      recordWin();
      recordWin(); // 3 wins, unlock pieces-silver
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
      // accent-neon-cyber requires 30 wins
      for (let i = 0; i < 35; i++) recordWin();
      equipReward('accent-neon-cyber');
      const boardSkin = getEquippedSkin('board');
      expect(boardSkin).not.toBeNull();
      expect(boardSkin!.id).toBe('accent-neon-cyber');
    });
  });
});
