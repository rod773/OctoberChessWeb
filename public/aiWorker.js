/**
 * aiWorker.js — Chess AI Web Worker (Enhanced v2)
 *
 * Self-contained: all engine + AI logic is inlined here so the worker
 * has no module dependencies and can be served as a plain static file.
 *
 * Enhancements over v1:
 * - MVV-LVA move ordering + killer moves + history heuristic
 * - Transposition table with Zobrist hashing
 * - Improved evaluation: king safety, pawn structure, mobility,
 *   bishop pair bonus, rook on open file, connected rooks
 *
 * Message protocol:
 *   incoming: { id: string, state: GameState, aiSide: 'white'|'black', depth: number, timeLimit: number }
 *   outgoing: { id: string, move: Move | null }
 */

'use strict';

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
// AI — Evaluation
// ---------------------------------------------------------------------------

const PIECE_VALUES = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000 };

const PAWN_TABLE = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 20, 20,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];
const KNIGHT_TABLE = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];
const BISHOP_TABLE = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];
const ROOK_TABLE = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [5, 10, 10, 10, 10, 10, 10,  5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  5,  5,  0,  0,  0],
];
const QUEEN_TABLE = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [-5,  0,  5,  5,  5,  5,  0, -5],
  [0,  0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];
const KING_MIDDLE_TABLE = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [20, 20,  0,  0,  0,  0, 20, 20],
  [20, 30, 10,  0,  0, 10, 30, 20],
];
const KING_END_TABLE = [
  [-50,-40,-30,-20,-20,-30,-40,-50],
  [-30,-20,-10,  0,  0,-10,-20,-30],
  [-30,-10, 20, 30, 30, 20,-10,-30],
  [-30,-10, 30, 40, 40, 30,-10,-30],
  [-30,-10, 30, 40, 40, 30,-10,-30],
  [-30,-10, 20, 30, 30, 20,-10,-30],
  [-30,-30,  0,  0,  0,  0,-30,-30],
  [-50,-30,-30,-30,-30,-30,-30,-50],
];

function getPieceSquareValue(type, x, y, side) {
  const tableMap = {
    pawn: PAWN_TABLE, knight: KNIGHT_TABLE, bishop: BISHOP_TABLE,
    rook: ROOK_TABLE, queen: QUEEN_TABLE,
  };
  const table = tableMap[type];
  if (!table) return 0;
  const row = side === 'white' ? 7 - y : y;
  return table[row][x];
}

function isEndgame(state) {
  let queens = 0, minorMajor = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const p = state.board[x][y];
      if (!p) continue;
      if (p.type === 'queen') queens++;
      else if (p.type !== 'pawn' && p.type !== 'king') minorMajor++;
    }
  }
  return queens === 0 || (queens <= 2 && minorMajor <= 2);
}

