import { Move } from './Move';
import { MoveList } from './MoveList';
import { Piece } from './Piece';
import { Position, Side } from './types';
import { PieceFactory } from './pieces/PieceFactory';

export abstract class Board {
  private board!: (Piece | null)[][];
  private boardWidth: number = 0;
  private boardHeight: number = 0;
  private moves: MoveList = new MoveList(this);

  clear(): void {
    this.board = Array.from({ length: this.boardWidth }, () =>
      Array.from({ length: this.boardHeight }, () => null)
    );
  }

  abstract checkmate(side: Side): boolean;
  abstract stalemate(side: Side): boolean;
  abstract check(side: Side): boolean;

  checkAny(): boolean {
    return this.check(Side.WHITE) || this.check(Side.BLACK);
  }

  checkmateAny(): boolean {
    return this.checkmate(Side.WHITE) || this.checkmate(Side.BLACK);
  }

  stalemateAny(): boolean {
    return this.stalemate(Side.WHITE) || this.stalemate(Side.BLACK);
  }

  findKing(side: Side): Position | null {
    for (let y = 0; y < this.getHeight(); y++) {
      for (let x = 0; x < this.getWidth(); x++) {
        const pos = new Position(x, y);
        const p = this.getPiece(pos);
        if (p !== null && p instanceof Piece && (p as any).constructor.name === 'King' && p.getSide() === side) {
          return pos;
        }
      }
    }
    return null;
  }

  protected setWidth(width: number): void { this.boardWidth = width; }
  getWidth(): number { return this.boardWidth; }
  protected setHeight(height: number): void { this.boardHeight = height; }
  getHeight(): number { return this.boardHeight; }

  setPiece(x: number, y: number, p: Piece | null): void {
    this.setPiecePos(new Position(x, y), p);
  }

  setPiecePos(pos: Position, p: Piece | null): void {
    this.board[pos.getX()][pos.getY()] = p;
    if (p !== null) {
      p.setPosition(pos);
      p.setBoard(this);
    }
  }

  getPiece(pos: Position): Piece | null {
    if (pos.getX() < 0 || pos.getX() >= this.boardWidth || pos.getY() < 0 || pos.getY() >= this.boardHeight) {
      return null;
    }
    return this.board[pos.getX()][pos.getY()];
  }

  move(move: Move): void {
    this.moves.add(move);
    this.execMove(move);
  }

  private execMove(move: Move | null): void {
    if (move === null) return;
    const a = move.getOrigin();
    const b = move.getDest();
    if (a !== null && b !== null) {
      move.setCaptured(this.getPiece(b));
      this.setPiecePos(b, this.getPiece(a));
      this.setPiecePos(a, null);
      const piece = this.getPiece(b);
      if (piece) {
        piece.setPosition(b);
        piece.incMoved();
      }
    } else if (a !== null && b === null) {
      move.setCaptured(this.getPiece(a));
      this.setPiecePos(a, null);
    } else if (b !== null) {
      const replacement = move.getReplacement();
      const replacementSide = move.getReplacementSide();
      if (replacement && replacementSide !== null) {
        this.setPiecePos(b, PieceFactory.create(replacement, replacementSide));
      }
    }
    this.execMove(move.getNext());
  }

  undo(): void {
    this.execUndo(this.moves.pop());
  }

  private execUndo(move: Move | null): void {
    if (move === null) return;
    this.execUndo(move.getNext());
    const a = move.getOrigin();
    const b = move.getDest();
    if (a !== null && b !== null) {
      this.setPiecePos(a, this.getPiece(b));
      this.setPiecePos(b, move.getCaptured());
      const piece = this.getPiece(a);
      if (piece) {
        piece.setPosition(a);
        piece.decMoved();
      }
    } else if (a !== null && b === null) {
      this.setPiecePos(a, move.getCaptured());
    } else if (b !== null) {
      this.setPiecePos(b, null);
    }
  }

  last(): Move | null {
    return this.moves.peek();
  }

  isEmpty(pos: Position): boolean {
    return this.getPiece(pos) === null;
  }

  isEmptySide(pos: Position, side: Side): boolean {
    const p = this.getPiece(pos);
    if (p === null) return true;
    return p.getSide() !== side;
  }

  inRange(pos: Position): boolean {
    return pos.getX() >= 0 && pos.getY() >= 0 && pos.getX() < this.boardWidth && pos.getY() < this.boardHeight;
  }

  isFree(pos: Position): boolean {
    return this.inRange(pos) && this.isEmpty(pos);
  }

  isFreeSide(pos: Position, side: Side): boolean {
    return this.inRange(pos) && this.isEmptySide(pos, side);
  }

  copy(): Board {
    const fresh = this.createFresh();
    for (const move of this.moves) {
      fresh.move(Move.copy(move));
    }
    return fresh;
  }

  protected abstract createFresh(): Board;

  allMoves(side: Side, check: boolean): MoveList {
    const list = new MoveList(this, false);
    for (let y = 0; y < this.boardHeight; y++) {
      for (let x = 0; x < this.boardWidth; x++) {
        const p = this.board[x][y];
        if (p !== null && p.getSide() === side) {
          list.addAll(p.getMoves(check));
        }
      }
    }
    return list;
  }

  moveCount(): number {
    return this.moves.size();
  }
}
