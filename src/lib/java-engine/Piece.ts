import { Position, Side } from './types';
import type { Board } from './Board';
import type { MoveList } from './MoveList';

export abstract class Piece {
  private side: Side;
  private pos!: Position;
  private board!: Board;
  private moved: number = 0;
  private name: string;

  constructor(owner: Side, pieceName: string) {
    this.side = owner;
    this.name = pieceName;
  }

  abstract getMoves(check: boolean): MoveList;

  setPosition(position: Position): void { this.pos = position; }
  getPosition(): Position { return this.pos; }
  setBoard(surface: Board): void { this.board = surface; }
  getBoard(): Board { return this.board; }
  setSide(owner: Side): void { this.side = owner; }
  getSide(): Side { return this.side; }
  getName(): string { return this.name; }

  hasMoved(): boolean { return this.moved !== 0; }
  incMoved(): void { ++this.moved; }
  decMoved(): void { --this.moved; }
}