function evaluate(state, aiSide) {
  let score = 0;
  const endgame = isEndgame(state);

  let aiPawns = 0, oppPawns = 0;
  let aiBishops = 0, oppBishops = 0;
  let aiKnights = 0, oppKnights = 0;
  let aiRooks = 0, oppRooks = 0;

  // Center control bonus (squares d4, d5, e4, e5)
  const CENTER_SQUARES = [{x:3,y:3},{x:3,y:4},{x:4,y:3},{x:4,y:4}];
  // Extended center (c3-c6, f3-f6)
  const EXTENDED_CENTER = [];
  for (let x = 2; x <= 5; x++) {
    for (let y = 2; y <= 5; y++) {
      EXTENDED_CENTER.push({x, y});
    }
  }

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (!piece) continue;

      const val = PIECE_VALUES[piece.type];
      const sign = piece.side === aiSide ? 1 : -1;

      // Material + PST
      let pst;
      if (piece.type === 'king') {
        pst = endgame ? KING_END_TABLE : KING_MIDDLE_TABLE;
        const row = piece.side === 'white' ? 7 - y : y;
        score += sign * (val + pst[row][x]);
      } else {
        score += sign * (val + getPieceSquareValue(piece.type, x, y, piece.side));
      }

      // Pawn structure
      if (piece.type === 'pawn') {
        if (piece.side === aiSide) aiPawns++; else oppPawns++;
        // Doubled pawns penalty
        let sameFile = 0;
        for (let ry = 0; ry < 8; ry++) {
          const rp = state.board[x][ry];
          if (rp && rp.type === 'pawn' && rp.side === piece.side && ry !== y) sameFile++;
        }
        score += sign * (-5 * sameFile);
        // Passed pawn bonus (increased for advancement)
        let blocked = false;
        for (let ry = y + (piece.side === 'white' ? 1 : -1); ry >= 0 && ry <= 7; ry += (piece.side === 'white' ? 1 : -1)) {
          for (const dx2 of [-1, 0, 1]) {
            const cx = x + dx2;
            if (cx >= 0 && cx <= 7) {
              const cp = state.board[cx][ry];
              if (cp && cp.type === 'pawn' && cp.side !== piece.side) { blocked = true; break; }
            }
          }
          if (blocked) break;
        }
        if (!blocked) {
          const advancement = piece.side === 'white' ? y : 7 - y;
          score += sign * (advancement * 8); // Increased from 5 to 8
        }
        // Isolated pawn penalty
        let hasFriendlyPawnOnAdjacentFiles = false;
        for (const dx2 of [-1, 1]) {
          const adjFile = x + dx2;
          if (adjFile >= 0 && adjFile <= 7) {
            for (let ry = 0; ry < 8; ry++) {
              const rp = state.board[adjFile][ry];
              if (rp && rp.type === 'pawn' && rp.side === piece.side) {
                hasFriendlyPawnOnAdjacentFiles = true;
                break;
              }
            }
          }
          if (hasFriendlyPawnOnAdjacentFiles) break;
        }
        if (!hasFriendlyPawnOnAdjacentFiles) {
          score += sign * (-15); // Isolated pawn penalty
        }
      }

      // Bishop pair
      if (piece.type === 'bishop') {
        if (piece.side === aiSide) aiBishops++; else oppBishops++;
      }

      // Knight outpost bonus
      if (piece.type === 'knight') {
        if (piece.side === aiSide) aiKnights++; else oppKnights++;
        // Check if knight is on an outpost (protected by friendly pawn, not attackable by enemy pawns)
        const isOutpost = (() => {
          // Check if protected by friendly pawn
          const pawnDir = piece.side === 'white' ? -1 : 1;
          for (const dx2 of [-1, 1]) {
            const px = x + dx2, py = y + pawnDir;
            if (px >= 0 && px <= 7 && py >= 0 && py <= 7) {
              const pawn = state.board[px][py];
              if (pawn && pawn.type === 'pawn' && pawn.side === piece.side) return true;
            }
          }
          return false;
        })();
        if (isOutpost) score += sign * 25;
      }

      // Rook on open file
      if (piece.type === 'rook') {
        if (piece.side === aiSide) aiRooks++; else oppRooks++;
        let pawnsOnFile = 0;
        for (let ry = 0; ry < 8; ry++) {
          const rp = state.board[x][ry];
          if (rp && rp.type === 'pawn') pawnsOnFile++;
        }
        if (pawnsOnFile === 0) score += sign * 25;       // open file (increased)
        else if (pawnsOnFile === 1) score += sign * 12;  // semi-open (increased)
      }

      // King safety — penalize exposed king (no friendly pawns nearby)
      if (piece.type === 'king') {
        let pawnShield = 0;
        let attackersNearKing = 0;
        for (let dx2 = -1; dx2 <= 1; dx2++) {
          for (let dy2 = -1; dy2 <= 1; dy2++) {
            const kx = x + dx2, ky = y + (piece.side === 'white' ? 1 : -1);
            if (kx >= 0 && kx <= 7 && ky >= 0 && ky <= 7) {
              const kp = state.board[kx][ky];
              if (kp && kp.type === 'pawn' && kp.side === piece.side) pawnShield++;
            }
          }
        }
        // Count enemy pieces attacking near king
        for (let dx2 = -2; dx2 <= 2; dx2++) {
          for (let dy2 = -2; dy2 <= 2; dy2++) {
            const kx = x + dx2, ky = y + dy2;
            if (kx >= 0 && kx <= 7 && ky >= 0 && ky <= 7) {
              const kp = state.board[kx][ky];
              if (kp && kp.side !== piece.side && kp.type !== 'king') attackersNearKing++;
            }
          }
        }
        score += sign * (pawnShield * 10);
        score -= sign * (attackersNearKing * 5);
      }

      // Center control bonus for pieces (not pawns)
      if (piece.type !== 'pawn' && piece.type !== 'king') {
        if (CENTER_SQUARES.some(sq => sq.x === x && sq.y === y)) {
          score += sign * 15;
        } else if (EXTENDED_CENTER.some(sq => sq.x === x && sq.y === y)) {
          score += sign * 5;
        }
      }
    }
  }

  // Bishop pair bonus
  if (aiBishops >= 2) score += 30;
  if (oppBishops >= 2) score -= 30;

  // Knight pair penalty (reduces mobility)
  if (aiKnights >= 2) score -= 10;
  if (oppKnights >= 2) score += 10;

  // Mobility (pseudo-legal move count — much cheaper than full legal move generation)
  let aiMobility = 0, oppMobility = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (!piece) continue;
      const moves = getRawMoves(state.board, { x, y }, piece.side, state.enPassantTarget, state.castlingRights);
      if (piece.side === aiSide) aiMobility += moves.length;
      else oppMobility += moves.length;
    }
  }
  score += (aiMobility - oppMobility) * 2;

  // Rook on 7th rank bonus (endgame)
  if (endgame) {
    for (let x = 0; x < 8; x++) {
      const rookWhite = state.board[x][6];
      if (rookWhite && rookWhite.type === 'rook' && rookWhite.side === 'white') score += 20;
      const rookBlack = state.board[x][1];
      if (rookBlack && rookBlack.type === 'rook' && rookBlack.side === 'black') score -= 20;
    }
  }

  return score;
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

function getBestMoveIterative(state, aiSide, maxDepth, timeLimit) {
  const deadline = Date.now() + timeLimit;
  const moves = orderMoves(getAllValidMoves(state, aiSide), 0, null);
  if (moves.length === 0) return null;

  let bestMove = moves[0];
  let bestScore = -Infinity;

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
    const { id, state, aiSide, depth, timeLimit } = e.data;
    const maxDepth = depth != null ? depth : 3;
    const limit = timeLimit != null ? timeLimit : 5000;
    const move = getBestMoveIterative(state, aiSide, maxDepth, limit);
    self.postMessage({ id, move });
  } catch (err) {
    console.error('AI worker error:', err);
    self.postMessage({ id: e.data?.id, move: null });
  }
};
