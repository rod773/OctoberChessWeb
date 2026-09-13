import { Piece } from '../Piece';
import { MoveList } from '../MoveList';
import { Side } from '../types';
import { Rook } from './Rook';
import { Bishop } from './Bishop';

export class Queen extends Piece {
  constructor(side: Side) {
    super(side, 'Queen');
  }

  getMoves(check: boolean): MoveList {
    const list = new MoveList(this.getBoard(), check);
    Rook.getMoves(this, list);
    Bishop.getMoves(this, list);
    return list;
  }
}
