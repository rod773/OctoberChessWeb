import { createInitialState, getPiece, applyMoveToState } from '../engine';
import type { GameState, Position } from '../chess';

describe('createInitialState', () => {
  let state: GameState;

  beforeEach(() => {
    state = createInitialState();
  });

  it('creates an 8x8 board', () => {
    expect(state.board.length).toBe(8);
    for (let x = 0; x < 8; x++) {
      expect(state.board[x].length).toBe(8);
    }
  });

  it('starts with white turn', () => {
    expect(state.turn).toBe('white');
  });

  it('has empty move history', () => {
    expect(state.moveHistory).toEqual([]);
  });

  it('has full castling rights', () => {
    expect(state.castlingRights).toEqual({
      whiteKingside: true,
      whiteQueenside: true,
      blackKingside: true,
      blackQueenside: true,
    });
  });

  it('has no en passant target', () => {
    expect(state.enPassantTarget).toBeNull();
  });

  it('places white pawns on row 1', () => {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][1];
      expect(piece).not.toBeNull();
      expect(piece!.type).toBe('pawn');
      expect(piece!.side).toBe('white');
    }
  });

  it('places black pawns on row 6', () => {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][6];
      expect(piece).not.toBeNull();
      expect(piece!.type).toBe('pawn');
      expect(piece!.side).toBe('black');
    }
  });

  it('places white back row correctly', () => {
    const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][0];
      expect(piece).not.toBeNull();
      expect(piece!.type).toBe(backRow[x]);
      expect(piece!.side).toBe('white');
    }
  });

  it('places black back row correctly', () => {
    const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][7];
      expect(piece).not.toBeNull();
      expect(piece!.type).toBe(backRow[x]);
      expect(piece!.side).toBe('black');
    }
  });

  it('has 32 pieces total', () => {
    let count = 0;
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        if (state.board[x][y]) count++;
      }
    }
    expect(count).toBe(32);
  });
});

describe('getPiece', () => {
  let state: GameState;

  beforeEach(() => {
    state = createInitialState();
  });

  it('returns piece at valid position', () => {
    const piece = getPiece(state.board, { x: 0, y: 0 });
    expect(piece).not.toBeNull();
    expect(piece!.type).toBe('rook');
    expect(piece!.side).toBe('white');
  });

  it('returns null for empty square', () => {
    const piece = getPiece(state.board, { x: 3, y: 3 });
    expect(piece).toBeNull();
  });

  it('returns null for out-of-bounds position', () => {
    expect(getPiece(state.board, { x: -1, y: 0 })).toBeNull();
    expect(getPiece(state.board, { x: 8, y: 0 })).toBeNull();
    expect(getPiece(state.board, { x: 0, y: -1 })).toBeNull();
    expect(getPiece(state.board, { x: 0, y: 8 })).toBeNull();
  });
});

describe('applyMoveToState', () => {
  let state: GameState;

  beforeEach(() => {
    state = createInitialState();
  });

  it('applies e2-e4 (pawn double move)', () => {
    const newState = applyMoveToState(state, {
      from: { x: 4, y: 1 },
      to: { x: 4, y: 3 },
    });
    expect(newState.board[4][1]).toBeNull();
    expect(newState.board[4][3]).not.toBeNull();
    expect(newState.board[4][3]!.type).toBe('pawn');
    expect(newState.board[4][3]!.side).toBe('white');
    expect(newState.turn).toBe('black');
  });

  it('clears en passant target when history empty', () => {
    const newState = applyMoveToState(state, {
      from: { x: 4, y: 1 },
      to: { x: 4, y: 3 },
    });
    expect(newState.enPassantTarget).toBeNull();
  });

  it('clears en passant target on non-pawn move', () => {
    const s1 = applyMoveToState(state, {
      from: { x: 4, y: 1 },
      to: { x: 4, y: 3 },
    });
    const s2 = applyMoveToState(s1, {
      from: { x: 6, y: 7 },
      to: { x: 5, y: 5 },
    });
    expect(s2.enPassantTarget).toBeNull();
  });

  it('adds move to history', () => {
    const move = { from: { x: 4, y: 1 }, to: { x: 4, y: 3 } };
    const newState = applyMoveToState(state, move);
    expect(newState.moveHistory.length).toBe(1);
    expect(newState.moveHistory[0]).toEqual(move);
  });

  it('switches turn after move', () => {
    const newState = applyMoveToState(state, {
      from: { x: 4, y: 1 },
      to: { x: 4, y: 3 },
    });
    expect(newState.turn).toBe('black');
  });
});
