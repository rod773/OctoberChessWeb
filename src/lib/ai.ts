import { GameState, Move, Side, PieceType } from './chess';
import { 
  getAllValidMoves, 
  applyMoveToState, 
  applyMove,
  isInCheck, 
  opposite,
} from './engine';

const PIECE_VALUES: Record<PieceType, number> = {
  pawn: 100,
  knight: 320,
  bishop: 330,
  rook: 500,
  queen: 900,
  king: 20000,
};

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

function getPieceSquareValue(type: PieceType, x: number, y: number, side: Side): number {
  const table = (() => {
    switch (type) {
      case 'pawn': return PAWN_TABLE;
      case 'knight': return KNIGHT_TABLE;
      case 'bishop': return BISHOP_TABLE;
      case 'rook': return ROOK_TABLE;
      case 'queen': return QUEEN_TABLE;
      case 'king': return KING_MIDDLE_TABLE;
    }
  })();
  
  const row = side === 'white' ? 7 - y : y;
  return table[row][x];
}

function countMaterial(state: GameState, side: Side): number {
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

function evaluate(state: GameState, aiSide: Side): number {
  let score = 0;
  
  // Center control bonus
  const CENTER_SQUARES = [{x:3,y:3},{x:3,y:4},{x:4,y:3},{x:4,y:4}];
  
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (!piece) continue;
      
      const val = PIECE_VALUES[piece.type];
      const sign = piece.side === aiSide ? 1 : -1;
      
      // Material + PST
      score += sign * (val + getPieceSquareValue(piece.type, x, y, piece.side));
      
      // Center control for pieces
      if (piece.type !== 'pawn' && piece.type !== 'king') {
        if (CENTER_SQUARES.some(sq => sq.x === x && sq.y === y)) {
          score += sign * 15;
        }
      }
      
      // Pawn structure
      if (piece.type === 'pawn') {
        // Doubled pawns penalty
        let sameFile = 0;
        for (let ry = 0; ry < 8; ry++) {
          const rp = state.board[x][ry];
          if (rp && rp.type === 'pawn' && rp.side === piece.side && ry !== y) sameFile++;
        }
        score += sign * (-5 * sameFile);
        
        // Passed pawn bonus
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
          score += sign * (advancement * 5);
        }
      }
      
      // Bishop pair
      if (piece.type === 'bishop') {
        let bishopCount = 0;
        for (let ry = 0; ry < 8; ry++) {
          for (let rx = 0; rx < 8; rx++) {
            const bp = state.board[rx][ry];
            if (bp && bp.type === 'bishop' && bp.side === piece.side) bishopCount++;
          }
        }
        if (bishopCount >= 2) score += sign * 25;
      }
      
      // Rook on open file
      if (piece.type === 'rook') {
        let pawnsOnFile = 0;
        for (let ry = 0; ry < 8; ry++) {
          const rp = state.board[x][ry];
          if (rp && rp.type === 'pawn') pawnsOnFile++;
        }
        if (pawnsOnFile === 0) score += sign * 20;
        else if (pawnsOnFile === 1) score += sign * 10;
      }
      
      // King safety
      if (piece.type === 'king') {
        let pawnShield = 0;
        for (let dx2 = -1; dx2 <= 1; dx2++) {
          for (let dy2 = -1; dy2 <= 1; dy2++) {
            const kx = x + dx2, ky = y + (piece.side === 'white' ? 1 : -1);
            if (kx >= 0 && kx <= 7 && ky >= 0 && ky <= 7) {
              const kp = state.board[kx][ky];
              if (kp && kp.type === 'pawn' && kp.side === piece.side) pawnShield++;
            }
          }
        }
        score += sign * (pawnShield * 8);
      }
    }
  }
  
  // Mobility (count of legal moves)
  const aiMoves = getAllValidMoves(state, aiSide).length;
  const oppMoves = getAllValidMoves(state, opposite(aiSide)).length;
  score += (aiMoves - oppMoves) * 3;
  
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    let scoreA = 0;
    let scoreB = 0;
    if (a.captured) scoreA += PIECE_VALUES[a.captured.type];
    if (b.captured) scoreB += PIECE_VALUES[b.captured.type];
    if (a.promotion) scoreA += PIECE_VALUES[a.promotion];
    if (b.promotion) scoreB += PIECE_VALUES[b.promotion];
    if (a.castling) scoreA += 50;
    if (b.castling) scoreB += 50;
    return scoreB - scoreA;
  });
}

function minimax(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  aiSide: Side,
  maximizing: boolean
): number {
  if (depth === 0) {
    return evaluate(state, aiSide);
  }
  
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
      const eval_ = minimax(newState, depth - 1, alpha, beta, aiSide, false);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      const newState = applyMoveToState(state, move);
      const eval_ = minimax(newState, depth - 1, alpha, beta, aiSide, true);
      minEval = Math.min(minEval, eval_);
      beta = Math.min(beta, eval_);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function getBestMove(state: GameState, aiSide: Side, depth: number = 3): Move | null {
  const moves = orderMoves(getAllValidMoves(state, aiSide));
  
  if (moves.length === 0) return null;
  
  let bestMove: Move | null = null;
  let bestScore = -Infinity;
  
  for (const move of moves) {
    const newState = applyMoveToState(state, move);
    const score = minimax(newState, depth - 1, -Infinity, Infinity, aiSide, false);
    
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  
  return bestMove;
}
