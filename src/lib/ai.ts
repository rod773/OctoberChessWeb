import { GameState, Move, Side, PieceType } from './chess';
import { 
  getAllValidMoves, 
  applyMove, 
  isInCheck, 
  opposite,
  cloneState
} from './engine';

const PIECE_VALUES: Record<PieceType, number> = {
  pawn: 100,
  knight: 320,
  bishop: 330,
  rook: 500,
  queen: 900,
  king: 20000,
};

// Piece-square tables for positional evaluation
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

function evaluate(state: GameState, aiSide: Side): number {
  let score = 0;
  
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (piece) {
        const materialValue = PIECE_VALUES[piece.type];
        const positionValue = getPieceSquareValue(piece.type, x, y, piece.side);
        const value = materialValue + positionValue;
        
        if (piece.side === aiSide) {
          score += value;
        } else {
          score -= value;
        }
      }
    }
  }
  
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    let scoreA = 0;
    let scoreB = 0;
    
    // Prioritize captures
    if (a.captured) scoreA += PIECE_VALUES[a.captured.type];
    if (b.captured) scoreB += PIECE_VALUES[b.captured.type];
    
    // Prioritize promotions
    if (a.promotion) scoreA += PIECE_VALUES[a.promotion];
    if (b.promotion) scoreB += PIECE_VALUES[b.promotion];
    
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
    return 0; // Stalemate
  }
  
  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      const newBoard = applyMove(state.board, move);
      const newState: GameState = {
        ...state,
        board: newBoard,
        turn: opposite(currentSide),
      };
      const eval_ = minimax(newState, depth - 1, alpha, beta, aiSide, false);
      maxEval = Math.max(maxEval, eval_);
      alpha = Math.max(alpha, eval_);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      const newBoard = applyMove(state.board, move);
      const newState: GameState = {
        ...state,
        board: newBoard,
        turn: opposite(currentSide),
      };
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
    const newBoard = applyMove(state.board, move);
    const newState: GameState = {
      ...state,
      board: newBoard,
      turn: opposite(aiSide),
    };
    
    const score = minimax(newState, depth - 1, -Infinity, Infinity, aiSide, false);
    
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  
  return bestMove;
}
