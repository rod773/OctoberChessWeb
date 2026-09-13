import { Piece } from '../Piece';
import { Move } from '../Move';
import { MoveList } from '../MoveList';
import { Position, Side } from '../types';

export class Rook extends Piece {
  constructor(side: Side) {
    super(side, 'Rook');
  }

  getMoves(check: boolean): MoveList {
    const list = new MoveList(this.getBoard(), check);
    Rook.getMoves(this, list);
    return list;
  }

  static getMoves(p: Piece, list: MoveList): MoveList {
    const home = p.getPosition();
    let x = home.getX();
    let y = home.getY();

    // Left
    while (x >= 0) {
      --x;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }
    // Right
    x = home.getX(); y = home.getY();
    while (x < p.getBoard().getWidth()) {
      ++x;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }
    // Down
    x = home.getX(); y = home.getY();
    while (y >= 0) {
      --y;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }
    // Up
    x = home.getX(); y = home.getY();
    while (y < p.getBoard().getHeight()) {
      ++y;
      const pos = new Position(x, y);
      if (!list.addCapture(new Move(home, pos)) || !p.getBoard().isFree(pos)) break;
    }

    return list;
  }
}
