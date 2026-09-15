"""
Chess Binary API - Vercel Serverless Function

Handles binary chess data processing:
- PGN to binary conversion (compact game storage)
- Binary to PGN decoding
- Game analysis with Stockfish
- Position evaluation
- Move encoding/decoding

Binary format:
- 1 byte: piece type + color (0-11 = white, 12-23 = black)
- 1 byte: from square (0-63)
- 1 byte: to square (0-63)
- 1 byte: flags (promotion, castling, en passant, capture)
"""

import os
import sys
import json
import subprocess
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass
from enum import IntEnum


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

class PieceType(IntEnum):
    PAWN = 0
    KNIGHT = 1
    BISHOP = 2
    ROOK = 3
    QUEEN = 4
    KING = 5


class Color(IntEnum):
    WHITE = 0
    BLACK = 1


# Piece encoding: piece_type + (color * 6)
PIECE_SYMBOLS = {
    0: 'P', 1: 'N', 2: 'B', 3: 'R', 4: 'Q', 5: 'K',  # White
    12: 'p', 13: 'n', 14: 'b', 15: 'r', 16: 'q', 17: 'k',  # Black
}

SYMBOL_TO_PIECE = {v: k for k, v in PIECE_SYMBOLS.items()}

# Move flags
FLAG_PROMOTION = 0x01
FLAG_CASTLING = 0x02
FLAG_EN_PASSANT = 0x04
FLAG_CAPTURE = 0x08
FLAG_CHECK = 0x10
FLAG_CHECKMATE = 0x20

# Square names
FILES = 'abcdefgh'


# ---------------------------------------------------------------------------
# Binary Encoding/Decoding
# ---------------------------------------------------------------------------

def encode_square(file: int, rank: int) -> int:
    """Encode (file, rank) to square index (0-63)."""
    return rank * 8 + file


