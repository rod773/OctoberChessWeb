/**
 * chessBinaryClient.ts
 *
 * TypeScript client for the Chess Binary API.
 * Handles encoding/decoding chess moves and games in binary format.
 */

const API_BASE = '/api/chess_binary';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BinaryMove {
  piece: number;
  piece_symbol: string;
  from: number;
  to: number;
  from_name: string;
  to_name: string;
  flags: number;
  is_promotion: boolean;
  is_castling: boolean;
  is_en_passant: boolean;
  is_capture: boolean;
  is_check: boolean;
  is_checkmate: boolean;
  promotion_piece: string | null;
}

export interface AnalysisResult {
  bestmove: string | null;
  score_cp: number | null;
  score_mate: number | null;
  pv: string[];
  error?: string;
}

// ---------------------------------------------------------------------------
// API Client
// ---------------------------------------------------------------------------

class ChessBinaryClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE) {
    this.baseUrl = baseUrl;
  }

  private async request(action: string, data: any = {}): Promise<any> {
    try {
      const res = await fetch(this.baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...data }),
      });
      return await res.json();
    } catch (e) {
      return { error: String(e) };
    }
  }

  // ---- Move Encoding/Decoding ----

  /**
   * Encode a move to binary format.
   */
  async encodeMove(
    from: number,
    to: number,
    piece: number,
    flags: number = 0,
    promotion: number = 0
  ): Promise<number[]> {
    const result = await this.request('encode_move', {
      from, to, piece, flags, promotion,
    });
    return result.binary || [];
  }

  /**
   * Decode binary data to a move.
   */
  async decodeMove(binary: number[]): Promise<BinaryMove | null> {
    const result = await this.request('decode_move', { binary });
    return result.error ? null : result;
  }

  // ---- Game Encoding/Decoding ----

  /**
   * Encode a list of moves to binary game format.
   */
  async encodeGame(moves: any[]): Promise<{ binary: number[]; size: number }> {
    return await this.request('encode_game', { moves });
  }

  /**
   * Decode binary game format to list of moves.
   */
  async decodeGame(binary: number[]): Promise<{ moves: BinaryMove[]; count: number }> {
    return await this.request('decode_game', { binary });
  }

  // ---- FEN Binary Conversion ----

  /**
   * Convert FEN to binary format.
   */
  async fenToBinary(fen: string): Promise<{ binary: number[]; size: number }> {
    return await this.request('fen_to_binary', { fen });
  }

  /**
   * Convert binary format to FEN.
   */
  async binaryToFen(binary: number[]): Promise<string> {
    const result = await this.request('binary_to_fen', { binary });
    return result.fen || '';
  }

  // ---- Analysis ----

  /**
   * Analyze a position with Stockfish.
   */
  async analyze(
    fen: string,
    depth: number = 15,
    movetime: number = 2000
  ): Promise<AnalysisResult> {
    return await this.request('analyze', { fen, depth, movetime });
  }

  // ---- Health Check ----

  /**
   * Check API health and available features.
   */
  async health(): Promise<{ status: string; engine_available: boolean; features: string[] }> {
    return await this.request('health');
  }
}

// Singleton export
export const chessBinaryClient = new ChessBinaryClient();

// ---------------------------------------------------------------------------
// Helper Functions
// ---------------------------------------------------------------------------

/**
 * Convert square name (e.g., 'e4') to index (0-63).
 */
export function squareToIndex(name: string): number {
  const file = name.charCodeAt(0) - 97; // 'a' = 0
  const rank = parseInt(name[1]) - 1;
  return rank * 8 + file;
}

/**
 * Convert index (0-63) to square name.
 */
export function indexToSquare(index: number): string {
  const file = index % 8;
  const rank = Math.floor(index / 8);
  return `${String.fromCharCode(97 + file)}${rank + 1}`;
}

/**
 * Convert piece symbol to encoded value.
 */
export function pieceToCode(symbol: string): number {
  const map: Record<string, number> = {
    'P': 0, 'N': 1, 'B': 2, 'R': 3, 'Q': 4, 'K': 5,
    'p': 12, 'n': 13, 'b': 14, 'r': 15, 'q': 16, 'k': 17,
  };
  return map[symbol] ?? 0;
}

/**
 * Convert encoded value to piece symbol.
 */
export function codeToPiece(code: number): string {
  const map: Record<number, string> = {
    0: 'P', 1: 'N', 2: 'B', 3: 'R', 4: 'Q', 5: 'K',
    12: 'p', 13: 'n', 14: 'b', 15: 'r', 16: 'q', 17: 'k',
  };
  return map[code] ?? '?';
}

/**
 * Convert binary array to Uint8Array for transmission.
 */
export function binaryToUint8Array(binary: number[]): Uint8Array {
  return new Uint8Array(binary);
}

/**
 * Convert Uint8Array to binary array.
 */
export function uint8ArrayToBinary(arr: Uint8Array): number[] {
  return Array.from(arr);
}
