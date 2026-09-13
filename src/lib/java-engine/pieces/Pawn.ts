import { Piece } from './Piece';
import { Move } from './Move';
import { MoveList } from './MoveList';
import { Position, Side } from './types';

export class Pawn extends Piece {
  constructor(side: Side) {
    super(side, 'Pawn');
  }

  getMoves(check: boolean): MoveList {
    const list = new MoveList(this.getBoard(), check);
    const pos = this.getPosition();
    const dir = this.direction();

    const dest = new Position(pos, 0, dir);
    const first = new Move(pos, dest);
    this.addUpgrade(first);
    if (list.addMove(first) && !this.hasMoved()) {
      list.addMove(new Move(pos, new Position(pos, 0, 2 * dir)));
    }

    const captureLeft = new Move(pos, new Position(pos, -1, dir));
    this.addUpgrade(captureLeft);
    list.addCaptureOnly(captureLeft);

    const captureRight = new Move(pos, new Position(pos, 1, dir));
    this.addUpgrade(captureRight);
    list.addCaptureOnly(captureRight);

    const last = this.getBoard().last();
    if (last !== null) {
      const left = new Position(pos, -1, 0);
      const right = new Position(pos, 1, 0);
      const lOrigin = last.getOrigin();
      const lDest = last.getDest();
      if (
        lOrigin && lDest &&
        left.equals(lDest) &&
        lOrigin.getX() === lDest.getX() &&
        lOrigin.getY() === lDest.getY() + dir * 2 &&
        this.getBoard().getPiece(left) instanceof Pawn
      ) {
        const passant = new Move(pos, new Position(pos, -1, dir));
        passant.setNext(new Move(left, null));
        list.addMove(passant);
      } else if (
        lOrigin && lDest &&
        right.equals(lDest) &&
        lOrigin.getX() === lDest.getX() &&
        lOrigin.getY() === lDest.getY() + dir * 2 &&
        this.getBoard().getPiece(right) instanceof Pawn
      ) {
        const passant = new Move(pos, new Position(pos, 1, dir));
        passant.setNext(new Move(right, null));
        list.addMove(passant);
      }
    }

    return list;
  }

  private addUpgrade(move: Move): void {
    const dest = move.getDest();
    if (!dest || dest.getY() !== this.upgradeRow()) return;
    move.setNext(new Move(dest, null));
    const upgrade = new Move(null, dest);
    upgrade.setReplacement('Queen');
    upgrade.setReplacementSide(this.getSide());
    move.getNext()!.setNext(upgrade);
  }

  private direction(): number {
    return this.getSide() === Side.WHITE ? 1 : -1;
  }

  private upgradeRow(): number {
    return this.getSide() === Side.BLACK ? 0 : this.getBoard().getHeight() - 1;
  }
}
