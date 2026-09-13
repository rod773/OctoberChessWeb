import { Piece } from '../Piece';
import { Move } from '../Move';
import { MoveList } from '../MoveList';
import { Position, Side, oppositeSide } from '../types';
import type { Board } from '../Board';

export class King extends Piece {
  private enemy: MoveList | null = null;
  private inCheck: boolean | null = null;

  constructor(side: Side) {
    super(side, 'King');
  }

  getMoves(check: boolean): MoveList {
    const list = new MoveList(this.getBoard(), check);
    const pos = this.getPosition();

    for (let y = -1; y <= 1; y++) {
      for (let x = -1; x <= 1; x++) {
        if (x !== 0 || y !== 0) {
          list.addCapture(new Move(pos, new Position(pos, x, y)));
        }
      }
    }

    this.enemy = null;
    this.inCheck = null;

    if (check && !this.hasMoved()) {
      const left = this.castle(-1);
      if (left !== null) list.add(left);
      const right = this.castle(1);
      if (right !== null) list.add(right);
    }

    return list;
  }

  private castle(dir: number): Move | null {
    const dist = Math.floor(this.getBoard().getWidth() / 2) - 2;
    const pos = this.getPosition();
    const max = dir < 0 ? 0 : this.getBoard().getWidth() - 1;
    const rookPos = new Position(max, pos.getY());
    const rook = this.getBoard().getPiece(rookPos);
    if (rook === null || rook.hasMoved()) return null;
    if (this.emptyRow(this.getPosition(), dir, max) && !this.check()) {
      const kpos = new Position(pos, dir * dist, 0);
      const kingDest = new Move(pos, kpos);
      const rpos = new Position(pos, dir * dist - dir, 0);
      const rookDest = new Move(rookPos, rpos);
      kingDest.setNext(rookDest);
      return kingDest;
    }
    return null;
  }

  private emptyRow(start: Position, dir: number, max: number): boolean {
    let i = start.getX() + dir;
    while (i !== max) {
      const pos = new Position(i, start.getY());
      if (this.getBoard().getPiece(pos) !== null || this.enemyMoves().containsDest(pos)) {
        return false;
      }
      i += dir;
    }
    return true;
  }

  private enemyMoves(): MoveList {
    if (this.enemy !== null) return this.enemy;
    this.enemy = this.getBoard().allMoves(oppositeSide(this.getSide()), false);
    return this.enemy;
  }

  private check(): boolean {
    if (this.inCheck !== null) return this.inCheck;
    this.inCheck = this.getBoard().check(this.getSide());
    return this.inCheck;
  }
}
