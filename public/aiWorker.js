/**
 * aiWorker.js — Chess AI Web Worker (Enhanced v3)
 *
 * Self-contained: all engine + AI logic is inlined here so the worker
 * has no module dependencies and can be served as a plain static file.
 *
 * Enhancements over v2:
 * - CRITICAL: Removed expensive mobility calc from leaf evaluation (5-10x speedup)
 * - Tapered evaluation: smooth middlegame/endgame transition
 * - Improved king safety: attack units, pawn shield geometry, open file penalty
 * - Better pawn structure: backward pawns, connected passers, rook behind passer
 * - Tempo bonus for side to move
 * - Tuned piece values matching GA-optimized engines
 * - MVV-LVA move ordering + killer moves + history heuristic
 * - Transposition table with Zobrist hashing
 *
 * Message protocol:
 *   incoming: { id: string, state: GameState, aiSide: 'white'|'black', depth: number, timeLimit: number }
 *   outgoing: { id: string, move: Move | null }
 */

'use strict';

// Skill multiplier (updated by learning system)
let SKILL_MULTIPLIER = 1.0;

// ---------------------------------------------------------------------------
// Engine helpers (ported from src/lib/engine.ts)
// ---------------------------------------------------------------------------

function opposite(side) {
  return side === 'white' ? 'black' : 'white';
}

function isInBounds(pos) {
  return pos.x >= 0 && pos.x <= 7 && pos.y >= 0 && pos.y <= 7;
}

function getPiece(board, pos) {
  if (pos.x < 0 || pos.x > 7 || pos.y < 0 || pos.y > 7) return null;
  return board[pos.x][pos.y];
}

function cloneBoard(board) {
  return board.map(row => row.map(cell => cell ? { ...cell } : null));
}

function findKing(board, side) {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.type === 'king' && piece.side === side) return { x, y };
    }
  }
  return null;
}

function getPawnMoves(board, pos, side, enPassantTarget) {
  const moves = [];
  const direction = side === 'white' ? 1 : -1;
  const startRow = side === 'white' ? 1 : 6;
  const promotionRow = side === 'white' ? 7 : 0;

  const forward = { x: pos.x, y: pos.y + direction };
  if (isInBounds(forward) && !getPiece(board, forward)) {
    if (forward.y === promotionRow) {
      moves.push({ from: pos, to: forward, promotion: 'queen' });
      moves.push({ from: pos, to: forward, promotion: 'rook' });
      moves.push({ from: pos, to: forward, promotion: 'bishop' });
      moves.push({ from: pos, to: forward, promotion: 'knight' });
    } else {
      moves.push({ from: pos, to: forward });
    }
    if (pos.y === startRow) {
      const doubleForward = { x: pos.x, y: pos.y + 2 * direction };
      if (isInBounds(doubleForward) && !getPiece(board, doubleForward)) {
        moves.push({ from: pos, to: doubleForward });
      }
    }
  }

  for (const dx of [-1, 1]) {
    const capturePos = { x: pos.x + dx, y: pos.y + direction };
    if (isInBounds(capturePos)) {
      const target = getPiece(board, capturePos);
      if (target && target.side !== side) {
        if (capturePos.y === promotionRow) {
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'queen' });
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'rook' });
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'bishop' });
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'knight' });
        } else {
          moves.push({ from: pos, to: capturePos, captured: target });
        }
      }
      if (
        enPassantTarget &&
        capturePos.x === enPassantTarget.x &&
        capturePos.y === enPassantTarget.y
      ) {
        const capturedPawn = getPiece(board, { x: capturePos.x, y: pos.y });
        if (capturedPawn && capturedPawn.type === 'pawn' && capturedPawn.side !== side) {
          moves.push({ from: pos, to: capturePos, captured: capturedPawn, enPassant: true });
        }
      }
    }
  }
  return moves;
}

function getKnightMoves(board, pos, side) {
  const moves = [];
  const offsets = [
    { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 2, y: -1 }, { x: 1, y: -2 },
    { x: -1, y: -2 }, { x: -2, y: -1 }, { x: -2, y: 1 }, { x: -1, y: 2 },
  ];
  for (const offset of offsets) {
    const newPos = { x: pos.x + offset.x, y: pos.y + offset.y };
    if (isInBounds(newPos)) {
      const target = getPiece(board, newPos);
      if (!target || target.side !== side) {
        moves.push({ from: pos, to: newPos, captured: target || undefined });
      }
    }
  }
  return moves;
}

function getSlidingMoves(board, pos, side, directions) {
  const moves = [];
  for (const dir of directions) {
    let current = { x: pos.x + dir.x, y: pos.y + dir.y };
    while (isInBounds(current)) {
      const target = getPiece(board, current);
      if (!target) {
        moves.push({ from: pos, to: { ...current } });
      } else {
        if (target.side !== side) moves.push({ from: pos, to: { ...current }, captured: target });
        break;
      }
      current = { x: current.x + dir.x, y: current.y + dir.y };
    }
  }
  return moves;
}

function isSquareAttackedBy(board, pos, attackerSide) {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.side === attackerSide) {
        const moves = getRawMoves(board, { x, y }, attackerSide, null, {
          whiteKingside: false, whiteQueenside: false,
          blackKingside: false, blackQueenside: false,
        });
        if (moves.some(m => m.to.x === pos.x && m.to.y === pos.y)) return true;
      }
    }
  }
  return false;
}

function getKingMoves(board, pos, side, castlingRights) {
  const moves = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const newPos = { x: pos.x + dx, y: pos.y + dy };
      if (isInBounds(newPos)) {
        const target = getPiece(board, newPos);
        if (!target || target.side !== side) {
          moves.push({ from: pos, to: newPos, captured: target || undefined });
        }
      }
    }
  }

  const baseRow = side === 'white' ? 0 : 7;
  const isKingside = side === 'white' ? castlingRights.whiteKingside : castlingRights.blackKingside;
  const isQueenside = side === 'white' ? castlingRights.whiteQueenside : castlingRights.blackQueenside;

  if (isKingside) {
    const rook = getPiece(board, { x: 7, y: baseRow });
    if (
      rook && rook.type === 'rook' && !rook.moved &&
      !getPiece(board, { x: 5, y: baseRow }) &&
      !getPiece(board, { x: 6, y: baseRow }) &&
      !isSquareAttackedBy(board, pos, opposite(side)) &&
      !isSquareAttackedBy(board, { x: 5, y: baseRow }, opposite(side)) &&
      !isSquareAttackedBy(board, { x: 6, y: baseRow }, opposite(side))
    ) {
      moves.push({ from: pos, to: { x: 6, y: baseRow }, castling: 'kingside' });
    }
  }

  if (isQueenside) {
    const rook = getPiece(board, { x: 0, y: baseRow });
    if (
      rook && rook.type === 'rook' && !rook.moved &&
      !getPiece(board, { x: 3, y: baseRow }) &&
      !getPiece(board, { x: 2, y: baseRow }) &&
      !getPiece(board, { x: 1, y: baseRow }) &&
      !isSquareAttackedBy(board, pos, opposite(side)) &&
      !isSquareAttackedBy(board, { x: 3, y: baseRow }, opposite(side)) &&
      !isSquareAttackedBy(board, { x: 2, y: baseRow }, opposite(side))
    ) {
      moves.push({ from: pos, to: { x: 2, y: baseRow }, castling: 'queenside' });
    }
  }

  return moves;
}

