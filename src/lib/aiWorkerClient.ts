/**
 * aiWorkerClient.ts
 *
 * Singleton wrapper around the AI Web Worker.
 *
 * The worker is created once on first use and reused for every subsequent
 * move request. Each call to getBestMoveAsync() gets a unique id so that
 * concurrent requests (e.g. undo then immediate move) resolve to the right
 * promise without racing.
 *
 * Usage:
 *   import { getBestMoveAsync } from '@/lib/aiWorkerClient';
 *   const move = await getBestMoveAsync(state, 'black', 3);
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

  // Served from the Next.js public/ directory at the root path
  worker = new Worker('/aiWorker.js');

  worker.onmessage = (e: MessageEvent<{ id: number; move: Move | null }>) => {
    const { id, move } = e.data;
    const req = pending.get(id);
    if (req) {
      pending.delete(id);
      req.resolve(move);
    }
  };

  worker.onerror = (e: ErrorEvent) => {
    // Reject all pending requests so callers don't hang
    const err = new Error(`AI worker error: ${e.message}`);
    pending.forEach(req => req.reject(err));
    pending.clear();
    // Allow recreation on next call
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
    getWorker().postMessage({ id, state, aiSide, depth, timeLimit, skillMultiplier });
  });
}
