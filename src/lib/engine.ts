import { Piece, Position, Move, Side, PieceType, GameState } from './chess';

export function createInitialBoard(): (Piece | null)[][] {
  const board: (Piece | null)[][] = Array(8).fill(null).map(() => Array(8).fill(null));
  
  // White pieces
  board[0][0] = { type: 'rook', side: 'white', moved: false };
  board[1][0] = { type: 'knight', side: 'white', moved: false };
  board[2][0] = { type: 'bishop', side: 'white', moved: false };
  board[3][0] = { type: 'queen', side: 'white', moved: false };
  board[4][0] = { type: 'king', side: 'white', moved: false };
  board[5][0] = { type: 'bishop', side: 'white', moved: false };
  board[6][0] = { type: 'knight', side: 'white', moved: false };
  board[7][0] = { type: 'rook', side: 'white', moved: false };
  
  for (let x = 0; x < 8; x++) {
    board[x][1] = { type: 'pawn', side: 'white', moved: false };
  }
  
  // Black pieces
  board[0][7] = { type: 'rook', side: 'black', moved: false };
  board[1][7] = { type: 'knight', side: 'black', moved: false };
  board[2][7] = { type: 'bishop', side: 'black', moved: false };
  board[3][7] = { type: 'queen', side: 'black', moved: false };
  board[4][7] = { type: 'king', side: 'black', moved: false };
  board[5][7] = { type: 'bishop', side: 'black', moved: false };
  board[6][7] = { type: 'knight', side: 'black', moved: false };
  board[7][7] = { type: 'rook', side: 'black', moved: false };
  
  for (let x = 0; x < 8; x++) {
    board[x][6] = { type: 'pawn', side: 'black', moved: false };
  }
  
  return board;
}

export function createInitialState(): GameState {
  return {
    board: createInitialBoard(),
    turn: 'white',
    moveHistory: [],
    castlingRights: {
      whiteKingside: true,
      whiteQueenside: true,
      blackKingside: true,
      blackQueenside: true,
    },
    enPassantTarget: null,
  };
}

export function cloneBoard(board: (Piece | null)[][]): (Piece | null)[][] {
  return board.map(row => row.map(cell => cell ? { ...cell } : null));
}

export function cloneState(state: GameState): GameState {
  return {
    board: cloneBoard(state.board),
    turn: state.turn,
    moveHistory: [...state.moveHistory],
    castlingRights: { ...state.castlingRights },
    enPassantTarget: state.enPassantTarget ? { ...state.enPassantTarget } : null,
  };
}

export function getPiece(board: (Piece | null)[][], pos: Position): Piece | null {
  if (pos.x < 0 || pos.x > 7 || pos.y < 0 || pos.y > 7) return null;
  return board[pos.x][pos.y];
}

export function isInBounds(pos: Position): boolean {
  return pos.x >= 0 && pos.x <= 7 && pos.y >= 0 && pos.y <= 7;
}

export function opposite(side: Side): Side {
  return side === 'white' ? 'black' : 'white';
}

export function findKing(board: (Piece | null)[][], side: Side): Position | null {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.type === 'king' && piece.side === side) {
        return { x, y };
      }
    }
  }
  return null;
}

export function isSquareAttackedBy(board: (Piece | null)[][], pos: Position, attackerSide: Side): boolean {
  // Check all opponent pieces
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.side === attackerSide) {
        const moves = getRawMoves(board, { x, y }, false);
        if (moves.some(m => m.to.x === pos.x && m.to.y === pos.y)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isInCheck(board: (Piece | null)[][], side: Side): boolean {
  const kingPos = findKing(board, side);
  if (!kingPos) return false;
  return isSquareAttackedBy(board, kingPos, opposite(side));
}

export function getRawMoves(board: (Piece | null)[][], pos: Position, checkFilter: boolean): Move[] {
  const piece = getPiece(board, pos);
  if (!piece) return [];
  
  let moves: Move[] = [];
  
  switch (piece.type) {
    case 'pawn':
      moves = getPawnMoves(board, pos, piece.side);
      break;
    case 'knight':
      moves = getKnightMoves(board, pos, piece.side);
      break;
    case 'bishop':
      moves = getSlidingMoves(board, pos, piece.side, [
        { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }
      ]);
      break;
    case 'rook':
      moves = getSlidingMoves(board, pos, piece.side, [
        { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }
      ]);
      break;
    case 'queen':
      moves = getSlidingMoves(board, pos, piece.side, [
        { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
        { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }
      ]);
      break;
    case 'king':
      moves = getKingMoves(board, pos, piece.side);
      break;
  }
  
  if (checkFilter) {
    return moves.filter(move => {
      const newBoard = applyMove(board, move);
      return !isInCheck(newBoard, piece.side);
    });
  }
  
  return moves;
}

function getPawnMoves(board: (Piece | null)[][], pos: Position, side: Side): Move[] {
  const moves: Move[] = [];
  const direction = side === 'white' ? 1 : -1;
  const startRow = side === 'white' ? 1 : 6;
  const promotionRow = side === 'white' ? 7 : 0;
  
  // Forward move
  const forward = { x: pos.x, y: pos.y + direction };
  if (isInBounds(forward) && !getPiece(board, forward)) {
    if (forward.y === promotionRow) {
      // Promotion
      moves.push({ from: pos, to: forward, promotion: 'queen' });
      moves.push({ from: pos, to: forward, promotion: 'rook' });
      moves.push({ from: pos, to: forward, promotion: 'bishop' });
      moves.push({ from: pos, to: forward, promotion: 'knight' });
    } else {
      moves.push({ from: pos, to: forward });
    }
    
    // Double forward from start
    if (pos.y === startRow) {
      const doubleForward = { x: pos.x, y: pos.y + 2 * direction };
      if (isInBounds(doubleForward) && !getPiece(board, doubleForward)) {
        moves.push({ from: pos, to: doubleForward });
      }
    }
  }
  
  // Captures
  for (const dx of [-1, 1]) {
    const capturePos = { x: pos.x + dx, y: pos.y + direction };
    if (isInBounds(capturePos)) {
      const target = getPiece(board, capturePos);
      if (target && target.side !== side) {
        if (capturePos.y === promotionRow) {
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'queen' });
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'rook' });
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'bishop' });
          moves.push({ from: pos, to: capturePos, captured: target, promotion: 'knight' });
        } else {
          moves.push({ from: pos, to: capturePos, captured: target });
        }
      }
    }
  }
  
  return moves;
}

