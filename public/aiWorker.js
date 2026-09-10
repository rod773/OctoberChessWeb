/**
 * aiWorker.js — Chess AI Web Worker
 *
 * Self-contained: all engine + AI logic is inlined here so the worker
 * has no module dependencies and can be served as a plain static file.
 *
 * Message protocol:
 *   incoming: { id: string, state: GameState, aiSide: 'white'|'black', depth: number }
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
  // King must still be on its starting square (not moved) — we check via castlingRights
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
// AI (ported from src/lib/ai.ts)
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

function getPieceSquareValue(type, x, y, side) {
  const tableMap = {
    pawn: PAWN_TABLE, knight: KNIGHT_TABLE, bishop: BISHOP_TABLE,
    rook: ROOK_TABLE, queen: QUEEN_TABLE, king: KING_MIDDLE_TABLE,
  };
  const table = tableMap[type];
  const row = side === 'white' ? 7 - y : y;
  return table[row][x];
}

function countMaterial(state, side) {
  let score = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (piece && piece.side === side) {
        score += PIECE_VALUES[piece.type] + getPieceSquareValue(piece.type, x, y, piece.side);
      }
    }
  }
  return score;
}

function evaluate(state, aiSide) {
  return countMaterial(state, aiSide) - countMaterial(state, opposite(aiSide));
}

function orderMoves(moves) {
  return moves.sort((a, b) => {
    let scoreA = 0, scoreB = 0;
    if (a.captured) scoreA += PIECE_VALUES[a.captured.type];
    if (b.captured) scoreB += PIECE_VALUES[b.captured.type];
    if (a.promotion) scoreA += PIECE_VALUES[a.promotion];
    if (b.promotion) scoreB += PIECE_VALUES[b.promotion];
    if (a.castling) scoreA += 50;
    if (b.castling) scoreB += 50;
    return scoreB - scoreA;
  });
}

function minimax(state, depth, alpha, beta, aiSide, maximizing, deadline, aborted) {
  if (depth === 0) return evaluate(state, aiSide);
  if (Date.now() > deadline) { aborted.hit = true; return 0; }

  const currentSide = maximizing ? aiSide : opposite(aiSide);
  const moves = orderMoves(getAllValidMoves(state, currentSide));

  if (moves.length === 0) {
    if (isInCheck(state.board, currentSide)) {
      return maximizing ? -100000 + (10 - depth) : 100000 - (10 - depth);
    }
    return 0;
  }

  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      const newState = applyMoveToState(state, move);
      const ev = minimax(newState, depth - 1, alpha, beta, aiSide, false, deadline, aborted);
      if (aborted.hit) return 0;
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      const newState = applyMoveToState(state, move);
      const ev = minimax(newState, depth - 1, alpha, beta, aiSide, true, deadline, aborted);
      if (aborted.hit) return 0;
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

function getBestMoveIterative(state, aiSide, maxDepth, timeLimit) {
  const deadline = Date.now() + timeLimit;
  const moves = orderMoves(getAllValidMoves(state, aiSide));
  if (moves.length === 0) return null;

  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (let depth = 1; depth <= maxDepth; depth++) {
    let currentBest = null;
    let currentScore = -Infinity;
    const aborted = { hit: false };

    for (const move of moves) {
      const newState = applyMoveToState(state, move);
      const score = minimax(newState, depth - 1, -Infinity, Infinity, aiSide, false, deadline, aborted);
      if (aborted.hit) {
        return currentBest || bestMove;
      }
      if (score > currentScore) {
        currentScore = score;
        currentBest = move;
      }
    }

    bestMove = currentBest;
    bestScore = currentScore;

    if (bestScore >= 90000) break;
  }

  return bestMove;
}

// ---------------------------------------------------------------------------
// Worker message handler
// ---------------------------------------------------------------------------

self.onmessage = function (e) {
  const { id, state, aiSide, depth, timeLimit } = e.data;
  const maxDepth = depth != null ? depth : 3;
  const limit = timeLimit != null ? timeLimit : 5000;
  const move = getBestMoveIterative(state, aiSide, maxDepth, limit);
  self.postMessage({ id, move });
};
