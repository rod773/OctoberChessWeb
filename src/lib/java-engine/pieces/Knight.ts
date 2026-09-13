import { Piece } from '../Piece';
import { Move } from '../Move';
import { MoveList } from '../MoveList';
import { Position, Side } from '../types';
import type { Board } from '../Board';

export class Knight extends Piece {
  static readonly NEAR = 1;
  static readonly FAR = 2;

  constructor(side: Side) {
    super(side, 'Knight');
  }

  getMoves(check: boolean): MoveList {
    const list = new MoveList(this.getBoard(), check);
    Knight.getMoves(this, list);
    return list;
  }

  static getMoves(p: Piece, list: MoveList): MoveList {
    const pos = p.getPosition();
    list.addCapture(new Move(pos, new Position(pos, 1, 2)));
    list.addCapture(new Move(pos, new Position(pos, 2, 1)));
    list.addCapture(new Move(pos, new Position(pos, -2, 1)));
    list.addCapture(new Move(pos, new Position(pos, -2, -1)));
    list.addCapture(new Move(pos, new Position(pos, 2, -1)));
    list.addCapture(new Move(pos, new Position(pos, 1, -2)));
    list.addCapture(new Move(pos, new Position(pos, -1, -2)));
    list.addCapture(new Move(pos, new Position(pos, -1, 2)));
    return list;
  }
}
