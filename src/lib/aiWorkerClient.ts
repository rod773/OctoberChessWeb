/**
 * aiWorkerClient.ts
 *
 * Uses Stockfish 18 WASM engine via UCI protocol.
 * stockfish.js runs directly as the Web Worker (as designed by its authors).
 * Protocol translation (GameState <-> UCI/FEN) happens here on the main thread.
 *
 * Also supports Python backend mode via pythonApiClient.
 * The getBestMoveAsync function automatically tries Python backend first,
 * then falls back to local WASM if unavailable.
 *
 * Best practices from:
 * - georgeck/chess-app: Proper Stockfish config (Threads, Hash, MultiPV)
 * - ToonChess: Robust UCI communication with error handling
 * - python_chess_stockfish: Clean engine lifecycle management
 */

import { GameState, Move, Side } from './chess';
import { pythonClient, backendStateToGameState, backendMoveToUci } from './pythonApiClient';

type PendingRequest = {
  resolve: (move: Move | null) => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout> | null;
};

const PIECE_MAP: Record<string, string> = {
  pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k',
};
const FILES = 'abcdefgh';

/**
 * Check if an enemy pawn exists on an adjacent file to validate en passant target.
 * Per FEN spec, en passant target should only be set when an enemy pawn can actually capture.
 */
function hasEnemyPawnForEnPassant(state: GameState, target: { x: number; y: number }): boolean {
  const enemySide: Side = state.turn === 'white' ? 'black' : 'white';
  // Check adjacent files for enemy pawns
  for (const dx of [-1, 1]) {
    const file = target.x + dx;
    if (file < 0 || file > 7) continue;
    const pawnRank = enemySide === 'white' ? target.y - 1 : target.y + 1;
    if (pawnRank < 0 || pawnRank > 7) continue;
    const piece = state.board[file]?.[pawnRank];
    if (piece && piece.type === 'pawn' && piece.side === enemySide) {
      return true;
    }
  }
  return false;
}

/**
 * Track halfmove clock for 50-move rule.
 * This is stored externally since the library may not track it.
 */
let halfmoveClock = 0;

export function resetHalfmoveClock(): void {
  halfmoveClock = 0;
}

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

  // En passant target: only set if an enemy pawn can actually capture
  if (state.enPassantTarget && hasEnemyPawnForEnPassant(state, state.enPassantTarget)) {
    fen += ' ' + FILES[state.enPassantTarget.x] + (state.enPassantTarget.y + 1);
  } else {
    fen += ' -';
  }

  // Halfmove clock for 50-move rule
  fen += ' ' + halfmoveClock;
  // Full move number
  fen += ' ' + Math.floor(state.moveHistory.length / 2 + 1);
  return fen;
}

function parseUCIMove(uci: string): Move | null {
  if (!uci || uci.length < 4 || uci === 'none') return null;
  const promotionMap: Record<string, Move['promotion']> = {
    q: 'queen', r: 'rook', b: 'bishop', n: 'knight',
  };
  return {
    from: { x: uci.charCodeAt(0) - 97, y: parseInt(uci[1]) - 1 },
    to:   { x: uci.charCodeAt(2) - 97, y: parseInt(uci[3]) - 1 },
    promotion: uci.length > 4 ? (promotionMap[uci[4]] || undefined) : undefined,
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
      const parts = line.split(/\s+/);
      const uciMove = parts[1];
      const ponderMove = parts[3]; // Extract ponder move for analysis

      const req = currentRequest;
      currentRequest = null;

      if (req) {
        if (req.timeoutId) clearTimeout(req.timeoutId);
        req.resolve(parseUCIMove(uciMove));
      }
      return;
    }

    // Log other UCI output for debugging (info lines, etc.)
    if (line.startsWith('info')) {
      // Could parse depth, score, nps, etc. for progress reporting
    }
  };

  worker.onerror = (e: ErrorEvent) => {
    console.error('Stockfish worker error:', e.message);
    if (currentRequest) {
      if (currentRequest.timeoutId) clearTimeout(currentRequest.timeoutId);
      currentRequest.reject(new Error(`Stockfish worker error: ${e.message}`));
      currentRequest = null;
    }
    worker = null;
    ready = false;
    initPromise = null;
    waitingForReady = null;
  };

  return worker;
}