function getKnightMoves(board: (Piece | null)[][], pos: Position, side: Side): Move[] {
  const moves: Move[] = [];
  const offsets = [
    { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 2, y: -1 }, { x: 1, y: -2 },
    { x: -1, y: -2 }, { x: -2, y: -1 }, { x: -2, y: 1 }, { x: -1, y: 2 }
  ];
  
  for (const offset of offsets) {
    const newPos = { x: pos.x + offset.x, y: pos.y + offset.y };
    if (isInBounds(newPos)) {
      const target = getPiece(board, newPos);
      if (!target || target.side !== side) {
        moves.push({ from: pos, to: newPos, captured: target || undefined });
      }
    }
  }
  
  return moves;
}

function getSlidingMoves(board: (Piece | null)[][], pos: Position, side: Side, directions: Position[]): Move[] {
  const moves: Move[] = [];
  
  for (const dir of directions) {
    let current = { x: pos.x + dir.x, y: pos.y + dir.y };
    while (isInBounds(current)) {
      const target = getPiece(board, current);
      if (!target) {
        moves.push({ from: pos, to: { ...current } });
      } else {
        if (target.side !== side) {
          moves.push({ from: pos, to: { ...current }, captured: target });
        }
        break;
      }
      current = { x: current.x + dir.x, y: current.y + dir.y };
    }
  }
  
  return moves;
}

function getKingMoves(board: (Piece | null)[][], pos: Position, side: Side): Move[] {
  const moves: Move[] = [];
  
  // Normal king moves
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const newPos = { x: pos.x + dx, y: pos.y + dy };
      if (isInBounds(newPos)) {
        const target = getPiece(board, newPos);
        if (!target || target.side !== side) {
          moves.push({ from: pos, to: newPos, captured: target || undefined });
        }
      }
    }
  }
  
  return moves;
}

export function applyMove(board: (Piece | null)[][], move: Move): (Piece | null)[][] {
  const newBoard = cloneBoard(board);
  const piece = newBoard[move.from.x][move.from.y];
  
  if (!piece) return newBoard;
  
  // Handle en passant capture
  if (move.enPassant) {
    const capturedY = move.from.y;
    newBoard[move.to.x][capturedY] = null;
  }
  
  // Move piece
  newBoard[move.to.x][move.to.y] = { ...piece, moved: true };
  newBoard[move.from.x][move.from.y] = null;
  
  // Handle promotion
  if (move.promotion) {
    newBoard[move.to.x][move.to.y] = {
      type: move.promotion,
      side: piece.side,
      moved: true,
    };
  }
  
  return newBoard;
}

export function getValidMoves(state: GameState, pos: Position): Move[] {
  const piece = getPiece(state.board, pos);
  if (!piece || piece.side !== state.turn) return [];
  
  const moves = getRawMoves(state.board, pos, true);
  
  return moves;
}

export function getAllValidMoves(state: GameState, side: Side): Move[] {
  const moves: Move[] = [];
  
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = state.board[x][y];
      if (piece && piece.side === side) {
        const pieceMoves = getValidMoves(state, { x, y });
        moves.push(...pieceMoves);
      }
    }
  }
  
  return moves;
}

export function isCheckmate(state: GameState, side: Side): boolean {
  if (!isInCheck(state.board, side)) return false;
  const moves = getAllValidMoves(state, side);
  return moves.length === 0;
}

export function isStalemate(state: GameState, side: Side): boolean {
  if (isInCheck(state.board, side)) return false;
  const moves = getAllValidMoves(state, side);
  return moves.length === 0;
}

export function hasInsufficientMaterial(board: (Piece | null)[][]): boolean {
  const pieces: { type: PieceType; side: Side }[] = [];
  
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.type !== 'king') {
        pieces.push({ type: piece.type, side: piece.side });
      }
    }
  }
  
  // King vs King
  if (pieces.length === 0) return true;
  
  // King + Bishop vs King or King + Knight vs King
  if (pieces.length === 1 && (pieces[0].type === 'bishop' || pieces[0].type === 'knight')) {
    return true;
  }
  
  return false;
}

export function toAlgebraic(pos: Position): string {
  return `${String.fromCharCode(97 + pos.x)}${pos.y + 1}`;
}

export function fromAlgebraic(algebraic: string): Position {
  return {
    x: algebraic.charCodeAt(0) - 97,
    y: parseInt(algebraic[1]) - 1,
  };
}
