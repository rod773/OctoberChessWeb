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
  timeoutId: ReturnType<typeof setTimeout> | null;
};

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
let initPromise: Promise<void> | null = null;

function getWorker(): Worker {
  if (worker) return worker;

  // stockfish.js runs directly as the worker — it sets up its own onmessage/postMessage
  worker = new Worker('/stockfish.js');

  worker.onmessage = (e: MessageEvent<string>) => {
    const line = typeof e.data === 'string' ? e.data.trim() : '';

    // bestmove line — resolve the pending search
    if (line.startsWith('bestmove')) {
      const parts = line.split(/\s+/);
      const uciMove = parts[1];

      const req = currentRequest;
      currentRequest = null;

      if (req) {
        if (req.timeoutId) clearTimeout(req.timeoutId);
        req.resolve(parseUCIMove(uciMove));
      }
      return;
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
    initPromise = null;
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

function waitForLine(prefix: string, timeout = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const handler = (e: MessageEvent<string>) => {
      const line = typeof e.data === 'string' ? e.data.trim() : '';
      if (line.startsWith(prefix)) {
        worker?.removeEventListener('message', handler);
        resolve(line);
      } else if (Date.now() - start > timeout) {
        worker?.removeEventListener('message', handler);
        reject(new Error(`Timeout waiting for ${prefix}`));
      }
    };
    worker?.addEventListener('message', handler);
  });
}

async function ensureReady() {
  if (!initPromise) {
    initPromise = (async () => {
      getWorker();
      sendUCI('uci');
      await waitForLine('uciok');

      // Configure Stockfish with optimal settings
      const threads = typeof navigator !== 'undefined'
        ? Math.max(1, (navigator.hardwareConcurrency || 2) - 1)
        : 2;
      sendUCI('setoption name Threads value ' + threads);
      sendUCI('setoption name Hash value 128');
      sendUCI('setoption name MultiPV value 1');
      sendUCI('setoption name Move Overhead value 50');
      sendUCI('isready');
      await waitForLine('readyok');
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
 * Get best move - uses local WASM Stockfish engine.
 */
export async function getBestMoveAsync(
  state: GameState,
  aiSide: Side,
  depth: number = 3,
  timeLimit: number = 5000,
  skillMultiplier: number = 1.0,
): Promise<Move | null> {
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

  const fen = state._chess.fen();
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
  initPromise = null;
  if (currentRequest) {
    if (currentRequest.timeoutId) clearTimeout(currentRequest.timeoutId);
    currentRequest.resolve(null);
    currentRequest = null;
  }
}
