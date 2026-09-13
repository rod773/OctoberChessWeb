import { Piece } from '../Piece';
import { Move } from '../Move';
import { MoveList } from '../MoveList';
import { Position, Side } from '../types';

export class Bishop extends Piece {
  constructor(side: Side) {
    super(side, 'Bishop');
  }

  getMoves(check: boolean): MoveList {
    const list = new MoveList(this.getBoard(), check);
    Bishop.getMoves(this, list);
    return list;
  }

  static getMoves(p: Piece, list: MoveList): MoveList {
    const home = p.getPosition();
    let x = home.getX();
    let y = home.getY();

    // Down-left
    while (x >= 0 && y >= 0) {
      --x; --y;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }
    // Up-right
    x = home.getX(); y = home.getY();
    while (x < p.getBoard().getWidth() && y < p.getBoard().getHeight()) {
      ++x; ++y;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }
    // Down-right
    x = home.getX(); y = home.getY();
    while (x >= 0 && y < p.getBoard().getHeight()) {
      --x; ++y;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }
    // Up-left
    x = home.getX(); y = home.getY();
    while (x < p.getBoard().getWidth() && y >= 0) {
      ++x; --y;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }

    return list;
  }
}
