import { Piece, Position, Move, Side, PieceType, GameState } from './chess';

export function createInitialBoard(): (Piece | null)[][] {
  const board: (Piece | null)[][] = Array(8).fill(null).map(() => Array(8).fill(null));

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
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.side === attackerSide) {
        const moves = getRawMoves(board, { x, y }, attackerSide, null, {
          whiteKingside: false, whiteQueenside: false, blackKingside: false, blackQueenside: false
        });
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

export function getRawMoves(board: (Piece | null)[][], pos: Position, side: Side, enPassantTarget: Position | null, castlingRights: GameState['castlingRights']): Move[] {
  const piece = getPiece(board, pos);
  if (!piece) return [];

  let moves: Move[] = [];

  switch (piece.type) {
    case 'pawn':
      moves = getPawnMoves(board, pos, piece.side, enPassantTarget);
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
      moves = getKingMoves(board, pos, piece.side, castlingRights);
      break;
  }

  return moves;
}

function getPawnMoves(board: (Piece | null)[][], pos: Position, side: Side, enPassantTarget: Position | null): Move[] {
  const moves: Move[] = [];
  const direction = side === 'white' ? 1 : -1;
  const startRow = side === 'white' ? 1 : 6;
  const promotionRow = side === 'white' ? 7 : 0;

  const forward = { x: pos.x, y: pos.y + direction };
  if (isInBounds(forward) && !getPiece(board, forward)) {
    if (forward.y === promotionRow) {
      moves.push({ from: pos, to: forward, promotion: 'queen' });
      moves.push({ from: pos, to: forward, promotion: 'rook' });
      moves.push({ from: pos, to: forward, promotion: 'bishop' });
      moves.push({ from: pos, to: forward, promotion: 'knight' });
    } else {
      moves.push({ from: pos, to: forward });
    }

    if (pos.y === startRow) {
      const doubleForward = { x: pos.x, y: pos.y + 2 * direction };
      if (isInBounds(doubleForward) && !getPiece(board, doubleForward)) {
        moves.push({ from: pos, to: doubleForward });
      }
    }
  }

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

      if (enPassantTarget && capturePos.x === enPassantTarget.x && capturePos.y === enPassantTarget.y) {
        const capturedPawn = getPiece(board, { x: capturePos.x, y: pos.y });
        if (capturedPawn && capturedPawn.type === 'pawn' && capturedPawn.side !== side) {
          moves.push({ from: pos, to: capturePos, captured: capturedPawn, enPassant: true });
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

function getKingMoves(board: (Piece | null)[][], pos: Position, side: Side, castlingRights: GameState['castlingRights']): Move[] {
  const moves: Move[] = [];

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

  const baseRow = side === 'white' ? 0 : 7;
  if (pos.x === 4 && pos.y === baseRow) {
    const isKingside = side === 'white' ? castlingRights.whiteKingside : castlingRights.blackKingside;
    const isQueenside = side === 'white' ? castlingRights.whiteQueenside : castlingRights.blackQueenside;

    if (isKingside) {
      const rook = getPiece(board, { x: 7, y: baseRow });
      if (rook && rook.type === 'rook' && !rook.moved &&
          !getPiece(board, { x: 5, y: baseRow }) &&
          !getPiece(board, { x: 6, y: baseRow }) &&
          !isSquareAttackedBy(board, pos, opposite(side)) &&
          !isSquareAttackedBy(board, { x: 5, y: baseRow }, opposite(side)) &&
          !isSquareAttackedBy(board, { x: 6, y: baseRow }, opposite(side))) {
        moves.push({ from: pos, to: { x: 6, y: baseRow }, castling: 'kingside' });
      }
    }

    if (isQueenside) {
      const rook = getPiece(board, { x: 0, y: baseRow });
      if (rook && rook.type === 'rook' && !rook.moved &&
          !getPiece(board, { x: 3, y: baseRow }) &&
          !getPiece(board, { x: 2, y: baseRow }) &&
          !getPiece(board, { x: 1, y: baseRow }) &&
          !isSquareAttackedBy(board, pos, opposite(side)) &&
          !isSquareAttackedBy(board, { x: 3, y: baseRow }, opposite(side)) &&
          !isSquareAttackedBy(board, { x: 2, y: baseRow }, opposite(side))) {
        moves.push({ from: pos, to: { x: 2, y: baseRow }, castling: 'queenside' });
      }
    }
  }

  return moves;
}

export function applyMove(board: (Piece | null)[][], move: Move): (Piece | null)[][] {
  const newBoard = cloneBoard(board);
  const piece = newBoard[move.from.x][move.from.y];

  if (!piece) return newBoard;

  if (move.enPassant) {
    const capturedY = move.from.y;
    newBoard[move.to.x][capturedY] = null;
  }

  if (move.castling) {
    const baseRow = piece.side === 'white' ? 0 : 7;
    if (move.castling === 'kingside') {
      const rook = newBoard[7][baseRow];
      newBoard[5][baseRow] = rook ? { ...rook, moved: true } : null;
      newBoard[7][baseRow] = null;
    } else {
      const rook = newBoard[0][baseRow];
      newBoard[3][baseRow] = rook ? { ...rook, moved: true } : null;
      newBoard[0][baseRow] = null;
    }
  }

  newBoard[move.to.x][move.to.y] = { ...piece, moved: true };
  newBoard[move.from.x][move.from.y] = null;

  if (move.promotion) {
    newBoard[move.to.x][move.to.y] = {
      type: move.promotion,
      side: piece.side,
      moved: true,
    };
  }

  return newBoard;
}

export function applyMoveToState(state: GameState, move: Move): GameState {
  const newBoard = applyMove(state.board, move);
  const piece = state.board[move.from.x][move.from.y];

  let enPassantTarget: Position | null = null;
  if (piece && piece.type === 'pawn' && Math.abs(move.to.y - move.from.y) === 2) {
    enPassantTarget = { x: move.from.x, y: (move.from.y + move.to.y) / 2 };
  }

  const newCastlingRights = { ...state.castlingRights };
  if (piece) {
    if (piece.type === 'king') {
      if (piece.side === 'white') {
        newCastlingRights.whiteKingside = false;
        newCastlingRights.whiteQueenside = false;
      } else {
        newCastlingRights.blackKingside = false;
        newCastlingRights.blackQueenside = false;
      }
    }
    if (piece.type === 'rook') {
      if (piece.side === 'white') {
        if (move.from.x === 0 && move.from.y === 0) newCastlingRights.whiteQueenside = false;
        if (move.from.x === 7 && move.from.y === 0) newCastlingRights.whiteKingside = false;
      } else {
        if (move.from.x === 0 && move.from.y === 7) newCastlingRights.blackQueenside = false;
        if (move.from.x === 7 && move.from.y === 7) newCastlingRights.blackKingside = false;
      }
    }
  }

  if (move.to.x === 0 && move.to.y === 0) newCastlingRights.whiteQueenside = false;
  if (move.to.x === 7 && move.to.y === 0) newCastlingRights.whiteKingside = false;
  if (move.to.x === 0 && move.to.y === 7) newCastlingRights.blackQueenside = false;
  if (move.to.x === 7 && move.to.y === 7) newCastlingRights.blackKingside = false;

  return {
    board: newBoard,
    turn: opposite(state.turn),
    moveHistory: [...state.moveHistory, move],
    castlingRights: newCastlingRights,
    enPassantTarget,
  };
}

export function getValidMoves(state: GameState, pos: Position): Move[] {
  const piece = getPiece(state.board, pos);
  if (!piece || piece.side !== state.turn) return [];

  const rawMoves = getRawMoves(state.board, pos, piece.side, state.enPassantTarget, state.castlingRights);
  const filtered = rawMoves.filter(move => {
    const newBoard = applyMove(state.board, move);
    return !isInCheck(newBoard, piece.side);
  });

  if ((piece.type === 'knight' || piece.type === 'queen') && rawMoves.length > 0 && filtered.length === 0) {
    const kingPos = findKing(state.board, piece.side);
    const kingInCheck = kingPos ? isInCheck(state.board, piece.side) : false;
    console.log(`[CHESS BUG] Knight at ${pos.x},${pos.y} (${piece.side}): rawMoves=${rawMoves.length}, filtered=0, kingAt=${kingPos?.x},${kingPos?.y}, kingInCheck=${kingInCheck}`);
    console.log(`[CHESS BUG] Raw move targets:`, rawMoves.map(m => `${m.to.x},${m.to.y}`));
    for (const move of rawMoves) {
      const newBoard = applyMove(state.board, move);
      const checkAfter = isInCheck(newBoard, piece.side);
      if (checkAfter) {
        const kp = findKing(newBoard, piece.side);
        const attackers = kp ? findAttackers(newBoard, kp, opposite(piece.side)) : [];
        console.log(`[CHESS BUG]   Move to ${move.to.x},${move.to.y}: kingInCheck=${checkAfter}, kingAt=${kp?.x},${kp?.y}, attackers=`, attackers.map(a => `${a.piece.type}@${a.pos.x},${a.pos.y}`));
      }
    }
  }

  return filtered;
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

function findAttackers(board: (Piece | null)[][], target: Position, attackerSide: Side): { piece: Piece; pos: Position }[] {
  const attackers: { piece: Piece; pos: Position }[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const piece = board[x][y];
      if (piece && piece.side === attackerSide) {
        const moves = getRawMoves(board, { x, y }, attackerSide, null, {
          whiteKingside: false, whiteQueenside: false, blackKingside: false, blackQueenside: false
        });
        if (moves.some(m => m.to.x === target.x && m.to.y === target.y)) {
          attackers.push({ piece, pos: { x, y } });
        }
      }
    }
  }
  return attackers;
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

  if (pieces.length === 0) return true;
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
