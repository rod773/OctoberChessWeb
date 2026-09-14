import { toAlgebraic, fromAlgebraic } from '../engine';

describe('toAlgebraic', () => {
  it('converts (0,0) to a1', () => {
    expect(toAlgebraic({ x: 0, y: 0 })).toBe('a1');
  });

  it('converts (7,7) to h8', () => {
    expect(toAlgebraic({ x: 7, y: 7 })).toBe('h8');
  });

  it('converts (4,3) to e4', () => {
    expect(toAlgebraic({ x: 4, y: 3 })).toBe('e4');
  });

  it('converts (0,7) to a8', () => {
    expect(toAlgebraic({ x: 0, y: 7 })).toBe('a8');
  });

  it('converts (7,0) to h1', () => {
    expect(toAlgebraic({ x: 7, y: 0 })).toBe('h1');
  });
});

describe('fromAlgebraic', () => {
  it('converts a1 to (0,0)', () => {
    expect(fromAlgebraic('a1')).toEqual({ x: 0, y: 0 });
  });

  it('converts h8 to (7,7)', () => {
    expect(fromAlgebraic('h8')).toEqual({ x: 7, y: 7 });
  });

  it('converts e4 to (4,3)', () => {
    expect(fromAlgebraic('e4')).toEqual({ x: 4, y: 3 });
  });

  it('converts a8 to (0,7)', () => {
    expect(fromAlgebraic('a8')).toEqual({ x: 0, y: 7 });
  });

  it('converts h1 to (7,0)', () => {
    expect(fromAlgebraic('h1')).toEqual({ x: 7, y: 0 });
  });
});

describe('toAlgebraic / fromAlgebraic roundtrip', () => {
  const positions = [
    { x: 0, y: 0 },
    { x: 3, y: 4 },
    { x: 7, y: 7 },
    { x: 5, y: 2 },
  ];

  for (const pos of positions) {
    it(`roundtrips ${JSON.stringify(pos)}`, () => {
      const algebraic = toAlgebraic(pos);
      const back = fromAlgebraic(algebraic);
      expect(back).toEqual(pos);
    });
  }
});