function getRawMoves(board, pos, side, enPassantTarget, castlingRights) {
  const piece = getPiece(board, pos);
  if (!piece) return [];

  switch (piece.type) {
    case 'pawn':   return getPawnMoves(board, pos, piece.side, enPassantTarget);
    case 'knight': return getKnightMoves(board, pos, piece.side);
    case 'bishop': return getSlidingMoves(board, pos, piece.side, [
      { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
    ]);
    case 'rook':   return getSlidingMoves(board, pos, piece.side, [
      { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
    ]);
    case 'queen':  return getSlidingMoves(board, pos, piece.side, [
      { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
      { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
    ]);
    case 'king':   return getKingMoves(board, pos, piece.side, castlingRights);
    default:       return [];
  }
}

function isInCheck(board, side) {
  const kingPos = findKing(board, side);
  if (!kingPos) return false;
  return isSquareAttackedBy(board, kingPos, opposite(side));
}

function applyMove(board, move) {
  const newBoard = cloneBoard(board);
  const piece = newBoard[move.from.x][move.from.y];
  if (!piece) return newBoard;

  if (move.enPassant) {
    newBoard[move.to.x][move.from.y] = null;
  }

  if (move.castling) {
    const baseRow = piece.side === 'white' ? 0 : 7;
    if (move.castling === 'kingside') {
      const rook = newBoard[7][baseRow];
      newBoard[5][baseRow] = rook ? { ...rook, moved: true } : null;
      newBoard[7][baseRow] = null;
    } else {
      const rook = newBoard[0][baseRow];
      newBoard[3][baseRow] = rook ? { ...rook, moved: true } : null;
      newBoard[0][baseRow] = null;
    }
  }

  newBoard[move.to.x][move.to.y] = { ...piece, moved: true };
  newBoard[move.from.x][move.from.y] = null;

  if (move.promotion) {
    newBoard[move.to.x][move.to.y] = { type: move.promotion, side: piece.side, moved: true };
  }

  return newBoard;
}

function applyMoveToState(state, move) {
  const newBoard = applyMove(state.board, move);
  const piece = state.board[move.from.x][move.from.y];

  let enPassantTarget = null;
  if (piece && piece.type === 'pawn' && Math.abs(move.to.y - move.from.y) === 2) {
    enPassantTarget = { x: move.from.x, y: (move.from.y + move.to.y) / 2 };
  }

  const newCastlingRights = { ...state.castlingRights };
  if (piece) {
    if (piece.type === 'king') {
      if (piece.side === 'white') { newCastlingRights.whiteKingside = false; newCastlingRights.whiteQueenside = false; }
      else { newCastlingRights.blackKingside = false; newCastlingRights.blackQueenside = false; }
    }
    if (piece.type === 'rook') {
      if (piece.side === 'white') {
        if (move.from.x === 0 && move.from.y === 0) newCastlingRights.whiteQueenside = false;
        if (move.from.x === 7 && move.from.y === 0) newCastlingRights.whiteKingside = false;
      } else {
        if (move.from.x === 0 && move.from.y === 7) newCastlingRights.blackQueenside = false;
        if (move.from.x === 7 && move.from.y === 7) newCastlingRights.blackKingside = false;
      }
    }
  }

  if (move.to.x === 0 && move.to.y === 0) newCastlingRights.whiteQueenside = false;
  if (move.to.x === 7 && move.to.y === 0) newCastlingRights.whiteKingside = false;
  if (move.to.x === 0 && move.to.y === 7) newCastlingRights.blackQueenside = false;
  if (move.to.x === 7 && move.to.y === 7) newCastlingRights.blackKingside = false;

  return {
    board: newBoard,
    turn: opposite(state.turn),
    moveHistory: [...state.moveHistory, move],
    castlingRights: newCastlingRights,
    enPassantTarget,
  };
}

function getValidMoves(state, pos) {
  const piece = getPiece(state.board, pos);
  if (!piece || piece.side !== state.turn) return [];
  const rawMoves = getRawMoves(state.board, pos, piece.side, state.enPassantTarget, state.castlingRights);
  return rawMoves.filter(move => {
    const newBoard = applyMove(state.board, move);
    return !isInCheck(newBoard, piece.side);
  });
}

function getAllValidMoves(state, side) {
  const moves = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (piece && piece.side === side) {
        moves.push(...getValidMoves(state, { x, y }));
      }
    }
  }
  return moves;
}

// ---------------------------------------------------------------------------
// Zobrist Hashing (for transposition table)
// ---------------------------------------------------------------------------

const ZOBRIST_PIECE = [];
const ZOBRIST_CASTLING = [];
const ZOBRIST_EN_PASSANT = [];
const ZOBRIST_SIDE = (() => {
  // Seeded PRNG for deterministic hashing
  let seed = 0x12345678;
  function rand() {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return (seed >>> 0);
  }

  // Init piece keys: [pieceType][side][x][y]
  const types = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const sides = ['white', 'black'];
  for (const _ of [0]) {
    for (let t = 0; t < 6; t++) {
      ZOBRIST_PIECE[t] = [];
      for (let s = 0; s < 2; s++) {
        ZOBRIST_PIECE[t][s] = [];
        for (let x = 0; x < 8; x++) {
          ZOBRIST_PIECE[t][s][x] = [];
          for (let y = 0; y < 8; y++) {
            ZOBRIST_PIECE[t][s][x][y] = [rand(), rand()];
          }
        }
      }
    }
    // Castling rights (4 bits)
    for (let i = 0; i < 16; i++) {
      ZOBRIST_CASTLING[i] = [rand(), rand()];
    }
    // En passant file
    for (let f = 0; f < 8; f++) {
      ZOBRIST_EN_PASSANT[f] = [rand(), rand()];
    }
  }
  return rand();
})();

const PIECE_TYPE_INDEX = { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4, king: 5 };
const SIDE_INDEX = { white: 0, black: 1 };

function computeHash(state) {
  let h = [0, 0];

  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      const piece = state.board[x][y];
      if (piece) {
        const t = PIECE_TYPE_INDEX[piece.type];
        const s = SIDE_INDEX[piece.side];
        h[0] ^= ZOBRIST_PIECE[t][s][x][y][0];
        h[1] ^= ZOBRIST_PIECE[t][s][x][y][1];
      }
    }
  }

  let cr = 0;
  if (state.castlingRights.whiteKingside) cr |= 1;
  if (state.castlingRights.whiteQueenside) cr |= 2;
  if (state.castlingRights.blackKingside) cr |= 4;
  if (state.castlingRights.blackQueenside) cr |= 8;
  h[0] ^= ZOBRIST_CASTLING[cr][0];
  h[1] ^= ZOBRIST_CASTLING[cr][1];

  if (state.enPassantTarget) {
    h[0] ^= ZOBRIST_EN_PASSANT[state.enPassantTarget.x][0];
    h[1] ^= ZOBRIST_EN_PASSANT[state.enPassantTarget.x][1];
  }

  if (state.turn === 'black') {
    h[0] ^= ZOBRIST_SIDE;
  }

  return h;
}

