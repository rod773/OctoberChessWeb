import { Board } from '../Board';
import { Piece, Side, Position } from '../types';
import { Pawn } from '../pieces/Pawn';
import { Rook } from '../pieces/Rook';
import { Knight } from '../pieces/Knight';
import { Bishop } from '../pieces/Bishop';
import { Queen } from '../pieces/Queen';
import { King } from '../pieces/King';
import type { MoveList } from '../MoveList';

export class StandardBoard extends Board {
  static readonly WIDTH = 8;
  static readonly HEIGHT = 8;

  constructor() {
    super();
    this.setWidth(8);
    this.setHeight(8);
    this.clear();

    for (let x = 0; x < 8; x++) {
      this.setPiece(x, 1, new Pawn(Side.WHITE));
      this.setPiece(x, 6, new Pawn(Side.BLACK));
    }

    this.setPiece(0, 0, new Rook(Side.WHITE));
    this.setPiece(7, 0, new Rook(Side.WHITE));
    this.setPiece(0, 7, new Rook(Side.BLACK));
    this.setPiece(7, 7, new Rook(Side.BLACK));

    this.setPiece(1, 0, new Knight(Side.WHITE));
    this.setPiece(6, 0, new Knight(Side.WHITE));
    this.setPiece(1, 7, new Knight(Side.BLACK));
    this.setPiece(6, 7, new Knight(Side.BLACK));

    this.setPiece(2, 0, new Bishop(Side.WHITE));
    this.setPiece(5, 0, new Bishop(Side.WHITE));
    this.setPiece(2, 7, new Bishop(Side.BLACK));
    this.setPiece(5, 7, new Bishop(Side.BLACK));

    this.setPiece(3, 0, new Queen(Side.WHITE));
    this.setPiece(3, 7, new Queen(Side.BLACK));

    this.setPiece(4, 0, new King(Side.WHITE));
    this.setPiece(4, 7, new King(Side.BLACK));
  }

  protected createFresh(): Board {
    return new StandardBoard();
  }

  checkmate(side: Side): boolean {
    return this.check(side) && this.moveCountSide(side) === 0;
  }

  stalemate(side: Side): boolean {
    return !this.check(side) && this.moveCountSide(side) === 0;
  }

  moveCountSide(side: Side): number {
    let count = 0;
    for (let y = 0; y < this.getHeight(); y++) {
      for (let x = 0; x < this.getWidth(); x++) {
        const p = this.getPiece(new Position(x, y));
        if (p !== null && p.getSide() === side) {
          count += p.getMoves(true).size();
        }
      }
    }
    return count;
  }

  check(side: Side): boolean {
    const attacker = side === Side.WHITE ? Side.BLACK : Side.WHITE;
    const kingPos = this.findKing(side);
    if (kingPos === null) return false;
    for (let y = 0; y < this.getHeight(); y++) {
      for (let x = 0; x < this.getWidth(); x++) {
        const p = this.getPiece(new Position(x, y));
        if (p !== null && p.getSide() === attacker && p.getMoves(false).containsDest(kingPos)) {
          return true;
        }
      }
    }
    return false;
  }
}
