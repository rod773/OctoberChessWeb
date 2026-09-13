import { Board } from './Board';
import { Move } from './Move';
import { MoveList } from './MoveList';
import { Piece, Side, Position, oppositeSide } from './types';
import { Pawn } from './pieces/Pawn';
import { Knight } from './pieces/Knight';
import { Bishop } from './pieces/Bishop';
import { Rook } from './pieces/Rook';
import { Queen } from './pieces/Queen';
import { King } from './pieces/King';

const PIECE_VALUES: Record<string, number> = {
  Pawn: 100,
  Knight: 320,
  Bishop: 330,
  Rook: 500,
  Queen: 900,
  King: 20000,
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

function getPSTValue(name: string, x: number, y: number, side: Side): number {
  const table = (() => {
    switch (name) {
      case 'Pawn': return PAWN_TABLE;
      case 'Knight': return KNIGHT_TABLE;
      case 'Bishop': return BISHOP_TABLE;
      case 'Rook': return ROOK_TABLE;
      case 'Queen': return QUEEN_TABLE;
      case 'King': return KING_MIDDLE_TABLE;
      default: return null;
    }
  })();
  if (!table) return 0;
  const row = side === Side.WHITE ? 7 - y : y;
  return table[row][x];
}

export interface MinimaxConfig {
  depth: number;
  material: number;
  safety: number;
  mobility: number;
}

const DEFAULT_CONFIG: MinimaxConfig = {
  depth: 4,
  material: 1.0,
  safety: 0.0,
  mobility: 0.1,
};

export class Minimax {
  private side!: Side;
  private bestMove: Move | null = null;
  private values!: Map<string, number>;
  private config: MinimaxConfig;
  private maxDepth: number;
  private wMaterial: number;
  private wSafety: number;
  private wMobility: number;

  constructor(config: MinimaxConfig = DEFAULT_CONFIG) {
    this.config = config;
    this.values = new Map();
    this.values.set('Pawn', PIECE_VALUES.Pawn);
    this.values.set('Knight', PIECE_VALUES.Knight);
    this.values.set('Bishop', PIECE_VALUES.Bishop);
    this.values.set('Rook', PIECE_VALUES.Rook);
    this.values.set('Queen', PIECE_VALUES.Queen);
    this.values.set('King', PIECE_VALUES.King);
    this.maxDepth = config.depth;
    this.wMaterial = config.material;
    this.wSafety = config.safety;
    this.wMobility = config.mobility;
  }

  takeTurn(board: Board, currentSide: Side): Move | null {
    this.side = currentSide;
    const moves = board.allMoves(this.side, true);
    const moveArray = moves.getAll();

    // Shuffle for variety
    for (let i = moveArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [moveArray[i], moveArray[j]] = [moveArray[j], moveArray[i]];
    }

    this.bestMove = null;

    for (const move of moveArray) {
      const callboard = board.copy();
      callboard.move(move);
      const beta = this.bestMove !== null ? -this.bestMove.getScore() : Infinity;
      const v = this.search(callboard, this.maxDepth - 1, oppositeSide(this.side), -Infinity, beta);
      move.setScore(-v);
      if (this.bestMove === null || move.getScore() > this.bestMove.getScore()) {
        this.bestMove = move;
      }
    }

    return this.bestMove;
  }

  private search(b: Board, depth: number, s: Side, alpha: number, beta: number): number {
    if (depth === 0) {
      const v = this.valuate(b);
      return s !== this.side ? -v : v;
    }
    const opps = oppositeSide(s);
    let best = alpha;
    const list = b.allMoves(s, true);
    for (const move of list) {
      b.move(move);
      best = Math.max(best, -this.search(b, depth - 1, opps, -beta, -best));
      b.undo();
      if (beta <= best) return best;
    }
    return best;
  }

  private valuate(b: Board): number {
    const material = this.materialValue(b);
    const kingSafety = this.kingInsafetyValue(b);
    const mobility = this.mobilityValue(b);
    return material * this.wMaterial + kingSafety * this.wSafety + mobility * this.wMobility;
  }

  private materialValue(b: Board): number {
    let value = 0;
    for (let y = 0; y < b.getHeight(); y++) {
      for (let x = 0; x < b.getWidth(); x++) {
        const pos = new Position(x, y);
        const p = b.getPiece(pos);
        if (p !== null) {
          const pieceVal = this.values.get(p.getName()) ?? 0;
          value += pieceVal * p.getSide().valueOf();
        }
      }
    }
    return value * this.side.valueOf();
  }

  private kingInsafetyValue(b: Board): number {
    return this.kingInsafetyFor(b, oppositeSide(this.side)) - this.kingInsafetyFor(b, this.side);
  }

  private kingInsafetyFor(b: Board, s: Side): number {
    const king = b.findKing(s);
    if (king === null) return Infinity;
    const list = new MoveList(b, false);
    const kingPiece = b.getPiece(king);
    if (kingPiece) {
      Rook.getMoves(kingPiece, list);
      Bishop.getMoves(kingPiece, list);
    }
    return list.size();
  }

  private mobilityValue(b: Board): number {
    return b.allMoves(this.side, false).size() - b.allMoves(oppositeSide(this.side), false).size();
  }
}