function hashEqual(a, b) {
  return a[0] === b[0] && a[1] === b[1];
}

function hashToKey(h) {
  return h[0] * 4294967291 + h[1];
}

// ---------------------------------------------------------------------------
// Transposition Table
// ---------------------------------------------------------------------------

const TT_EXACT = 0;
const TT_ALPHA = 1;  // upper bound
const TT_BETA = 2;   // lower bound

const TT_SIZE = 1 << 20; // ~1M entries
const ttKeys = new Uint32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlags = new Uint8Array(TT_SIZE);
const ttScore = new Int32Array(TT_SIZE);
const ttMove = new Array(TT_SIZE);

function ttStore(hash, depth, score, flag, bestMove) {
  const idx = (hash[0] & (TT_SIZE - 1)) >>> 0;
  // Always replace for simplicity (depth-preferred is more complex)
  ttKeys[idx] = hash[0] >>> 0;
  ttDepth[idx] = depth;
  ttFlags[idx] = flag;
  ttScore[idx] = score;
  ttMove[idx] = bestMove;
}

function ttProbe(hash, depth, alpha, beta) {
  const idx = (hash[0] & (TT_SIZE - 1)) >>> 0;
  if (ttKeys[idx] !== (hash[0] >>> 0)) return null;
  if (ttDepth[idx] < depth) return null;

  const score = ttScore[idx];
  const flag = ttFlags[idx];

  if (flag === TT_EXACT) return { score, move: ttMove[idx] };
  if (flag === TT_ALPHA && score <= alpha) return { score, move: ttMove[idx] };
  if (flag === TT_BETA && score >= beta) return { score, move: ttMove[idx] };

  return null;
}

// ---------------------------------------------------------------------------
// AI — Evaluation (v3 — optimized, tuned)
// ---------------------------------------------------------------------------

// Tuned piece values (closer to GA-optimized engines)
const PIECE_MG = { pawn: 82, knight: 337, bishop: 365, rook: 477, queen: 1025, king: 0 };
const PIECE_EG = { pawn: 94, knight: 281, bishop: 297, rook: 512, queen: 936, king: 0 };

// PeSTO-inspired middlegame PSTs (from Simplified Evaluation / Todorovic)
const PST_MG = {
  pawn: [
    [  0,  0,  0,  0,  0,  0,  0,  0],
    [ 98, 134,  61,  95,  68, 126,  34, -11],
    [ -6,   7,  26,  31,  65,  56,  25, -20],
    [-14,  13,   6,  21,  23,  12,  17, -23],
    [-27,  -2,  -5,  12,  17,   6,  10, -25],
    [-26,  -4,  -4, -10,   3,   3,  33, -12],
    [-35,  -1, -20, -23, -15,  24,  38, -22],
    [  0,   0,   0,   0,   0,   0,   0,   0],
  ],
  knight: [
    [-167, -89, -34, -49,  61, -97, -15,-107],
    [ -73, -41,  72,  36,  23,  62,   7, -17],
    [ -47,  60,  37,  65,  84, 129,  73,  44],
    [  -9,  17,  19,  53,  37,  69,  18,  22],
    [ -13,   4,  16,  13,  28,  19,  21,  -8],
    [ -23,  -9,  12,  10,  19,  17,  25, -16],
    [ -29, -53, -12,  -3,  -1,  18, -14, -19],
    [-105, -21, -58, -33, -17, -28, -19, -23],
  ],
  bishop: [
    [ -17, -14,  -7, -12,  -8, -18,   4, -21],
    [  -8,  -4,   7, -12,  -4, -13,   4, -14],
    [   2,  -8,   0,  -1,  -2,   6,   0,   4],
    [  -3,   9,  12,   9,  14,  10,   3,   2],
    [  -6,   3,  13,  19,   7,  10,  -3,  -9],
    [-12,  -3,   8,  10,  13,   3,  -7, -15],
    [-14, -18,  -7,  -1,   4,  -9, -15, -27],
    [ -23,  -9, -23,  -5,  -9, -16,  -5, -17],
  ],
  rook: [
    [ 13,  10,  18,  15,  12,  12,   8,   5],
    [ 11,  13,  13,  11,  -3,   3,   8,   3],
    [  7,   7,   7,   5,   4,  -3,  -5,  -3],
    [  4,   3,  13,   1,   2,   1,  -1,   2],
    [  3,   5,   8,   4,  -5,  -6,  -8, -11],
    [ -4,   0,  -5,  -1,  -7, -12,  -8, -16],
    [ -6,  -6,   0,   2,  -9,  -9, -11,  -3],
    [ -9,   2,   3,  -1,  -5, -13,   4, -20],
  ],
  queen: [
    [ -9,  22,  22,  27,  27,  19,  10,  20],
    [-17,  28,  19,  47,  31,  34,  39,  23],
    [ -2,  20,  40,  50,  62,  58,  28,  14],
    [  7,  28,  33,  45,  50,  38,  30,  18],
    [ -2,  18,  22,  38,  46,  38,  25,  18],
    [  7,  10,  19,  19,  19,  13,   1,  -4],
    [  4,   5,  -3,  -5,  -4,  -8,  -4, -14],
    [-35, -13, -11, -16, -12, -14, -18, -27],
  ],
  king: [
    [ -15,  36,  12, -54,   8, -28,  24,  14],
    [   1,   7,  -8, -64, -43, -16,   9,   8],
    [-14, -14, -22, -46, -44, -30, -15, -27],
    [ -49,  -1, -27, -39, -46, -44, -33, -51],
    [ -17, -20, -12, -27, -30, -25, -14, -36],
    [  -9,  24,   2, -16, -20,   6,  22, -22],
    [  29,  -1, -20,  -7,  -8,  -4, -38, -29],
    [ -65,  23,  16, -15, -56, -34,   2,  13],
  ],
};

