import { Move } from './Move';
import { Position } from './types';
import type { Board } from './Board';

export class MoveList {
  private moves: Move[] = [];
  private board: Board;
  private check: boolean;

  constructor(verifyBoard: Board, checkCheck: boolean = true) {
    this.board = verifyBoard;
    this.check = checkCheck;
  }

  addMove(move: Move): boolean {
    const dest = move.getDest();
    if (dest && this.board.isFree(dest)) {
      if (!this.causesCheck(move)) {
        this.moves.push(move);
        return true;
      }
      return true;
    }
    return false;
  }

  addCapture(move: Move): boolean {
    const origin = move.getOrigin();
    const dest = move.getDest();
    if (!origin || !dest) return false;
    const p = this.board.getPiece(origin);
    if (!p) return false;
    if (this.board.isFree(dest, p.getSide())) {
      if (!this.causesCheck(move)) {
        this.moves.push(move);
        return true;
      }
      return true;
    }
    return false;
  }

  addCaptureOnly(move: Move): boolean {
    const origin = move.getOrigin();
    const dest = move.getDest();
    if (!origin || !dest) return false;
    const p = this.board.getPiece(origin);
    if (!p) return false;
    if (
      this.board.isFree(dest, p.getSide()) &&
      !this.board.isFree(dest) &&
      !this.causesCheck(move)
    ) {
      this.moves.push(move);
      return true;
    }
    return false;
  }

  private causesCheck(move: Move): boolean {
    if (!this.check) return false;
    const origin = move.getOrigin();
    if (!origin) return false;
    const p = this.board.getPiece(origin);
    if (!p) return false;
    this.board.move(move);
    const ret = this.board.check(p.getSide());
    this.board.undo();
    return ret;
  }

  containsDest(pos: Position): boolean {
    return this.moves.some(m => m.getDest()?.equals(pos));
  }

  getMoveByDest(dest: Position): Move | null {
    return this.moves.find(m => m.getDest()?.equals(dest)) ?? null;
  }

  addAll(other: MoveList): void {
    for (const m of other.moves) {
      this.moves.push(m);
    }
  }

  add(move: Move): void {
    this.moves.push(move);
  }

  pop(): Move | null {
    if (this.isEmpty()) return null;
    return this.moves.pop()!;
  }

  peek(): Move | null {
    if (this.isEmpty()) return null;
    return this.moves[this.moves.length - 1];
  }

  isEmpty(): boolean { return this.moves.length === 0; }
  size(): number { return this.moves.length; }

  [Symbol.iterator](): Iterator<Move> {
    let index = 0;
    const moves = this.moves;
    return {
      next(): IteratorResult<Move> {
        if (index < moves.length) {
          return { value: moves[index++], done: false };
        }
        return { value: undefined as any, done: true };
      }
    };
  }

  getAll(): Move[] { return [...this.moves]; }
}
