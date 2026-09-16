/**
 * pythonApiClient.ts
 *
 * TypeScript client for the Python Stockfish backend.
 * Communicates via Next.js API routes (serverless) or external backend.
 *
 * Auto-detects:
 * 1. Internal Next.js API routes (/api/stockfish)
 * 2. External Python backend (NEXT_PUBLIC_CHESS_API_URL)
 * 3. Falls back to local Stockfish WASM
 */

import { GameState, Move, Side } from './chess';

// API endpoints - internal routes take priority
const INTERNAL_STOCKFISH_API = '/api/stockfish';
const INTERNAL_BINARY_API = '/api/chess_binary';
const EXTERNAL_API = process.env.NEXT_PUBLIC_CHESS_API_URL || 'http://localhost:8000';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface StockfishResponse {
  bestmove: string | null;
  ponder?: string;
  score_cp?: number;
  score_mate?: number;
  depth?: number;
  pv?: string[];
  error?: string;
}

interface HealthResponse {
  status: string;
  engine_available: boolean;
  engine_path?: string;
}

// ---------------------------------------------------------------------------
// API Client
// ---------------------------------------------------------------------------

class PythonChessClient {
  private apiBase: string | null = null;
  private checked = false;

  /**
   * Detect which API endpoint is available.
   * Tries internal routes first, then external backend.
   */
  private async detectEndpoint(): Promise<string | null> {
    if (this.checked && this.apiBase !== undefined) {
      return this.apiBase;
    }

    // Try internal Next.js API route first
    try {
      const res = await fetch(`${INTERNAL_STOCKFISH_API}?action=health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data: HealthResponse = await res.json();
        if (data.engine_available) {
          this.apiBase = INTERNAL_STOCKFISH_API;
          this.checked = true;
          console.log('[CHESS] Using internal Python API');
          return this.apiBase;
        }
      }
    } catch {}

    // Try external backend
    try {
      const res = await fetch(`${EXTERNAL_API}/api/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.engine_available) {
          this.apiBase = EXTERNAL_API;
          this.checked = true;
          console.log('[CHESS] Using external Python backend');
          return this.apiBase;
        }
      }
    } catch {}

    // No backend available
    this.apiBase = null;
    this.checked = true;
    console.log('[CHESS] No Python backend, using WASM');
    return null;
  }

  /**
   * Check if Python backend is available.
   */
  async isAvailable(): Promise<boolean> {
    const endpoint = await this.detectEndpoint();
    return endpoint !== null;
  }

  /**
   * Analyze position using Stockfish.
   */
  async analyze(fen: string, depth: number = 15, movetime: number = 2000): Promise<StockfishResponse> {
    const endpoint = await this.detectEndpoint();
    if (!endpoint) {
      return { bestmove: null, error: 'No backend available' };
    }

    try {
      const isInternal = endpoint === INTERNAL_STOCKFISH_API;
      const url = isInternal
        ? `${endpoint}?action=analyze`
        : `${endpoint}/api/game/evaluate`;

      const body = isInternal
        ? { fen, depth, movetime }
        : { depth };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        return { bestmove: null, error: `API error: ${res.status}` };
      }

      const data = await res.json();
      return {
        bestmove: data.bestmove,
        ponder: data.ponder,
        score_cp: data.score_cp,
        score_mate: data.score_mate,
        depth: data.depth,
        pv: data.pv,
        error: data.error,
      };
    } catch (e) {
      return { bestmove: null, error: String(e) };
    }
  }

  /**
   * Get health status.
   */
  async health(): Promise<HealthResponse> {
    const endpoint = await this.detectEndpoint();
    if (!endpoint) {
      return { status: 'unavailable', engine_available: false };
    }

    try {
      const res = await fetch(
        endpoint === INTERNAL_STOCKFISH_API
          ? `${endpoint}?action=health`
          : `${endpoint}/api/health`
      );
      return await res.json();
    } catch {
      return { status: 'error', engine_available: false };
    }
  }
}

// Singleton export
export const pythonClient = new PythonChessClient();

// ---------------------------------------------------------------------------
// Binary API Client
// ---------------------------------------------------------------------------

export class BinaryChessClient {
  private baseUrl = INTERNAL_BINARY_API;

  /**
   * Analyze position using the binary API.
   */
  async analyze(fen: string, depth: number = 15, movetime: number = 2000) {
    try {
      const res = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'analyze', fen, depth, movetime }),
      });
      return await res.json();
    } catch (e) {
      return { error: String(e) };
    }
  }

  /**
   * Encode a move to binary format.
   */
  async encodeMove(from: number, to: number, piece: number, flags: number = 0, promotion: number = 0) {
    try {
      const res = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'encode_move', from, to, piece, flags, promotion }),
      });
      return await res.json();
    } catch (e) {
      return { error: String(e) };
    }
  }

  /**
   * Encode a list of moves to binary game format.
   */
  async encodeGame(moves: any[]) {
    try {
      const res = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'encode_game', moves }),
      });
      return await res.json();
    } catch (e) {
      return { error: String(e) };
    }
  }

  /**
   * Check health of binary API.
   */
  async health() {
    try {
      const res = await fetch(`${this.baseUrl}?action=health`);
      return await res.json();
    } catch (e) {
      return { status: 'error', engine_available: false };
    }
  }
}

export const binaryClient = new BinaryChessClient();

// ---------------------------------------------------------------------------
// Conversion helpers
// ---------------------------------------------------------------------------

export function backendMoveToUci(move: string): Move | null {
  if (!move || move.length < 4) return null;
  const files = 'abcdefgh';
  return {
    from: { x: files.indexOf(move[0]), y: parseInt(move[1]) - 1 },
    to: { x: files.indexOf(move[2]), y: parseInt(move[3]) - 1 },
    promotion: move.length > 4
      ? ({ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[move[4]] as any)
      : undefined,
  };
}

export function boardToFenForApi(state: any): string {
  // Use chess.js FEN generation if available
  if (state._chess && typeof state._chess.fen === 'function') {
    return state._chess.fen();
  }

  // Fallback: generate FEN from game state (for backward compatibility)
  const PIECE_MAP: Record<string, string> = {
    pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k',
  };
  const FILES = 'abcdefgh';

  let fen = '';
  for (let y = 7; y >= 0; y--) {
    let empty = 0;
    for (let x = 0; x < 8; x++) {
      const p = state.board?.[x]?.[y];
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
  if (cr?.whiteKingside) castle += 'K';
  if (cr?.whiteQueenside) castle += 'Q';
  if (cr?.blackKingside) castle += 'k';
  if (cr?.blackQueenside) castle += 'q';
  fen += ' ' + (castle || '-');

  if (state.enPassantTarget) {
    fen += ' ' + FILES[state.enPassantTarget.x] + (state.enPassantTarget.y + 1);
  } else {
    fen += ' -';
  }

  fen += ' 0 ' + Math.floor((state.moveHistory?.length || 0) / 2 + 1);
  return fen;
}

