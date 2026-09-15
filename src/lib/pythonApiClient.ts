/**
 * pythonApiClient.ts
 *
 * TypeScript client for the Python Stockfish backend.
 * Communicates via REST API and WebSocket with the FastAPI server.
 *
 * Falls back to local Stockfish WASM if backend is unavailable.
 */

import { GameState, Move, Side } from './chess';

// Backend URL - defaults to local, configurable via env
const API_BASE = process.env.NEXT_PUBLIC_CHESS_API_URL || 'http://localhost:8000';
const WS_BASE = process.env.NEXT_PUBLIC_CHESS_WS_URL || 'ws://localhost:8000';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BackendGameState {
  fen: string;
  turn: string;
  is_check: boolean;
  is_checkmate: boolean;
  is_stalemate: boolean;
  is_draw: boolean;
  is_game_over: boolean;
  result: string;
  move_history: string[];
  legal_moves: string[];
  player_color: string;
}

interface AiMoveResponse {
  success: boolean;
  move?: string;
  san?: string;
  ponder?: string;
  score_cp?: number;
  score_mate?: number;
  depth?: number;
  pv?: string[];
  think_time?: number;
  state?: BackendGameState;
  error?: string;
}

interface MoveResponse {
  success: boolean;
  san?: string;
  state?: BackendGameState;
  error?: string;
}

// ---------------------------------------------------------------------------
// REST API Client
// ---------------------------------------------------------------------------

class PythonChessClient {
  private baseUrl: string;
  private wsUrl: string;
  private ws: WebSocket | null = null;
  private wsCallbacks: Map<string, (data: any) => void> = new Map();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(baseUrl: string = API_BASE, wsUrl: string = WS_BASE) {
    this.baseUrl = baseUrl;
    this.wsUrl = wsUrl;
  }

  // ---- Health check ----

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, {
        signal: AbortSignal.timeout(3000),
      });
      const data = await res.json();
      return data.status === 'ok' && data.engine_available;
    } catch {
      return false;
    }
  }

  // ---- Game state ----

  async getState(): Promise<BackendGameState | null> {
    try {
      const res = await fetch(`${this.baseUrl}/api/game/state`);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  // ---- Make move ----

  async makeMove(moveUci: string): Promise<MoveResponse> {
    const res = await fetch(`${this.baseUrl}/api/game/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ move: moveUci }),
    });
    return await res.json();
  }

  // ---- Get AI move ----

  async getAiMove(): Promise<AiMoveResponse> {
    const res = await fetch(`${this.baseUrl}/api/game/ai-move`, {
      method: 'POST',
    });
    return await res.json();
  }

  // ---- New game ----

  async newGame(playerColor: string = 'white'): Promise<BackendGameState | null> {
    const res = await fetch(`${this.baseUrl}/api/game/new`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_color: playerColor }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.state;
  }

  // ---- Legal moves ----

  async getLegalMoves(square?: string): Promise<string[]> {
    const url = square
      ? `${this.baseUrl}/api/game/legal-moves?square=${square}`
      : `${this.baseUrl}/api/game/legal-moves`;
    const res = await fetch(url);
    const data = await res.json();
    return data.moves || [];
  }

  // ---- Evaluate ----

  async evaluate(depth: number = 20): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/game/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ depth }),
    });
    return await res.json();
  }

  // ---- WebSocket ----

  connectWebSocket(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    try {
      this.ws = new WebSocket(`${this.wsUrl}/ws/game`);

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const callback = this.wsCallbacks.get(msg.type);
          if (callback) callback(msg.data);
        } catch (e) {
          console.error('[WS] Parse error:', e);
        }
      };

      this.ws.onclose = () => {
        // Auto-reconnect after 3 seconds
        this.reconnectTimer = setTimeout(() => this.connectWebSocket(), 3000);
      };

      this.ws.onerror = (e) => {
        console.error('[WS] Error:', e);
      };
    } catch (e) {
      console.error('[WS] Connection failed:', e);
    }
  }

  disconnectWebSocket(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  onWsMessage(type: string, callback: (data: any) => void): void {
    this.wsCallbacks.set(type, callback);
  }

  sendWsMessage(type: string, data: any = {}): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, ...data }));
    }
  }
}

// Singleton export
export const pythonClient = new PythonChessClient();

// ---------------------------------------------------------------------------
// Conversion helpers (Backend -> Frontend types)
// ---------------------------------------------------------------------------

export function backendStateToGameState(state: BackendGameState): GameState {
  // Parse FEN to get board state
  const parts = state.fen.split(' ');
  const boardPart = parts[0];
  const turn = parts[1] === 'w' ? 'white' : 'black';

  // Parse piece placement
  const board: (any)[][] = Array(8).fill(null).map(() => Array(8).fill(null));
  const pieceMap: Record<string, string> = {
    p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
  };

  const ranks = boardPart.split('/');
  for (let r = 0; r < 8; r++) {
    let file = 0;
    for (const ch of ranks[r]) {
      if (ch >= '1' && ch <= '8') {
        file += parseInt(ch);
      } else {
        const side = ch === ch.toUpperCase() ? 'white' : 'black';
        const type = pieceMap[ch.toLowerCase()];
        board[file][7 - r] = { type, side, moved: true };
        file++;
      }
    }
  }

  // Parse castling
  const castlingStr = parts[2];
  const castlingRights = {
    whiteKingside: castlingStr.includes('K'),
    whiteQueenside: castlingStr.includes('Q'),
    blackKingside: castlingStr.includes('k'),
    blackQueenside: castlingStr.includes('q'),
  };

  // Parse en passant
  let enPassantTarget: { x: number; y: number } | null = null;
  if (parts[3] !== '-') {
    const files = 'abcdefgh';
    enPassantTarget = {
      x: files.indexOf(parts[3][0]),
      y: parseInt(parts[3][1]) - 1,
    };
  }

  return {
    board: board as any,
    turn: turn as Side,
    moveHistory: [], // SAN strings from backend, not Move objects
    castlingRights,
    enPassantTarget,
    _game: null as any, // Not needed when using backend
  };
}

export function uciToBackendMove(uci: string): string {
  return uci; // Already in UCI format
}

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