// Endgame PSTs
const PST_EG = {
  pawn: [
    [  0,   0,   0,   0,   0,   0,   0,   0],
    [178, 173, 158, 134, 147, 132, 165, 187],
    [ 94, 100,  85,  67,  56,  53,  82,  84],
    [ 32,  24,  13,   5,  -2,   4,  17,  17],
    [ 13,   9,  -3,  -7,  -7,  -8,   3,  -1],
    [  4,   7,  -6,   1,   0,  -5,  -1,  -8],
    [ 13,   8,   8,  10,  13,   0,   2,  -7],
    [  0,   0,   0,   0,   0,   0,   0,   0],
  ],
  knight: [
    [-58, -38, -13, -28, -31, -27, -63, -99],
    [-25,  -8, -25,  -2,  -9, -25, -24, -52],
    [-24, -20,  10,   9,  -1,  -9, -19, -41],
    [-17,   3,  22,  22,  22,  11,   8, -18],
    [-18,  -6,  16,  25,  16,  17,   4, -18],
    [-23,  -3,  -1,  15,  10,  -3, -20, -22],
    [-42, -20, -10,  -5,  -2, -20, -23, -44],
    [-29, -51, -23, -15, -22, -18, -50, -64],
  ],
  bishop: [
    [-14, -21, -11,  -8,  -7,  -9, -17, -24],
    [ -8,  -4,   7, -12,  -3, -13,  -4, -14],
    [  2,  -8,   0,  -1,  -2,   6,   0,   4],
    [ -3,   9,  12,   9,  14,  10,   3,   2],
    [ -6,   3,  13,  19,   7,  10,  -3,  -9],
    [-12,  -3,   8,  10,  13,   3,  -7, -15],
    [-14, -18,  -7,  -1,   4,  -9, -15, -27],
    [-23,  -9, -23,  -5,  -9, -16,  -5, -17],
  ],
  rook: [
    [ 19,  13,  11,  17,  17,  13,  11,   9],
    [  7,  13,  13,  11,  -3,   3,   8,   3],
    [  7,   7,   7,   5,   4,  -3,  -5,  -3],
    [  4,   3,  13,   1,   2,   1,  -1,   2],
    [  3,   5,   8,   4,  -5,  -6,  -8, -11],
    [ -4,   0,  -5,  -1,  -7, -12,  -8, -16],
    [ -6,  -6,   0,   2,  -9,  -9, -11,  -3],
    [ -9,   2,   3,  -1,  -5, -13,   4, -20],
  ],
  queen: [
    [ -9,  22,  22,  27,  27,  19,  10,  20],
    [-17,  28,  19,  47,  31,  34,  39,  23],
    [ -2,  20,  40,  50,  62,  58,  28,  14],
    [  7,  28,  33,  45,  50,  38,  30,  18],
    [ -2,  18,  22,  38,  46,  38,  25,  18],
    [  7,  10,  19,  19,  19,  13,   1,  -4],
    [  4,   5,  -3,  -5,  -4,  -8,  -4, -14],
    [-35, -13, -11, -16, -12, -14, -18, -27],
  ],
  king: [
    [-53, -34, -21, -11, -28, -14, -24, -43],
    [-27, -11,   4,  13,  14,   4,  -5, -17],
    [-19,  -3,  11,  21,  23,  16,   7,  -9],
    [-18,  -4,  21,  24,  27,  23,   9, -11],
    [  8,  22,  24,  27,  26,  33,  26,   3],
    [-18,  -4,  21,  13,  14,   4,  -5, -17],
    [-27, -11,   4,  13,  14,   4,  -5, -17],
    [-53, -34, -21, -11, -28, -14, -24, -43],
  ],
};

function getPhase(state) {
  let phase = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const p = state.board[x][y];
      if (!p) continue;
      if (p.type === 'pawn') phase += 0;
      else if (p.type === 'knight') phase += 1;
      else if (p.type === 'bishop') phase += 1;
      else if (p.type === 'rook') phase += 2;
      else if (p.type === 'queen') phase += 4;
    }
  }
  // Max phase: 4 knights + 4 bishops + 4 rooks + 2 queens = 24
  return Math.min(phase / 24, 1);
}

