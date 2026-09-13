/**
 * aiWorkerClient.ts
 *
 * Uses Stockfish 18 WASM engine via UCI protocol.
 * stockfish.js runs directly as the Web Worker (as designed by its authors).
 * Protocol translation (GameState <-> UCI/FEN) happens here on the main thread.
 */

import { GameState, Move, Side } from './chess';

type PendingRequest = {
  resolve: (move: Move | null) => void;
  reject: (err: Error) => void;
};

const PIECE_MAP: Record<string, string> = {
  pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k',
};
const FILES = 'abcdefgh';

function boardToFEN(state: GameState): string {
  const board = state.board;
  let fen = '';
  for (let y = 7; y >= 0; y--) {
    let empty = 0;
    for (let x = 0; x < 8; x++) {
      const p = board[x]?.[y];
      if (p) {
        if (empty > 0) { fen += empty; empty = 0; }
        const ch = PIECE_MAP[p.type] || '?';
        fen += p.side === 'white' ? ch.toUpperCase() : ch;
      } else {
        empty++;
      }
    }
    if (empty > 0) fen += empty;
    if (y > 0) fen += '/';
  }
  fen += ' ' + (state.turn === 'white' ? 'w' : 'b');
  const cr = state.castlingRights;
  let castle = '';
  if (cr.whiteKingside) castle += 'K';
  if (cr.whiteQueenside) castle += 'Q';
  if (cr.blackKingside) castle += 'k';
  if (cr.blackQueenside) castle += 'q';
  fen += ' ' + (castle || '-');
  if (state.enPassantTarget) {
    fen += ' ' + FILES[state.enPassantTarget.x] + (state.enPassantTarget.y + 1);
  } else {
    fen += ' -';
  }
  fen += ' 0 ' + Math.floor(state.moveHistory.length / 2 + 1);
  return fen;
}

function parseUCIMove(uci: string): Move | null {
  if (!uci || uci.length < 4 || uci === 'none') return null;
  return {
    from: { x: uci.charCodeAt(0) - 97, y: parseInt(uci[1]) - 1 },
    to:   { x: uci.charCodeAt(2) - 97, y: parseInt(uci[3]) - 1 },
    promotion: uci.length > 4
      ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[uci[4]] as any || undefined)
      : undefined,
  };
}

function skillToLevel(mul: number): number {
  return Math.round((mul - 1.0) / 0.25 * 20);
}

let worker: Worker | null = null;
let ready = false;
let initPromise: Promise<void> | null = null;
let waitingForReady: (() => void) | null = null;

function getWorker(): Worker {
  if (worker) return worker;

  // stockfish.js runs directly as the worker — it sets up its own onmessage/postMessage
  worker = new Worker('/stockfish.js');

  worker.onmessage = (e: MessageEvent<string>) => {
    const line = typeof e.data === 'string' ? e.data.trim() : '';

    if (line === 'uciok') {
      ready = true;
      if (waitingForReady) { waitingForReady(); waitingForReady = null; }
      return;
    }

    if (line === 'readyok') {
      if (waitingForReady) { waitingForReady(); waitingForReady = null; }
      return;
    }

    // bestmove line — resolve the pending search
    if (line.startsWith('bestmove')) {
      const uciMove = line.split(/\s+/)[1];
      const req = currentRequest;
      currentRequest = null;
      if (req) {
        req.resolve(parseUCIMove(uciMove));
      }
      return;
    }
  };

  worker.onerror = (e: ErrorEvent) => {
    console.error('Stockfish worker error:', e.message);
    if (currentRequest) {
      currentRequest.reject(new Error(`Stockfish worker error: ${e.message}`));
      currentRequest = null;
    }
    worker = null;
    ready = false;
    initPromise = null;
  };

  return worker;
}

let currentRequest: PendingRequest | null = null;

function sendUCI(cmd: string) {
  getWorker().postMessage(cmd);
}

function waitForReady(): Promise<void> {
  return new Promise((resolve) => {
    if (ready) { resolve(); return; }
    waitingForReady = resolve;
    sendUCI('isready');
  });
}

async function ensureReady() {
  if (!initPromise) {
    initPromise = (async () => {
      getWorker();
      sendUCI('uci');
      await waitForReady();
    })();
  }
  await initPromise;
}

export async function getBestMoveAsync(
  state: GameState,
  aiSide: Side,
  depth: number = 3,
  timeLimit: number = 5000,
  skillMultiplier: number = 1.0,
): Promise<Move | null> {
  await ensureReady();

  const fen = boardToFEN(state);
  const skillLevel = Math.max(0, Math.min(20, skillToLevel(skillMultiplier)));

  return new Promise<Move | null>((resolve, reject) => {
    currentRequest = { resolve, reject };

    sendUCI('stop');
    sendUCI('setoption name Skill Level value ' + skillLevel);
    sendUCI('position fen ' + fen);
    sendUCI('go depth ' + depth + ' movetime ' + timeLimit);
  });
}