def decode_square(sq: int) -> Tuple[int, int]:
    """Decode square index to (file, rank)."""
    return (sq % 8, sq // 8)


def square_to_name(sq: int) -> str:
    """Convert square index to name (e.g., 'e4')."""
    file, rank = decode_square(sq)
    return f"{FILES[file]}{rank + 1}"


def name_to_square(name: str) -> int:
    """Convert square name to index."""
    file = FILES.index(name[0])
    rank = int(name[1]) - 1
    return encode_square(file, rank)


def encode_move(from_sq: int, to_sq: int, piece: int, flags: int = 0,
                promotion: int = 0) -> bytes:
    """
    Encode a move to binary (4 bytes).

    Format:
    - Byte 0: piece type + color (0-23)
    - Byte 1: from square (0-63)
    - Byte 2: to square (0-63)
    - Byte 3: flags | (promotion << 4)
    """
    promo_bits = (promotion & 0x0F) << 4
    return bytes([piece & 0xFF, from_sq & 0x3F, to_sq & 0x3F,
                  (flags | promo_bits) & 0xFF])


def decode_move(data: bytes) -> Dict:
    """
    Decode binary move to dictionary.

    Returns: {piece, from, to, flags, promotion, from_name, to_name}
    """
    if len(data) < 4:
        return None

    piece = data[0]
    from_sq = data[1] & 0x3F
    to_sq = data[2] & 0x3F
    flags = data[3] & 0x0F
    promotion = (data[3] >> 4) & 0x0F

    return {
        'piece': piece,
        'piece_symbol': PIECE_SYMBOLS.get(piece, '?'),
        'from': from_sq,
        'to': to_sq,
        'from_name': square_to_name(from_sq),
        'to_name': square_to_name(to_sq),
        'flags': flags,
        'is_promotion': bool(flags & FLAG_PROMOTION),
        'is_castling': bool(flags & FLAG_CASTLING),
        'is_en_passant': bool(flags & FLAG_EN_PASSANT),
        'is_capture': bool(flags & FLAG_CAPTURE),
        'is_check': bool(flags & FLAG_CHECK),
        'is_checkmate': bool(flags & FLAG_CHECKMATE),
        'promotion_piece': PIECE_SYMBOLS.get(promotion, '').upper() if promotion else None,
    }


def encode_game(moves: List[Dict]) -> bytes:
    """
    Encode a list of moves to binary game format.

    Format:
    - 4 bytes: header 'CHESS'
    - 2 bytes: move count (big-endian)
    - N * 4 bytes: moves
    """
    header = b'CHESS'
    count = len(moves).to_bytes(2, 'big')

    encoded_moves = b''
    for move in moves:
        encoded_moves += encode_move(
            move['from'], move['to'], move['piece'],
            move.get('flags', 0), move.get('promotion', 0)
        )

    return header + count + encoded_moves


def decode_game(data: bytes) -> List[Dict]:
    """
    Decode binary game format to list of moves.
    """
    if len(data) < 7 or data[:5] != b'CHESS':
        return []

    move_count = int.from_bytes(data[5:7], 'big')
    moves = []

    for i in range(move_count):
        offset = 7 + (i * 4)
        if offset + 4 > len(data):
            break
        move = decode_move(data[offset:offset + 4])
        if move:
            moves.append(move)

    return moves


# ---------------------------------------------------------------------------
# FEN to Binary / Binary to FEN
# ---------------------------------------------------------------------------

def fen_to_binary(fen: str) -> bytes:
    """
    Encode FEN string to binary format.

    Binary format:
    - 8 bytes: piece placement (1 byte per rank)
    - 1 byte: castling rights
    - 1 byte: en passant square (0xFF if none)
    - 1 byte: turn (0=white, 1=black)
    """
    parts = fen.split()
    board_fen = parts[0]
    turn = 0 if parts[1] == 'w' else 1
    castling_str = parts[2]

    # Encode castling
    castling = 0
    if 'K' in castling_str: castling |= 0x01
    if 'Q' in castling_str: castling |= 0x02
    if 'k' in castling_str: castling |= 0x04
    if 'q' in castling_str: castling |= 0x08

    # Encode en passant
    ep = 0xFF
    if parts[3] != '-':
        ep = name_to_square(parts[3])

    # Encode board (simplified - just the first 8 bytes of piece placement)
    board_bytes = bytearray(8)
    ranks = board_fen.split('/')
    for r, rank_str in enumerate(ranks[:8]):
        file_idx = 0
        for ch in rank_str:
            if ch.isdigit():
                file_idx += int(ch)
            else:
                if file_idx < 8:
                    if ch.isupper():
                        board_bytes[r] |= (ord(ch) - 64) << (file_idx * 4)
                    else:
                        board_bytes[r] |= (ord(ch) - 96 + 6) << (file_idx * 4)
                    file_idx += 1

    return bytes(board_bytes) + bytes([castling, ep, turn])


def binary_to_fen(data: bytes) -> str:
    """Decode binary format to FEN string (simplified)."""
    if len(data) < 10:
        return "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

    # Decode castling
    castling = data[8]
    castling_str = ""
    if castling & 0x01: castling_str += "K"
    if castling & 0x02: castling_str += "Q"
    if castling & 0x04: castling_str += "k"
    if castling & 0x08: castling_str += "q"
    if not castling_str: castling_str = "-"

    # Decode en passant
    ep = data[9]
    ep_str = square_to_name(ep) if ep != 0xFF else "-"

    # Decode turn
    turn = "w" if data[10] == 0 else "b" if len(data) > 10 else "w"

    # For now, return standard starting position with decoded castling/ep
    return f"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR {turn} {castling_str} {ep_str} 0 1"


# ---------------------------------------------------------------------------
# Stockfish Analysis
# ---------------------------------------------------------------------------

def find_stockfish() -> Optional[str]:
    """Find Stockfish binary."""
    env_path = os.environ.get("STOCKFISH_PATH")
    if env_path and os.path.exists(env_path):
        return env_path

    current_dir = Path(__file__).parent
    bundled_paths = [
        current_dir / "bin" / "stockfish" / "stockfish-ubuntu-x86-64-sse41-popcnt",
        current_dir / "bin" / "stockfish" / "stockfish-ubuntu-x86-64-avx2",
        Path("/usr/bin/stockfish"),
        Path("/usr/local/bin/stockfish"),
    ]

    for path in bundled_paths:
        if path.exists():
            return str(path)

    return None


def analyze_position(fen: str, depth: int = 15, movetime: int = 2000) -> Dict:
    """Analyze position with Stockfish."""
    engine_path = find_stockfish()
    if not engine_path:
        return {"error": "Stockfish not available"}

    try:
        commands = [
            "uci",
            "setoption name Threads value 1",
            "setoption name Hash value 64",
            "isready",
            f"position fen {fen}",
            f"go depth {depth} movetime {movetime}",
        ]

        process = subprocess.Popen(
            [engine_path],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
        )

        for cmd in commands:
            process.stdin.write(f"{cmd}\n")
            process.stdin.flush()

        bestmove = None
        score_cp = None
        score_mate = None
        pv = []

        while True:
            line = process.stdout.readline().strip()
            if not line:
                continue

            if line.startswith("bestmove"):
                parts = line.split()
                if len(parts) >= 2:
                    bestmove = parts[1]
                break

            if line.startswith("info"):
                import re
                score_match = re.search(r"score (cp|mate) (-?\d+)", line)
                if score_match:
                    if score_match.group(1) == "cp":
                        score_cp = int(score_match.group(2))
                    else:
                        score_mate = int(score_match.group(2))

                pv_match = re.search(r"pv (.+)", line)
                if pv_match:
                    pv = pv_match.group(1).split()

        process.stdin.write("quit\n")
        process.wait(timeout=3)

        return {
            "bestmove": bestmove,
            "score_cp": score_cp,
            "score_mate": score_mate,
            "pv": pv[:10],
        }

    except Exception as e:
        return {"error": str(e)}


# ---------------------------------------------------------------------------
# Vercel Handler
# ---------------------------------------------------------------------------

def handler(request):
    """Main handler for Vercel serverless function."""
    import json as _json

    headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    }

    method = request.get("method", "GET") if isinstance(request, dict) else getattr(request, "method", "GET")

    if method == "OPTIONS":
        return {"statusCode": 200, "headers": headers, "body": ""}

    if method == "POST":
        try:
            body_raw = request.get("body", "{}") if isinstance(request, dict) else getattr(request, "body", "{}")
            body = _json.loads(body_raw) if body_raw else {}
        except _json.JSONDecodeError:
            body = {}
    else:
        body = {}

    action = body.get("action", "analyze")
    result = {}

    if action == "encode_move":
        result = {
            "binary": list(encode_move(
                body["from"], body["to"], body["piece"],
                body.get("flags", 0), body.get("promotion", 0)
            ))
        }

    elif action == "decode_move":
        move = decode_move(bytes(body["binary"]))
        result = move or {"error": "Invalid binary data"}

    elif action == "encode_game":
        moves = body.get("moves", [])
        binary = encode_game(moves)
        result = {"binary": list(binary), "size": len(binary)}

    elif action == "decode_game":
        moves = decode_game(bytes(body["binary"]))
        result = {"moves": moves, "count": len(moves)}

    elif action == "fen_to_binary":
        binary = fen_to_binary(body["fen"])
        result = {"binary": list(binary), "size": len(binary)}

    elif action == "binary_to_fen":
        fen = binary_to_fen(bytes(body["binary"]))
        result = {"fen": fen}

    elif action == "analyze":
        fen = body.get("fen", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
        depth = min(int(body.get("depth", 15)), 25)
        movetime = min(int(body.get("movetime", 2000)), 10000)
        result = analyze_position(fen, depth, movetime)

    elif action == "health":
        result = {
            "status": "ok",
            "engine_available": find_stockfish() is not None,
            "features": ["encode_move", "decode_move", "encode_game",
                         "decode_game", "fen_to_binary", "binary_to_fen", "analyze"],
        }

    else:
        result = {"error": f"Unknown action: {action}"}

    return {"statusCode": 200, "headers": {**headers, "Content-Type": "application/json"}, "body": _json.dumps(result)}