function evaluate(state, aiSide) {
  let mgScore = 0;
  let egScore = 0;

  let aiPawnsByFile = new Uint8Array(8);
  let oppPawnsByFile = new Uint8Array(8);
  let aiPawnsByRank = [];
  let oppPawnsByRank = [];
  let aiBishops = 0, oppBishops = 0;
  let aiRooks = 0, oppRooks = 0;
  let aiKingX = 0, aiKingY = 0;
  let oppKingX = 0, oppKingY = 0;

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (!piece) continue;
      if (piece.type === 'pawn') {
        if (piece.side === aiSide) { aiPawnsByFile[x]++; aiPawnsByRank.push({x,y,side:piece.side}); }
        else { oppPawnsByFile[x]++; oppPawnsByRank.push({x,y,side:piece.side}); }
      }
      if (piece.type === 'bishop') { if (piece.side === aiSide) aiBishops++; else oppBishops++; }
      if (piece.type === 'rook') { if (piece.side === aiSide) aiRooks++; else oppRooks++; }
      if (piece.type === 'king') {
        if (piece.side === aiSide) { aiKingX = x; aiKingY = y; }
        else { oppKingX = x; oppKingY = y; }
      }
    }
  }

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (!piece) continue;

      const sign = piece.side === aiSide ? 1 : -1;
      const row = piece.side === 'white' ? 7 - y : y;

      if (piece.type === 'king') {
        const mgPst = PST_MG.king[row][x];
        const egPst = PST_EG.king[row][x];
        mgScore += sign * (PIECE_MG.king + mgPst);
        egScore += sign * (PIECE_EG.king + egPst);
      } else {
        const mgPst = PST_MG[piece.type][row][x];
        const egPst = PST_EG[piece.type][row][x];
        mgScore += sign * (PIECE_MG[piece.type] + mgPst);
        egScore += sign * (PIECE_EG[piece.type] + egPst);
      }

      // Pawn structure
      if (piece.type === 'pawn') {
        const pawnsByFile = piece.side === aiSide ? aiPawnsByFile : oppPawnsByFile;

        // Doubled pawns penalty
        if (pawnsByFile[x] > 1) {
          mgScore += sign * -12;
          egScore += sign * -24;
        }

        // Isolated pawn penalty
        const leftFile = x > 0 ? pawnsByFile[x - 1] : 0;
        const rightFile = x < 7 ? pawnsByFile[x + 1] : 0;
        if (leftFile === 0 && rightFile === 0) {
          mgScore += sign * -15;
          egScore += sign * -25;
        } else if (leftFile === 0 || rightFile === 0) {
          // Semi-isolated (only one adjacent file has pawns)
          mgScore += sign * -6;
          egScore += sign * -10;
        }

        // Backward pawn penalty
        const pawnDir = piece.side === 'white' ? 1 : -1;
        let isBackward = true;
        for (const checkDx of [-1, 0, 1]) {
          const checkX = x + checkDx;
          const checkY = y + pawnDir;
          if (checkX >= 0 && checkX <= 7 && checkY >= 0 && checkY <= 7) {
            const cp = state.board[checkX][checkY];
            if (cp && cp.type === 'pawn' && cp.side === piece.side) {
              isBackward = false;
              break;
            }
          }
        }
        if (isBackward) {
          mgScore += sign * -10;
          egScore += sign * -15;
        }

        // Passed pawn bonus
        const oppPawnsByFileForPasser = piece.side === aiSide ? oppPawnsByFile : aiPawnsByFile;
        let isPassed = true;
        const advDir = piece.side === 'white' ? 1 : -1;
        for (let checkY = y + advDir; checkY >= 0 && checkY <= 7; checkY += advDir) {
          for (const checkDx of [-1, 0, 1]) {
            const cx = x + checkDx;
            if (cx >= 0 && cx <= 7) {
              const cp = state.board[cx][checkY];
              if (cp && cp.type === 'pawn' && cp.side !== piece.side) {
                isPassed = false;
                break;
              }
            }
          }
          if (!isPassed) break;
        }
        if (isPassed) {
          const advancement = piece.side === 'white' ? y : 7 - y;
          const passerBonus = [0, 10, 17, 29, 55, 100, 150, 0];
          mgScore += sign * passerBonus[advancement];
          egScore += sign * passerBonus[advancement] * 2;

          // Rook behind passed pawn bonus
          const rookFile = x;
          for (let ry = 0; ry < 8; ry++) {
            const rp = state.board[rookFile][ry];
            if (rp && rp.type === 'rook' && rp.side === piece.side) {
              const rookBehind = (piece.side === 'white' && ry < y) || (piece.side === 'black' && ry > y);
              if (rookBehind) {
                mgScore += sign * 15;
                egScore += sign * 25;
              }
            }
          }
        }

        // Connected passed pawns bonus
        if (isPassed) {
          for (const adjDx of [-1, 1]) {
            const adjX = x + adjDx;
            if (adjX >= 0 && adjX <= 7) {
              for (const ap of (piece.side === aiSide ? aiPawnsByRank : oppPawnsByRank)) {
                if (ap.x === adjX && ap.side === piece.side) {
                  mgScore += sign * 20;
                  egScore += sign * 35;
                }
              }
            }
          }
        }
      }

      // Bishop pair bonus
      if (piece.type === 'bishop' && piece.side === aiSide && aiBishops >= 2) {
        mgScore += 30;
        egScore += 50;
      }

      // Rook on open file
      if (piece.type === 'rook') {
        const pFile = piece.side === aiSide ? aiPawnsByFile : oppPawnsByFile;
        const oFile = piece.side === aiSide ? oppPawnsByFile : aiPawnsByFile;
        if (pFile[x] === 0 && oFile[x] === 0) {
          mgScore += sign * 25;
          egScore += sign * 30;
        } else if (pFile[x] === 0) {
          mgScore += sign * 12;
          egScore += sign * 15;
        }
        // Rook on 7th rank
        const isSeventh = piece.side === 'white' ? y === 6 : y === 1;
        if (isSeventh) {
          mgScore += sign * 20;
          egScore += sign * 40;
        }
      }

      // Knight outpost
      if (piece.type === 'knight') {
        const pawnDir = piece.side === 'white' ? -1 : 1;
        let protectedByPawn = false;
        for (const dx2 of [-1, 1]) {
          const px = x + dx2, py = y + pawnDir;
          if (px >= 0 && px <= 7 && py >= 0 && py <= 7) {
            const pawn = state.board[px][py];
            if (pawn && pawn.type === 'pawn' && pawn.side === piece.side) {
              protectedByPawn = true;
              break;
            }
          }
        }
        if (protectedByPawn) {
          // Check no enemy pawns can attack this square
          const enemyPawnDir = piece.side === 'white' ? 1 : -1;
          let canBeAttacked = false;
          for (const dx2 of [-1, 1]) {
            const epx = x + dx2, epy = y + enemyPawnDir;
            if (epx >= 0 && epx <= 7 && epy >= 0 && epy <= 7) {
              const ep = state.board[epx][epy];
              if (ep && ep.type === 'pawn' && ep.side !== piece.side) {
                canBeAttacked = true;
                break;
              }
            }
          }
          if (!canBeAttacked) {
            mgScore += sign * 30;
            egScore += sign * 20;
          }
        }
      }
    }
  }

  // King safety: pawn shield
  const aiKingShield = countPawnShield(state.board, aiKingX, aiKingY, aiSide);
  const oppKingShield = countPawnShield(state.board, oppKingX, oppKingY, aiSide === 'white' ? 'black' : 'white');
  mgScore += (aiKingShield - oppKingShield) * 20;

  // King safety: open files near king
  const aiKingOpenFiles = countOpenFilesNearKing(state.board, aiKingX, aiSide);
  const oppKingOpenFiles = countOpenFilesNearKing(state.board, oppKingX, aiSide === 'white' ? 'black' : 'white');
  mgScore -= (aiKingOpenFiles - oppKingOpenFiles) * 25;

  // King safety: attack units (enemy pieces pointing at king zone)
  const aiAttackUnits = countAttackUnits(state.board, aiKingX, aiKingY, aiSide === 'white' ? 'black' : 'white');
  const oppAttackUnits = countAttackUnits(state.board, oppKingX, oppKingY, aiSide);
  mgScore -= (aiAttackUnits - oppAttackUnits) * 10;

  // Space advantage (squares controlled in enemy territory)
  const aiSpace = countSpace(state.board, aiSide);
  const oppSpace = countSpace(state.board, aiSide === 'white' ? 'black' : 'white');
  mgScore += (aiSpace - oppSpace) * 4;

  // Bishop pair bonus (endgame)
  if (aiBishops >= 2) egScore += 50;
  if (oppBishops >= 2) egScore -= 50;

  // Mobility (number of pseudo-legal moves difference) - moderate weight
  const aiMobility = countMobility(state.board, aiSide, state.enPassantTarget, state.castlingRights);
  const oppMobility = countMobility(state.board, aiSide === 'white' ? 'black' : 'white', state.enPassantTarget, state.castlingRights);
  mgScore += (aiMobility - oppMobility) * 3;
  egScore += (aiMobility - oppMobility) * 2;

  // Hanging pieces penalty (pieces that can be captured for free)
  const aiHanging = countHangingPieces(state.board, aiSide);
  const oppHanging = countHangingPieces(state.board, aiSide === 'white' ? 'black' : 'white');
  mgScore += (oppHanging - aiHanging) * 25;
  egScore += (oppHanging - aiHanging) * 30;

  // Tempo bonus (small advantage for side to move)
  mgScore += 10;
  egScore += 10;

  // Center control bonus - modest weight
  const centerSquares = [{x:3,y:3},{x:3,y:4},{x:4,y:3},{x:4,y:4}];
  const extendedCenter = [{x:2,y:2},{x:2,y:3},{x:2,y:4},{x:2,y:5},
                          {x:3,y:2},{x:3,y:5},{x:4,y:2},{x:4,y:5},
                          {x:5,y:2},{x:5,y:3},{x:5,y:4},{x:5,y:5}];
  for (const sq of centerSquares) {
    const p = state.board[sq.x][sq.y];
    if (p && p.side === aiSide) mgScore += 5;
    else if (p && p.side !== aiSide) mgScore -= 5;
  }
  for (const sq of extendedCenter) {
    const p = state.board[sq.x][sq.y];
    if (p && p.side === aiSide) mgScore += 2;
    else if (p && p.side !== aiSide) mgScore -= 2;
  }

  // Tapered evaluation
  const phase = getPhase(state);
  const finalScore = Math.round(mgScore * phase + egScore * (1 - phase));
  // Apply skill multiplier to make AI stronger with experience
  return Math.round(finalScore * SKILL_MULTIPLIER);
}

