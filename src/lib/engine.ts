import { Game, Colors, GameStatusKinds, PromotionMove } from '@chess-lib/core';
import type { Piece, Position, Move, Side, PieceType, GameState } from './chess';

function sideToColor(side: Side): Colors {
  return side === 'white' ? Colors.WHITE : Colors.BLACK;
}

function colorToSide(color: Colors): Side {
  return color === Colors.WHITE ? 'white' : 'black';
}

function posToTileName(pos: Position): `${string}${string}` {
  return `${String.fromCharCode(65 + pos.x)}${pos.y + 1}`;
}

function tileNameToPos(name: string): Position {
  return {
    x: name.charCodeAt(0) - 65,
    y: parseInt(name[1]) - 1,
  };
}

function boardToArray(game: Game): (Piece | null)[][] {
  const board: (Piece | null)[][] = Array(8).fill(null).map(() => Array(8).fill(null));
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const tile = game.board.tileAt(x, y);
      if (tile.piece) {
        board[x][y] = {
          type: tile.piece.name.toLowerCase() as PieceType,
          side: colorToSide(tile.piece.color),
          moved: tile.piece.moved,
        };
      }
    }
  }
  return board;
}

function getMoveInfo(game: Game, fromPos: Position, toPos: Position): {
  captured?: Piece;
  promotion?: PieceType;
  castling?: 'kingside' | 'queenside';
  enPassant?: boolean;
} {
  const info: ReturnType<typeof getMoveInfo> = {};
  const fromName = posToTileName(fromPos);
  const toName = posToTileName(toPos);

  const fromTile = game.board.tileAtName(fromName as any);
  const toTile = game.board.tileAtName(toName as any);

  if (!fromTile.piece) return info;

  const piece = fromTile.piece;
  const targetTile = game.board.tileAt(toTile.col, toTile.row);

  if (targetTile.piece) {
    info.captured = {
      type: targetTile.piece.name.toLowerCase() as PieceType,
      side: colorToSide(targetTile.piece.color),
      moved: targetTile.piece.moved,
    };
  }

  if (piece.name === 'Pawn' && Game.isPromotionMove(fromTile, toTile)) {
    info.promotion = 'queen';
  }

  if (piece.name === 'King' && Math.abs(toPos.x - fromPos.x) === 2) {
    info.castling = toPos.x > fromPos.x ? 'kingside' : 'queenside';
  }

  if (piece.name === 'Pawn' && Game.isInPassantMove(fromTile, toTile)) {
    info.enPassant = true;
    const capturedPos = { x: toPos.x, y: fromPos.y };
    const capturedTile = game.board.tileAt(capturedPos.x, capturedPos.y);
    if (capturedTile.piece) {
      info.captured = {
        type: capturedTile.piece.name.toLowerCase() as PieceType,
        side: colorToSide(capturedTile.piece.color),
        moved: capturedTile.piece.moved,
      };
    }
  }

  return info;
}

export function createInitialState(): GameState {
  const game = new Game();
  return {
    board: boardToArray(game),
    turn: 'white',
    moveHistory: [],
    castlingRights: {
      whiteKingside: true,
      whiteQueenside: true,
      blackKingside: true,
      blackQueenside: true,
    },
    enPassantTarget: null,
    _game: game,
  };
}

export function getPiece(board: (Piece | null)[][], pos: Position): Piece | null {
  if (pos.x < 0 || pos.x > 7 || pos.y < 0 || pos.y > 7) return null;
  return board[pos.x][pos.y];
}

export function isInCheck(state: GameState, side: Side): boolean {
  return state._game.isCheck(sideToColor(side));
}

