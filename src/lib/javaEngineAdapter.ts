/**
 * javaEngineAdapter.ts
 *
 * Bridge between the Java-style chess engine (src/lib/java-engine/)
 * and the existing UI types (src/lib/chess.ts).
 *
 * The UI sends a GameState; we convert it to a Java Board, run the
 * Minimax search, and return a Move in the UI's format.
 */

import { GameState, Move as UIMove, Position as UIPosition, Piece as UIPiece, Side as UISide, PieceType } from '../chess';
import { StandardBoard } from './java-engine/boards/StandardBoard';
import { Board } from './java-engine/Board';
import { Minimax } from './java-engine/Minimax';
import { Side, Position } from './java-engine/types';
import { Move } from './java-engine/Move';
import { Piece } from './java-engine/Piece';

/* ------------------------------------------------------------------ */
/*  UI -> Java conversions                                             */
/* ------------------------------------------------------------------ */

function uiSideToJava(side: UISide): Side {
  return side === 'white' ? Side.WHITE : Side.BLACK;
}

function javaSideToUI(side: Side): UISide {
  return side === Side.WHITE ? 'white' : 'black';
}

function uiPosToJava(pos: UIPosition): Position {
  return new Position(pos.x, pos.y);
}

function javaPosToUI(pos: Position): UIPosition {
  return { x: pos.getX(), y: pos.getY() };
}

function uiPieceTypeToJavaName(type: PieceType): string {
  switch (type) {
    case 'king': return 'King';
    case 'queen': return 'Queen';
    case 'rook': return 'Rook';
    case 'bishop': return 'Bishop';
    case 'knight': return 'Knight';
    case 'pawn': return 'Pawn';
  }
}

/**
 * Convert a UI GameState into a Java StandardBoard.
 */
function stateToBoard(state: GameState): Board {
  const board = new StandardBoard();

  // Clear all pieces from the standard board
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      board.setPiece(x, y, null);
    }
  }

  // Place pieces from UI state
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const uiPiece = state.board[x][y];
      if (uiPiece) {
        const javaSide = uiSideToJava(uiPiece.side);
        const javaPiece = createJavaPiece(uiPieceTypeToJavaName(uiPiece.type), javaSide);
        if (javaPiece) {
          if (uiPiece.moved) javaPiece.incMoved();
          board.setPiece(x, y, javaPiece);
        }
      }
    }
  }

  // Replay move history on the board so undo stack is correct
  // We need to apply the moves so the Java board's internal state matches
  // Actually, we just placed pieces directly, so we need to rebuild the move history.
  // Instead, let's reconstruct the board state from the UI's board array directly.
  // The board is already in the correct state from the UI pieces.

  return board;
}

function createJavaPiece(name: string, side: Side): Piece | null {
  // Lazy import to avoid circular deps
  const { Pawn } = require('./java-engine/pieces/Pawn');
  const { Knight } = require('./java-engine/pieces/Knight');
  const { Bishop } = require('./java-engine/pieces/Bishop');
  const { Rook } = require('./java-engine/pieces/Rook');
  const { Queen } = require('./java-engine/pieces/Queen');
  const { King } = require('./java-engine/pieces/King');

  switch (name) {
    case 'Pawn': return new Pawn(side);
    case 'Knight': return new Knight(side);
    case 'Bishop': return new Bishop(side);
    case 'Rook': return new Rook(side);
    case 'Queen': return new Queen(side);
    case 'King': return new King(side);
    default: return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Main public API                                                    */
/* ------------------------------------------------------------------ */

/**
 * Get the best move for the given side using the Java Minimax engine.
 * Returns a move in the UI format, or null if no moves are available.
 */
export function getJavaEngineBestMove(
  state: GameState,
  aiSide: UISide,
  depth: number = 4,
): UIMove | null {
  const board = stateToBoard(state);
  const javaSide = uiSideToJava(aiSide);

  const minimax = new Minimax({ depth, material: 1.0, safety: 0.0, mobility: 0.1 });
  const bestMove = minimax.takeTurn(board, javaSide);

  if (bestMove === null) return null;

  return javaMoveToUI(bestMove, state);
}

/**
 * Convert a Java Move to a UI Move.
 * Java engine uses linked-list moves for special moves (castling, en passant, promotion).
 */
function javaMoveToUI(javaMove: Move, state: GameState): UIMove {
  const origin = javaMove.getOrigin()!;
  const dest = javaMove.getDest()!;

  const uiMove: UIMove = {
    from: javaPosToUI(origin),
    to: javaPosToUI(dest),
  };

  // Check for capture
  const capturedPiece = state.board[dest.getX()][dest.getY()];
  if (capturedPiece) {
    uiMove.captured = capturedPiece;
  }

  // Handle linked moves (castling, en passant, promotion)
  const next = javaMove.getNext();
  if (next !== null) {
    const nextOrigin = next.getOrigin();
    const nextDest = next.getDest();

    // En passant: next move has origin but no dest (pawn removal)
    if (nextOrigin !== null && nextDest === null) {
      uiMove.enPassant = true;
      // The captured pawn is at (dest.x, origin.y)
      const capturedPawn = state.board[dest.getX()][origin.getY()];
      if (capturedPawn) {
        uiMove.captured = capturedPawn;
      }
    }

    // Promotion: next move has replacement
    const replacement = next.getReplacement();
    if (replacement !== null) {
      switch (replacement) {
        case 'Queen': uiMove.promotion = 'queen'; break;
        case 'Rook': uiMove.promotion = 'rook'; break;
        case 'Bishop': uiMove.promotion = 'bishop'; break;
        case 'Knight': uiMove.promotion = 'knight'; break;
      }
    }

    // Castling: check if king moves 2 squares
    const dx = dest.getX() - origin.getX();
    if (Math.abs(dx) === 2 && state.board[origin.getX()][origin.getY()]?.type === 'king') {
      uiMove.castling = dx > 0 ? 'kingside' : 'queenside';
    }
  }

  return uiMove;
}
