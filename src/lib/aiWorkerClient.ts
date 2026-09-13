/**
 * aiWorkerClient.ts
 *
 * Uses the TeaVM-compiled Java chess engine for AI calculations.
 * The engine runs in a Web Worker to avoid blocking the UI.
 *
 * Message protocol:
 *   incoming: { id, state, aiSide, depth }
 *   outgoing: { id, move }
 */

import { GameState, Move, Side } from './chess';

type PendingRequest = {
  resolve: (move: Move | null) => void;
  reject: (err: Error) => void;
};

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, PendingRequest>();

function getWorker(): Worker {
  if (worker) return worker;

  // Use the hand-written JS port of the Java NullProgram chess engine (1:1 faithful port)
  worker = new Worker('/javaChessWorker.js');

  worker.onmessage = (e: MessageEvent<{ id: number; move: Move | null; error?: string }>) => {
    const { id, move, error } = e.data;
    if (error) console.error('Worker error:', error);
    const req = pending.get(id);
    if (req) {
      pending.delete(id);
      req.resolve(move);
    }
  };

  worker.onerror = (e: ErrorEvent) => {
    const err = new Error(`AI worker error: ${e.message}`);
    pending.forEach(req => req.reject(err));
    pending.clear();
    worker = null;
  };

  return worker;
}

export function getBestMoveAsync(
  state: GameState,
  aiSide: Side,
  depth: number = 3,
  timeLimit: number = 5000,
  skillMultiplier: number = 1.0,
): Promise<Move | null> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const { _game, ...serializableState } = state;
    getWorker().postMessage({ id, state: serializableState, aiSide, depth, timeLimit, skillMultiplier });
  });
}