export function applyMoveToState(state: GameState, move: Move): GameState {
  const game = state._game;
  const fromName = posToTileName(move.from);
  const toName = posToTileName(move.to);
  const fromTile = game.board.tileAtName(fromName as any);
  const toTile = game.board.tileAtName(toName as any);

  if (move.promotion) {
    const promoMap: Record<string, 'Queen' | 'Rook' | 'Bishop' | 'Knight'> = {
      queen: 'Queen', rook: 'Rook', bishop: 'Bishop', knight: 'Knight',
    };
    game.tryMove(fromTile, toTile, promoMap[move.promotion]);
  } else {
    game.tryMove(fromTile, toTile);
  }

  const board = boardToArray(game);
  const turn = colorToSide(game.turnColor);

  let enPassantTarget: Position | null = null;
  if (game.history.length > 0) {
    const lastMove = game.history.last;
    if (lastMove) {
      const meta = lastMove.metadata[0];
      if (meta && meta.movedPieceName === 'Pawn') {
        const from = tileNameToPos(meta.from);
        const to = tileNameToPos(meta.to);
        if (Math.abs(to.y - from.y) === 2) {
          enPassantTarget = { x: to.x, y: (from.y + to.y) / 2 };
        }
      }
    }
  }

  const newRights = { ...state.castlingRights };
  const piece = state.board[move.from.x][move.from.y];
  if (piece) {
    if (piece.type === 'king') {
      if (piece.side === 'white') { newRights.whiteKingside = false; newRights.whiteQueenside = false; }
      else { newRights.blackKingside = false; newRights.blackQueenside = false; }
    }
    if (piece.type === 'rook') {
      if (piece.side === 'white') {
        if (move.from.x === 0 && move.from.y === 0) newRights.whiteQueenside = false;
        if (move.from.x === 7 && move.from.y === 0) newRights.whiteKingside = false;
      } else {
        if (move.from.x === 0 && move.from.y === 7) newRights.blackQueenside = false;
        if (move.from.x === 7 && move.from.y === 7) newRights.blackKingside = false;
      }
    }
  }
  if (move.to.x === 0 && move.to.y === 0) newRights.whiteQueenside = false;
  if (move.to.x === 7 && move.to.y === 0) newRights.whiteKingside = false;
  if (move.to.x === 0 && move.to.y === 7) newRights.blackQueenside = false;
  if (move.to.x === 7 && move.to.y === 7) newRights.blackKingside = false;

  return {
    board,
    turn,
    moveHistory: [...state.moveHistory, move],
    castlingRights: newRights,
    enPassantTarget,
    _game: game,
  };
}

export function getValidMoves(state: GameState, pos: Position): Move[] {
  const game = state._game;
  const fromName = posToTileName(pos);
  const fromTile = game.board.tileAtName(fromName as any);
  const piece = getPiece(state.board, pos);

  const legalTiles = game.getLegalMoves(fromTile);
  const moves: Move[] = [];

  for (const toTile of legalTiles) {
    const toPos = tileNameToPos(toTile.name);
    const targetPiece = getPiece(state.board, toPos);

    const move: Move = { from: pos, to: toPos };
    if (targetPiece) move.captured = targetPiece;

    if (piece && piece.type === 'pawn' && Game.isPromotionMove(fromTile, toTile)) {
      move.promotion = 'queen';
    }

    if (piece && piece.type === 'king') {
      if (Math.abs(toPos.x - pos.x) === 2) {
        move.castling = toPos.x > pos.x ? 'kingside' : 'queenside';
      }
    }

    if (piece && piece.type === 'pawn' && Game.isInPassantMove(fromTile, toTile)) {
      move.enPassant = true;
      move.captured = getPiece(state.board, { x: toPos.x, y: pos.y }) || undefined;
    }

    moves.push(move);
  }

  return moves;
}

export function isCheckmate(state: GameState, side: Side): boolean {
  const game = state._game;
  const status = game.status;

  // Primary: check library status
  if (side === 'white' && status === GameStatusKinds.BLACK_WIN) return true;
  if (side === 'black' && status === GameStatusKinds.WHITE_WIN) return true;

  // Fallback: independent verification using legal moves
  // Checkmate = in check AND no legal moves
  if (isInCheck(state, side)) {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const tile = game.board.tileAt(x, y);
        if (tile.piece && tile.piece.color === sideToColor(side)) {
          const legalMoves = game.getLegalMoves(tile);
          if (legalMoves.length > 0) return false;
        }
      }
    }
    return true;
  }

  return false;
}

export function isStalemate(state: GameState, side: Side): boolean {
  const game = state._game;
  const status = game.status;

  // Primary: check library status
  if (status === GameStatusKinds.STALEMATE) return true;

  // Fallback: independent verification
  // Stalemate = NOT in check AND no legal moves
  if (!isInCheck(state, side)) {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const tile = game.board.tileAt(x, y);
        if (tile.piece && tile.piece.color === sideToColor(side)) {
          const legalMoves = game.getLegalMoves(tile);
          if (legalMoves.length > 0) return false;
        }
      }
    }
    return true;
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
