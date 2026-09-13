export enum Side {
  WHITE = 1,
  BLACK = -1,
}

export function oppositeSide(s: Side): Side {
  return s === Side.WHITE ? Side.BLACK : Side.WHITE;
}

export class Position {
  readonly x: number;
  readonly y: number;

  constructor(x: number, y: number);
  constructor(pos: Position, deltaX: number, deltaY: number);
  constructor(xOrPos: number | Position, yOrDelta?: number, deltaY?: number) {
    if (xOrPos instanceof Position) {
      this.x = xOrPos.x + (yOrDelta ?? 0);
      this.y = xOrPos.y + (deltaY ?? 0);
    } else {
      this.x = xOrPos;
      this.y = yOrDelta!;
    }
  }

  getX(): number { return this.x; }
  getY(): number { return this.y; }

  toString(): string {
    return `${String.fromCharCode(97 + this.x)}${this.y + 1}`;
  }

  equals(pos: Position | null): boolean {
    return pos !== null && pos.x === this.x && pos.y === this.y;
  }

  equalsObject(o: unknown): boolean {
    if (this === o) return true;
    if (!(o instanceof Position)) return false;
    return this.equals(o);
  }

  hashCode(): number {
    return this.x ^ (this.y << 16);
  }
}
