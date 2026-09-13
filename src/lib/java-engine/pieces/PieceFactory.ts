import { Piece } from './Piece';
import { Side } from './types';
import { Queen } from './Queen';

export class PieceFactory {
  static create(name: string, side: Side): Piece | null {
    if (name === 'Queen') return new Queen(side);
    return null;
  }
}
