import { Position } from './types';
import type { Piece } from './Piece';

export class Move {
  private readonly origin: Position | null;
  private readonly destination: Position | null;
  private next: Move | null = null;
  private captured: Piece | null = null;
  private replacement: string | null = null;
  private replacementSide: import('./types').Side | null = null;
  private score: number = 0;

  constructor(orig: Position | null, dest: Position | null) {
    this.destination = dest;
    this.origin = orig;
  }

  static copy(move: Move): Move {
    const m = new Move(move.getOrigin(), move.getDest());
    m.captured = move.getCaptured();
    m.replacement = move.getReplacement();
    m.replacementSide = move.getReplacementSide();
    if (move.getNext() !== null) {
      m.next = Move.copy(move.getNext()!);
    }
    return m;
  }

  setNext(move: Move | null): void { this.next = move; }
  getNext(): Move | null { return this.next; }
  getOrigin(): Position | null { return this.origin; }
  getDest(): Position | null { return this.destination; }
  setCaptured(p: Piece | null): void { this.captured = p; }
  getCaptured(): Piece | null { return this.captured; }
  setReplacement(pieceName: string): void { this.replacement = pieceName; }
  getReplacement(): string | null { return this.replacement; }
  setReplacementSide(side: import('./types').Side): void { this.replacementSide = side; }
  getReplacementSide(): import('./types').Side | null { return this.replacementSide; }
  getScore(): number { return this.score; }
  setScore(newscore: number): void { this.score = newscore; }

  toString(): string {
    return `${this.origin}${this.destination}`;
  }
}
