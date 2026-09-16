import { Chess, Square } from 'chess.js';
import type { Piece, Position, Move, Side, PieceType, GameState } from './chess';

const PIECE_MAP: Record<string, PieceType> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

const PIECE_MAP_REVERSE: Record<string, string> = {
  pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k',
};

function posToSquare(pos: Position): Square {
  return `${String.fromCharCode(97 + pos.x)}${pos.y + 1}` as Square;
}

function squareToPos(square: Square): Position {
  return {
    x: square.charCodeAt(0) - 97,
    y: parseInt(square[1]) - 1,
  };
}

function boardToArray(chess: Chess): (Piece | null)[][] {
  const board: (Piece | null)[][] = Array(8).fill(null).map(() => Array(8).fill(null));
  const b = chess.board();

  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = b[7 - y][x];
      if (piece) {
        board[x][y] = {
          type: PIECE_MAP[piece.type] || 'pawn',
          side: piece.color === 'w' ? 'white' : 'black',
          moved: false,
        };
      }
    }
  }
  return board;
}

function extractCastlingRights(chess: Chess): GameState['castlingRights'] {
  const fen = chess.fen();
  const castlingPart = fen.split(' ')[2];
  return {
    whiteKingside: castlingPart.includes('K'),
    whiteQueenside: castlingPart.includes('Q'),
    blackKingside: castlingPart.includes('k'),
    blackQueenside: castlingPart.includes('q'),
  };
}

function extractEnPassantTarget(chess: Chess): Position | null {
  const fen = chess.fen();
  const epPart = fen.split(' ')[3];
  if (epPart === '-') return null;
  return squareToPos(epPart as Square);
}

export function createInitialState(): GameState {
  const chess = new Chess();
  return {
    board: boardToArray(chess),
    turn: 'white',
    moveHistory: [],
    castlingRights: extractCastlingRights(chess),
    enPassantTarget: null,
    _chess: chess,
  };
}

export function getPiece(board: (Piece | null)[][], pos: Position): Piece | null {
  if (pos.x < 0 || pos.x > 7 || pos.y < 0 || pos.y > 7) return null;
  return board[pos.x][pos.y];
}

export function isInCheck(state: GameState, side: Side): boolean {
  return state._chess.isCheck();
}

export function applyMoveToState(state: GameState, move: Move): GameState {
  const chess = state._chess;
  const from = posToSquare(move.from);
  const to = posToSquare(move.to);

  const promotionChar = move.promotion
    ? PIECE_MAP_REVERSE[move.promotion]
    : undefined;

  const result = chess.move({ from, to, promotion: promotionChar });
  if (!result) return state;

  const newBoard = boardToArray(chess);

  return {
    board: newBoard,
    turn: chess.turn() === 'w' ? 'white' : 'black',
    moveHistory: [...state.moveHistory, move],
    castlingRights: extractCastlingRights(chess),
    enPassantTarget: extractEnPassantTarget(chess),
    _chess: chess,
  };
}

export function getValidMoves(state: GameState, pos: Position): Move[] {
  const chess = state._chess;
  const square = posToSquare(pos);
  const legalMoves = chess.moves({ square, verbose: true });

  return legalMoves.map((m) => {
    const toPos = squareToPos(m.to as Square);
    const move: Move = { from: pos, to: toPos };

    if (m.captured) {
      const capSide = m.color === 'w' ? 'white' : 'black';
      move.captured = {
        type: PIECE_MAP[m.captured] || 'pawn',
        side: capSide,
        moved: false,
      };
    }

    if (m.promotion) {
      move.promotion = PIECE_MAP[m.promotion] || 'queen';
    }

    if (m.san === 'O-O' || m.san === 'O-O-O') {
      move.castling = m.san === 'O-O' ? 'kingside' : 'queenside';
    }

    if (m.piece === 'p' && m.captured && move.from.x !== move.to.x) {
      const targetPiece = getPiece(state.board, toPos);
      if (!targetPiece) {
        move.enPassant = true;
        const capSide = m.color === 'w' ? 'white' : 'black';
        move.captured = {
          type: 'pawn',
          side: capSide,
          moved: false,
        };
      }
    }

    return move;
  });
}

export function isCheckmate(state: GameState, side: Side): boolean {
  const chess = state._chess;
  if (chess.isCheckmate()) {
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    return turn === side;
  }
  return false;
}

export function isStalemate(state: GameState, side: Side): boolean {
  const chess = state._chess;
  if (chess.isStalemate()) {
    const turn = chess.turn() === 'w' ? 'white' : 'black';
    return turn === side;
  }
  return false;
}

export function toAlgebraic(pos: Position): string {
  return `${String.fromCharCode(97 + pos.x)}${pos.y + 1}`;
}

export function fromAlgebraic(algebraic: string): Position {
  return {
    x: algebraic.charCodeAt(0) - 97,
    y: parseInt(algebraic[1]) - 1,
  };
}