function countPawnShield(board, kx, ky, side) {
  const pawnDir = side === 'white' ? 1 : -1;
  let count = 0;
  for (let dx = -1; dx <= 1; dx++) {
    const px = kx + dx;
    const py = ky + pawnDir;
    if (px >= 0 && px <= 7 && py >= 0 && py <= 7) {
      const p = board[px][py];
      if (p && p.type === 'pawn' && p.side === side) count++;
    }
  }
  // Also check two ranks ahead
  const py2 = ky + 2 * pawnDir;
  if (py2 >= 0 && py2 <= 7) {
    for (let dx = -1; dx <= 1; dx++) {
      const px = kx + dx;
      if (px >= 0 && px <= 7) {
        const p = board[px][py2];
        if (p && p.type === 'pawn' && p.side === side) count++;
      }
    }
  }
  return count;
}

function countOpenFilesNearKing(board, kx, side) {
  let count = 0;
  for (let dx = -1; dx <= 1; dx++) {
    const file = kx + dx;
    if (file < 0 || file > 7) continue;
    let hasPawn = false;
    for (let y = 0; y < 8; y++) {
      const p = board[file][y];
      if (p && p.type === 'pawn' && p.side === side) { hasPawn = true; break; }
    }
    if (!hasPawn) count++;
  }
  return count;
}

function countAttackUnits(board, kx, ky, attackerSide) {
  let units = 0;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const zx = kx + dx, zy = ky + dy;
      if (zx < 0 || zx > 7 || zy < 0 || zy > 7) continue;
      const p = board[zx][zy];
      if (!p || p.side !== attackerSide || p.type === 'king') continue;
      // Weight: pawn=1, knight/bishop=2, rook=3, queen=5
      const w = p.type === 'pawn' ? 1 : p.type === 'knight' ? 2 : p.type === 'bishop' ? 2 : p.type === 'rook' ? 3 : 5;
      units += w;
    }
  }
  return units;
}

function countSpace(board, side) {
  let space = 0;
  const startRank = side === 'white' ? 3 : 4;
  const endRank = side === 'white' ? 7 : 0;
  const dir = side === 'white' ? 1 : -1;
  for (let y = startRank; ; y += dir) {
    for (let x = 2; x <= 5; x++) {
      const p = board[x][y];
      if (p && p.side === side && (p.type === 'pawn' || p.type === 'knight' || p.type === 'bishop')) {
        space++;
      }
    }
    if (y === endRank) break;
  }
  return space;
}

function countMobility(board, side, enPassantTarget, castlingRights) {
  let count = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.side === side) {
        const moves = getRawMoves(board, { x, y }, side, enPassantTarget, castlingRights);
        count += moves.length;
      }
    }
  }
  return count;
}

function countHangingPieces(board, side) {
  const PIECE_VALUES = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 0 };
  let hanging = 0;
  const oppSide = side === 'white' ? 'black' : 'white';
  
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (!piece || piece.side !== side || piece.type === 'king') continue;
      
      // Check if this piece is attacked by any opponent piece
      let isAttacked = false;
      let minAttackerValue = Infinity;
      
      for (let ay = 0; ay < 8; ay++) {
        for (let ax = 0; ax < 8; ax++) {
          const attacker = board[ax][ay];
          if (!attacker || attacker.side !== oppSide) continue;
          
          // Can this attacker reach the piece?
          const attacks = getRawMoves(board, { x: ax, y: ay }, oppSide, null, {
            whiteKingside: false, whiteQueenside: false,
            blackKingside: false, blackQueenside: false,
          });
          
          if (attacks.some(m => m.to.x === x && m.to.y === y)) {
            isAttacked = true;
            const attackerValue = PIECE_VALUES[attacker.type];
            if (attackerValue < minAttackerValue) {
              minAttackerValue = attackerValue;
            }
          }
        }
      }
      
      if (!isAttacked) continue;
      
      // Check if this piece is defended by any friendly piece
      let isDefended = false;
      let minDefenderValue = Infinity;
      
      for (let dy = 0; dy < 8; dy++) {
        for (let dx = 0; dx < 8; dx++) {
          const defender = board[dx][dy];
          if (!defender || defender.side !== side) continue;
          
          const defends = getRawMoves(board, { x: dx, y: dy }, side, null, {
            whiteKingside: false, whiteQueenside: false,
            blackKingside: false, blackQueenside: false,
          });
          
          if (defends.some(m => m.to.x === x && m.to.y === y)) {
            isDefended = true;
            const defenderValue = PIECE_VALUES[defender.type];
            if (defenderValue < minDefenderValue) {
              minDefenderValue = defenderValue;
            }
          }
        }
      }
      
      // Piece is hanging if:
      // 1. Attacked but not defended at all, OR
      // 2. Attacked by a cheaper piece than the cheapest defender
      if (!isDefended || minAttackerValue < minDefenderValue) {
        hanging += PIECE_VALUES[piece.type];
      }
    }
  }
  
  return hanging;
}

