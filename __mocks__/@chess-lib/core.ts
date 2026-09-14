export const Colors = {
  WHITE: 'white',
  BLACK: 'black',
};

export const GameStatusKinds = {
  ONGOING: 'ongoing',
  WHITE_WIN: 'white wins',
  BLACK_WIN: 'black wins',
  STALEMATE: 'stale mate',
};

class MockTile {
  piece: any = null;
  name: string;
  col: number;
  row: number;

  constructor(name: string, col: number, row: number) {
    this.name = name;
    this.col = col;
    this.row = row;
  }
}

class MockBoard {
  tiles: MockTile[][] = [];

  constructor() {
    const files = 'ABCDEFGH';
    for (let row = 0; row < 8; row++) {
      this.tiles[row] = [];
      for (let col = 0; col < 8; col++) {
        this.tiles[row][col] = new MockTile(`${files[col]}${row + 1}`, col, row);
      }
    }
    this.setupInitialPosition();
  }

  setupInitialPosition() {
    const backRow = ['Rook', 'Knight', 'Bishop', 'Queen', 'King', 'Bishop', 'Knight', 'Rook'];
    // Black pieces (row 7 = rank 8)
    for (let col = 0; col < 8; col++) {
      this.tiles[7][col].piece = { name: backRow[col], color: Colors.BLACK, moved: false };
      this.tiles[6][col].piece = { name: 'Pawn', color: Colors.BLACK, moved: false };
    }
    // White pieces (row 0 = rank 1)
    for (let col = 0; col < 8; col++) {
      this.tiles[0][col].piece = { name: backRow[col], color: Colors.WHITE, moved: false };
      this.tiles[1][col].piece = { name: 'Pawn', color: Colors.WHITE, moved: false };
    }
  }

  tileAt(col: number, row: number): MockTile {
    return this.tiles[row][col];
  }

  tileAtName(name: string): MockTile {
    const col = name.charCodeAt(0) - 65;
    const row = parseInt(name[1]) - 1;
    return this.tiles[row][col];
  }
}

export class Game {
  board: MockBoard;
  turnColor: string = Colors.WHITE;
  status: string = GameStatusKinds.ONGOING;
  history: any = {
    length: 0,
    last: null,
  };

  constructor() {
    this.board = new MockBoard();
  }

  tryMove(fromTile: MockTile, toTile: MockTile, promoteTo?: string): string {
    const piece = fromTile.piece;
    if (!piece) return this.status;

    // Handle castling
    if (piece.name === 'King' && Math.abs(toTile.col - fromTile.col) === 2) {
      const row = fromTile.row;
      if (toTile.col === 6) {
        // Kingside
        const rookTile = this.board.tiles[row][7];
        const rookDest = this.board.tiles[row][5];
        rookDest.piece = rookTile.piece;
        rookTile.piece = null;
      } else if (toTile.col === 2) {
        // Queenside
        const rookTile = this.board.tiles[row][0];
        const rookDest = this.board.tiles[row][3];
        rookDest.piece = rookTile.piece;
        rookTile.piece = null;
      }
    }

    // Move piece
    toTile.piece = { ...piece, moved: true };
    fromTile.piece = null;

    // Handle promotion
    if (promoteTo) {
      toTile.piece.name = promoteTo;
    }

    this.turnColor = this.turnColor === Colors.WHITE ? Colors.BLACK : Colors.WHITE;
    return this.status;
  }

  getLegalMoves(fromTile: MockTile): MockTile[] {
    if (!fromTile.piece) return [];

    const piece = fromTile.piece;
    const moves: MockTile[] = [];
    const col = fromTile.col;
    const row = fromTile.row;
    const dir = piece.color === Colors.WHITE ? 1 : -1;

    if (piece.name === 'Pawn') {
      // Forward one
      const fwd = this.board.tiles[row + dir]?.[col];
      if (fwd && !fwd.piece) {
        moves.push(fwd);
        // Forward two from start
        const startRow = piece.color === Colors.WHITE ? 1 : 6;
        if (row === startRow) {
          const fwd2 = this.board.tiles[row + dir * 2]?.[col];
          if (fwd2 && !fwd2.piece) moves.push(fwd2);
        }
      }
      // Captures
      for (const dc of [-1, 1]) {
        const target = this.board.tiles[row + dir]?.[col + dc];
        if (target && target.piece && target.piece.color !== piece.color) {
          moves.push(target);
        }
      }
    } else if (piece.name === 'Knight') {
      const offsets = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
      for (const [dr, dc] of offsets) {
        const target = this.board.tiles[row + dr]?.[col + dc];
        if (target && (!target.piece || target.piece.color !== piece.color)) {
          moves.push(target);
        }
      }
    } else if (piece.name === 'King') {
      const offsets = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      for (const [dr, dc] of offsets) {
        const target = this.board.tiles[row + dr]?.[col + dc];
        if (target && (!target.piece || target.piece.color !== piece.color)) {
          moves.push(target);
        }
      }
      // Castling
      if (!piece.moved) {
        // Kingside
        const f1 = this.board.tiles[row][5];
        const g1 = this.board.tiles[row][6];
        if (!f1.piece && !g1.piece) moves.push(g1);
        // Queenside
        const d1 = this.board.tiles[row][3];
        const c1 = this.board.tiles[row][2];
        const b1 = this.board.tiles[row][1];
        if (!d1.piece && !c1.piece && !b1.piece) moves.push(c1);
      }
    } else if (piece.name === 'Rook') {
      const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      for (const [dr, dc] of dirs) {
        let r = row + dr, c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const target = this.board.tiles[r][c];
          if (target.piece) {
            if (target.piece.color !== piece.color) moves.push(target);
            break;
          }
          moves.push(target);
          r += dr; c += dc;
        }
      }
    } else if (piece.name === 'Bishop') {
      const dirs = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dr, dc] of dirs) {
        let r = row + dr, c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const target = this.board.tiles[r][c];
          if (target.piece) {
            if (target.piece.color !== piece.color) moves.push(target);
            break;
          }
          moves.push(target);
          r += dr; c += dc;
        }
      }
    } else if (piece.name === 'Queen') {
      const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dr, dc] of dirs) {
        let r = row + dr, c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const target = this.board.tiles[r][c];
          if (target.piece) {
            if (target.piece.color !== piece.color) moves.push(target);
            break;
          }
          moves.push(target);
          r += dr; c += dc;
        }
      }
    }

    return moves;
  }

  isCheck(color: string): boolean {
    return false;
  }

  static isPromotionMove(fromTile: MockTile, toTile: MockTile): boolean {
    if (!fromTile.piece || fromTile.piece.name !== 'Pawn') return false;
    const targetRow = fromTile.piece.color === Colors.WHITE ? 7 : 0;
    return toTile.row === targetRow;
  }

  static isInPassantMove(fromTile: MockTile, toTile: MockTile): boolean {
    return false;
  }
}
