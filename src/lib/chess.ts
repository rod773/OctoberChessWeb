import type { Game } from '@chess-lib/core';

export type Side = 'white' | 'black';

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export interface Position {
  x: number;
  y: number;
}

export interface Piece {
  type: PieceType;
  side: Side;
  moved: boolean;
}

export interface Move {
  from: Position;
  to: Position;
  captured?: Piece;
  promotion?: PieceType;
  castling?: 'kingside' | 'queenside';
  enPassant?: boolean;
}

export interface GameState {
  board: (Piece | null)[][];
  turn: Side;
  moveHistory: Move[];
  castlingRights: {
    whiteKingside: boolean;
    whiteQueenside: boolean;
    blackKingside: boolean;
    blackQueenside: boolean;
  };
  enPassantTarget: Position | null;
  _game: Game;
}