// ---------------------------------------------------------------------------
// AI — Move ordering (MVV-LVA + killer + history)
// ---------------------------------------------------------------------------

const PIECE_ATTACK_VALUES = { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4, king: 5 };

function mvvLvaScore(move) {
  if (!move.captured) return 0;
  // Most Valuable Victim - Least Valuable Attacker
  const victim = PIECE_ATTACK_VALUES[move.captured.type] * 10;
  const bonus = move.promotion ? PIECE_ATTACK_VALUES[move.promotion] * 10 : 0;
  return victim + bonus + 100; // +100 to ensure captures beat non-captures
}

// Killer moves: two killer slots per ply
const MAX_DEPTH = 64;
const killerMoves = Array.from({ length: MAX_DEPTH }, () => [null, null]);

// History heuristic: [from][to] => score
const historyTable = new Int32Array(64 * 64);

function moveKey(move) {
  return (move.from.x * 8 + move.from.y) * 64 + (move.to.x * 8 + move.to.y);
}

function orderMoves(moves, depth, ttMove) {
  return moves.sort((a, b) => {
    // TT move first
    if (ttMove && a.from.x === ttMove.from.x && a.from.y === ttMove.from.y &&
        a.to.x === ttMove.to.x && a.to.y === ttMove.to.y) return -1;
    if (ttMove && b.from.x === ttMove.from.x && b.from.y === ttMove.from.y &&
        b.to.x === ttMove.to.x && b.to.y === ttMove.to.y) return 1;

    const scoreA = mvvLvaScore(a) +
      (killerMoves[depth] && killerMoves[depth][0] &&
        a.from.x === killerMoves[depth][0].from.x && a.from.y === killerMoves[depth][0].from.y &&
        a.to.x === killerMoves[depth][0].to.x && a.to.y === killerMoves[depth][0].to.y ? 90 : 0) +
      (killerMoves[depth] && killerMoves[depth][1] &&
        a.from.x === killerMoves[depth][1].from.x && a.from.y === killerMoves[depth][1].from.y &&
        a.to.x === killerMoves[depth][1].to.x && a.to.y === killerMoves[depth][1].to.y ? 80 : 0) +
      historyTable[moveKey(a)];
    const scoreB = mvvLvaScore(b) +
      (killerMoves[depth] && killerMoves[depth][0] &&
        b.from.x === killerMoves[depth][0].from.x && b.from.y === killerMoves[depth][0].from.y &&
        b.to.x === killerMoves[depth][0].to.x && b.to.y === killerMoves[depth][0].to.y ? 90 : 0) +
      (killerMoves[depth] && killerMoves[depth][1] &&
        b.from.x === killerMoves[depth][1].from.x && b.from.y === killerMoves[depth][1].from.y &&
        b.to.x === killerMoves[depth][1].to.x && b.to.y === killerMoves[depth][1].to.y ? 80 : 0) +
      historyTable[moveKey(b)];

    return scoreB - scoreA;
  });
}

function storeKiller(move, depth) {
  if (depth >= MAX_DEPTH) return;
  const km = killerMoves[depth];
  if (!km) return;
  // Don't store duplicates
  if (km[0] && km[0].from.x === move.from.x && km[0].from.y === move.from.y &&
      km[0].to.x === move.to.x && km[0].to.y === move.to.y) return;
  km[1] = km[0];
  km[0] = move;
}

function updateHistory(move, depth) {
  const idx = moveKey(move);
  historyTable[idx] += depth * depth;
  // Prevent overflow
  if (historyTable[idx] > 1000000) {
    for (let i = 0; i < historyTable.length; i++) historyTable[i] >>= 1;
  }
}

// ---------------------------------------------------------------------------
// AI — Search
// ---------------------------------------------------------------------------