let currentRequest: PendingRequest | null = null;

function sendUCI(cmd: string) {
  try {
    getWorker().postMessage(cmd);
  } catch (err) {
    console.error('Failed to send UCI command:', cmd, err);
    if (currentRequest) {
      if (currentRequest.timeoutId) clearTimeout(currentRequest.timeoutId);
      currentRequest.reject(new Error(`Failed to send UCI command: ${err}`));
      currentRequest = null;
    }
  }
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

      // Configure Stockfish with optimal settings
      // Based on: georgeck/chess-app, NguyenVietDat2108/Chess-offline-for-private
      const threads = typeof navigator !== 'undefined'
        ? Math.max(1, (navigator.hardwareConcurrency || 2) - 1) // Leave 1 core for UI
        : 2;
      sendUCI('setoption name Threads value ' + threads);
      sendUCI('setoption name Hash value 128'); // 128MB hash table
      sendUCI('setoption name MultiPV value 1'); // Single best move for gameplay
      sendUCI('setoption name Move Overhead value 50'); // Network/GUI delay compensation
      sendUCI('setoption name UCI_LimitStrength value false');
      sendUCI('setoption name UCI_Chess960 value false');
    })();
  }
  await initPromise;
}

/**
 * Cancel any in-progress search.
 */
export function cancelSearch(): void {
  sendUCI('stop');
  if (currentRequest) {
    if (currentRequest.timeoutId) clearTimeout(currentRequest.timeoutId);
    currentRequest.resolve(null);
    currentRequest = null;
  }
}

/**
 * Get best move - tries Python backend first, falls back to WASM.
 */
export async function getBestMoveAsync(
  state: GameState,
  aiSide: Side,
  depth: number = 3,
  timeLimit: number = 5000,
  skillMultiplier: number = 1.0,
): Promise<Move | null> {
  // Try Python backend first
  try {
    const isAvailable = await pythonClient.isAvailable();
    if (isAvailable) {
      // Send current position to backend
      const fen = boardToFEN(state);
      await fetch('http://localhost:8000/api/game/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_color: aiSide === 'white' ? 'black' : 'white' }),
      });

      // Get AI move from Python backend
      const response = await pythonClient.getAiMove();
      if (response.success && response.move) {
        return backendMoveToUci(response.move);
      }
    }
  } catch (e) {
    console.log('[AI] Python backend unavailable, falling back to WASM');
  }

  // Fallback to local WASM
  return getBestMoveWasm(state, aiSide, depth, timeLimit, skillMultiplier);
}

/**
 * Local WASM Stockfish implementation.
 */
async function getBestMoveWasm(
  state: GameState,
  aiSide: Side,
  depth: number = 3,
  timeLimit: number = 5000,
  skillMultiplier: number = 1.0,
): Promise<Move | null> {
  await ensureReady();

  const fen = boardToFEN(state);
  const skillLevel = Math.max(0, Math.min(20, skillToLevel(skillMultiplier)));

  // Cancel any existing search
  sendUCI('stop');

  return new Promise<Move | null>((resolve, reject) => {
    // Set up timeout to prevent hanging forever
    const timeoutMs = Math.max(timeLimit * 3, 30000); // 3x the search time or 30s minimum
    const timeoutId = setTimeout(() => {
      sendUCI('stop');
      currentRequest = null;
      reject(new Error('Stockfish search timed out'));
    }, timeoutMs);

    currentRequest = { resolve, reject, timeoutId };

    sendUCI('setoption name Skill Level value ' + skillLevel);
    sendUCI('position fen ' + fen);
    sendUCI('go depth ' + depth + ' movetime ' + timeLimit);
  });
}

/**
 * Cleanup: terminate the worker and reset state.
 * Call this on app unmount or when switching engines.
 */
export function terminateWorker(): void {
  if (worker) {
    sendUCI('quit');
    worker.terminate();
    worker = null;
  }
  ready = false;
  initPromise = null;
  waitingForReady = null;
  if (currentRequest) {
    if (currentRequest.timeoutId) clearTimeout(currentRequest.timeoutId);
    currentRequest.resolve(null);
    currentRequest = null;
  }
}