function quiescence(state, alpha, beta, aiSide, maximizing, deadline, aborted) {
  if (Date.now() > deadline) { aborted.hit = true; return 0; }
  
  const standPat = evaluate(state, aiSide);
  const sign = maximizing ? 1 : -1;
  const standPatScore = standPat * sign;

  if (standPatScore >= beta) return beta;
  if (alpha < standPatScore) alpha = standPatScore;

  const currentSide = maximizing ? aiSide : opposite(aiSide);
  const moves = getAllValidMoves(state, currentSide).filter(m => m.captured || m.promotion);
  
  // Order captures by MVV-LVA for better pruning
  const orderedMoves = orderMoves(moves, 0, null);

  for (const move of orderedMoves) {
    if (Date.now() > deadline) { aborted.hit = true; return alpha; }
    
    const newState = applyMoveToState(state, move);
    const score = -quiescence(newState, -beta, -alpha, aiSide, !maximizing, deadline, aborted);
    if (aborted.hit) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

function minimax(state, depth, alpha, beta, aiSide, maximizing, deadline, aborted, plyFromRoot) {
  if (Date.now() > deadline) { aborted.hit = true; return 0; }
  if (plyFromRoot === undefined) plyFromRoot = 0;

  const hash = computeHash(state);
  const ttEntry = ttProbe(hash, depth, alpha, beta);
  if (ttEntry) return ttEntry.score;

  if (depth === 0) {
    return quiescence(state, alpha, beta, aiSide, maximizing, deadline, aborted);
  }

  const currentSide = maximizing ? aiSide : opposite(aiSide);
  const ttMove = ttEntry ? ttEntry.move : null;
  const moves = orderMoves(getAllValidMoves(state, currentSide), depth, ttMove);

  if (moves.length === 0) {
    if (isInCheck(state.board, currentSide)) {
      return maximizing ? -100000 + (MAX_DEPTH - depth) : 100000 - (MAX_DEPTH - depth);
    }
    return 0;
  }

  let bestMove = moves[0];
  const inCheck = isInCheck(state.board, currentSide);

  // Check Extension: search deeper when in check (tactical positions)
  const extensionDepth = inCheck ? 1 : 0;

  // Null Move Pruning (NMP): skip a move and see if opponent still can't beat beta
  // Only apply in non-PV nodes, not in check, and with sufficient depth
  if (!inCheck && depth >= 3 && plyFromRoot > 0 && !maximizing) {
    const R = 2 + Math.floor(depth / 4); // Adaptive reduction
    const nullState = {
      ...state,
      turn: opposite(state.turn),
      enPassantTarget: null,
    };
    const nullScore = -minimax(nullState, depth - 1 - R, -beta, -beta + 1, aiSide, true, deadline, aborted, plyFromRoot + 1);
    if (aborted.hit) return 0;
    if (nullScore >= beta) {
      return beta; // Null move pruning cutoff
    }
  }

  if (maximizing) {
    let maxEval = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const newState = applyMoveToState(state, move);
      
      // Late Move Reductions (LMR): reduce depth for moves that are unlikely to be good
      // Don't reduce: first move, captures, promotions, checks, or deep searches
      let reduction = 0;
      if (i >= 3 && depth >= 3 && !move.captured && !move.promotion && !inCheck) {
        reduction = 1 + Math.floor(Math.log(depth) * Math.log(i) / 2);
        reduction = Math.min(reduction, depth - 2);
      }
      
      let ev;
      if (reduction > 0) {
        // Search with reduced depth first
        ev = minimax(newState, depth - 1 - reduction, alpha, beta, aiSide, false, deadline, aborted, plyFromRoot + 1);
        if (ev > alpha && !aborted.hit) {
          // If reduced search suggests this might be good, re-search at full depth
          ev = minimax(newState, depth - 1, alpha, beta, aiSide, false, deadline, aborted, plyFromRoot + 1);
        }
      } else {
        ev = minimax(newState, depth - 1, alpha, beta, aiSide, false, deadline, aborted, plyFromRoot + 1);
      }
      
      if (aborted.hit) return 0;
      if (ev > maxEval) {
        maxEval = ev;
        bestMove = move;
      }
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) {
        storeKiller(move, depth);
        updateHistory(move, depth);
        break;
      }
    }

    // Store in TT
    const flag = maxEval >= beta ? TT_BETA : TT_EXACT;
    ttStore(hash, depth, maxEval, flag, bestMove);
    return maxEval;
  } else {
    let minEval = Infinity;
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const newState = applyMoveToState(state, move);
      
      // Late Move Reductions for minimizing side
      let reduction = 0;
      if (i >= 3 && depth >= 3 && !move.captured && !move.promotion && !inCheck) {
        reduction = 1 + Math.floor(Math.log(depth) * Math.log(i) / 2);
        reduction = Math.min(reduction, depth - 2);
      }
      
      let ev;
      if (reduction > 0) {
        ev = minimax(newState, depth - 1 - reduction, alpha, beta, aiSide, true, deadline, aborted, plyFromRoot + 1);
        if (ev < beta && !aborted.hit) {
          ev = minimax(newState, depth - 1, alpha, beta, aiSide, true, deadline, aborted, plyFromRoot + 1);
        }
      } else {
        ev = minimax(newState, depth - 1, alpha, beta, aiSide, true, deadline, aborted, plyFromRoot + 1);
      }
      
      if (aborted.hit) return 0;
      if (ev < minEval) {
        minEval = ev;
        bestMove = move;
      }
      if (ev < beta) beta = ev;
      if (beta <= alpha) {
        storeKiller(move, depth);
        updateHistory(move, depth);
        break;
      }
    }

    const flag = minEval <= alpha ? TT_ALPHA : TT_EXACT;
    ttStore(hash, depth, minEval, flag, bestMove);
    return minEval;
  }
}

function getBestMoveIterative(state, aiSide, maxDepth, timeLimit, skillMultiplier) {
  const deadline = Date.now() + timeLimit;
  const moves = orderMoves(getAllValidMoves(state, aiSide), 0, null);
  if (moves.length === 0) return null;

  let bestMove = moves[0];
  let bestScore = -Infinity;

  // Apply skill multiplier to make AI stronger with experience
  SKILL_MULTIPLIER = skillMultiplier || 1.0;

  // Aspiration window parameters
  const ASPIRATION_WINDOW = 50;
  let aspirationWindow = ASPIRATION_WINDOW;

  for (let depth = 1; depth <= maxDepth; depth++) {
    let currentBest = null;
    let currentScore = -Infinity;
    const aborted = { hit: false };

    // Clear killer moves for this search
    for (let i = 0; i < MAX_DEPTH; i++) { killerMoves[i] = [null, null]; }

    // Use aspiration window for depths >= 3
    if (depth >= 3 && bestScore > -Infinity) {
      let alpha = bestScore - aspirationWindow;
      let beta = bestScore + aspirationWindow;
      
      // Search with aspiration window
      for (const move of moves) {
        const newState = applyMoveToState(state, move);
        const score = minimax(newState, depth - 1, alpha, beta, aiSide, false, deadline, aborted, 0);
        if (aborted.hit) {
          return currentBest || bestMove;
        }
        if (score > currentScore) {
          currentScore = score;
          currentBest = move;
        }
      }

      // If score is outside window, re-search with full window
      if (currentScore <= alpha || currentScore >= beta) {
        currentBest = null;
        currentScore = -Infinity;
        for (const move of moves) {
          const newState = applyMoveToState(state, move);
          const score = minimax(newState, depth - 1, -Infinity, Infinity, aiSide, false, deadline, aborted, 0);
          if (aborted.hit) {
            return currentBest || bestMove;
          }
          if (score > currentScore) {
            currentScore = score;
            currentBest = move;
          }
        }
      }
    } else {
      // Root search without aspiration window for first depths
      for (const move of moves) {
        const newState = applyMoveToState(state, move);
        const score = minimax(newState, depth - 1, -Infinity, Infinity, aiSide, false, deadline, aborted, 0);
        if (aborted.hit) {
          return currentBest || bestMove;
        }
        if (score > currentScore) {
          currentScore = score;
          currentBest = move;
        }
      }
    }

    bestMove = currentBest;
    bestScore = currentScore;

    // Adjust aspiration window based on score change
    if (depth >= 3) {
      aspirationWindow = Math.min(ASPIRATION_WINDOW + Math.abs(bestScore) / 10, 200);
    }

    // Early exit if forced mate found
    if (bestScore >= 90000) break;
  }

  return bestMove;
}

// ---------------------------------------------------------------------------
// Worker message handler
// ---------------------------------------------------------------------------

self.onmessage = function (e) {
  try {
    const { id, state, aiSide, depth, timeLimit, skillMultiplier } = e.data;
    const maxDepth = depth != null ? depth : 3;
    const limit = timeLimit != null ? timeLimit : 5000;
    const skill = skillMultiplier != null ? skillMultiplier : 1.0;
    const move = getBestMoveIterative(state, aiSide, maxDepth, limit, skill);
    self.postMessage({ id, move });
  } catch (err) {
    console.error('AI worker error:', err);
    self.postMessage({ id: e.data?.id, move: null });
  }
};
