"""
Chess Board Representation and FEN Handling.

Provides board state management, FEN parsing/generation,
and move validation helpers.
"""

from typing import Optional, List, Tuple
from dataclasses import dataclass, field
from enum import Enum


class PieceType(Enum):
    PAWN = "p"
    KNIGHT = "n"
    BISHOP = "b"
    ROOK = "r"
    QUEEN = "q"
    KING = "k"


class Color(Enum):
    WHITE = "w"
    BLACK = "b"

    def opposite(self) -> "Color":
        return Color.BLACK if self == Color.WHITE else Color.WHITE


@dataclass
class Piece:
    piece_type: PieceType
    color: Color
    has_moved: bool = False

    def symbol(self) -> str:
        s = self.piece_type.value
        return s.upper() if self.color == Color.WHITE else s

    def __str__(self) -> str:
        symbols = {
            PieceType.KING: {"w": "\u2654", "b": "\u265A"},
            PieceType.QUEEN: {"w": "\u2655", "b": "\u265B"},
            PieceType.ROOK: {"w": "\u2656", "b": "\u265C"},
            PieceType.BISHOP: {"w": "\u2657", "b": "\u265D"},
            PieceType.KNIGHT: {"w": "\u2658", "b": "\u265E"},
            PieceType.PAWN: {"w": "\u2659", "b": "\u265F"},
        }
        return symbols[self.piece_type][self.color.value]


@dataclass
class Move:
    from_sq: Tuple[int, int]  # (file, rank) 0-indexed
    to_sq: Tuple[int, int]
    promotion: Optional[PieceType] = None
    is_castling: bool = False
    castling_type: Optional[str] = None  # "kingside" or "queenside"
    is_en_passant: bool = False
    is_capture: bool = False

    def to_algebraic(self) -> str:
        """Convert to UCI format (e.g., e2e4, e7e8q)."""
        files = "abcdefgh"
        from_file, from_rank = self.from_sq
        to_file, to_rank = self.to_sq
        result = f"{files[from_file]}{from_rank + 1}{files[to_file]}{to_rank + 1}"
        if self.promotion:
            result += self.promotion.value
        return result

    @staticmethod
    def from_algebraic(uci: str) -> "Move":
        """Parse a UCI move string."""
        if len(uci) < 4:
            raise ValueError(f"Invalid UCI move: {uci}")

        files = "abcdefgh"
        from_file = files.index(uci[0])
        from_rank = int(uci[1]) - 1
        to_file = files.index(uci[2])
        to_rank = int(uci[3]) - 1

        promotion = None
        if len(uci) > 4:
            promo_map = {"q": PieceType.QUEEN, "r": PieceType.ROOK,
                         "b": PieceType.BISHOP, "n": PieceType.KNIGHT}
            promotion = promo_map.get(uci[4].lower())

        return Move(
            from_sq=(from_file, from_rank),
            to_sq=(to_file, to_rank),
            promotion=promotion,
        )


@dataclass
class CastlingRights:
    white_kingside: bool = True
    white_queenside: bool = True
    black_kingside: bool = True
    black_queenside: bool = True

    def to_fen(self) -> str:
        result = ""
        if self.white_kingside:
            result += "K"
        if self.white_queenside:
            result += "Q"
        if self.black_kingside:
            result += "k"
        if self.black_queenside:
            result += "q"
        return result or "-"


class Board:
    """8x8 chess board representation."""

    def __init__(self):
        self.grid: List[List[Optional[Piece]]] = [[None] * 8 for _ in range(8)]
        self.turn = Color.WHITE
        self.castling = CastlingRights()
        self.en_passant_target: Optional[Tuple[int, int]] = None
        self.halfmove_clock = 0
        self.fullmove_number = 1
        self.move_history: List[Tuple[Move, Optional[Piece]]] = []

    def get_piece(self, file: int, rank: int) -> Optional[Piece]:
        """Get piece at position (file, rank)."""
        if 0 <= file < 8 and 0 <= rank < 8:
            return self.grid[file][rank]
        return None

    def set_piece(self, file: int, rank: int, piece: Optional[Piece]):
        """Set piece at position."""
        if 0 <= file < 8 and 0 <= rank < 8:
            self.grid[file][rank] = piece

    def find_king(self, color: Color) -> Optional[Tuple[int, int]]:
        """Find the king position for given color."""
        for rank in range(8):
            for file in range(8):
                piece = self.grid[file][rank]
                if piece and piece.piece_type == PieceType.KING and piece.color == color:
                    return (file, rank)
        return None

    def copy(self) -> "Board":
        """Create a deep copy of the board."""
        new_board = Board()
        new_board.turn = self.turn
        new_board.castling = CastlingRights(
            self.castling.white_kingside,
            self.castling.white_queenside,
            self.castling.black_kingside,
            self.castling.black_queenside,
        )
        new_board.en_passant_target = self.en_passant_target
        new_board.halfmove_clock = self.halfmove_clock
        new_board.fullmove_number = self.fullmove_number
        new_board.move_history = list(self.move_history)

        for rank in range(8):
            for file in range(8):
                piece = self.grid[file][rank]
                if piece:
                    new_board.grid[file][rank] = Piece(
                        piece.piece_type, piece.color, piece.has_moved
                    )
        return new_board

    def to_fen(self) -> str:
        """Generate FEN string from current position."""
        fen_parts = []

        # Piece placement
        for rank in range(7, -1, -1):
            empty = 0
            rank_str = ""
            for file in range(8):
                piece = self.grid[file][rank]
                if piece:
                    if empty > 0:
                        rank_str += str(empty)
                        empty = 0
                    rank_str += piece.symbol()
                else:
                    empty += 1
            if empty > 0:
                rank_str += str(empty)
            fen_parts.append(rank_str)

        piece_placement = "/".join(fen_parts)

        # Active color
        active_color = self.turn.value

        # Castling availability
        castling = self.castling.to_fen()

        # En passant target
        if self.en_passant_target:
            files = "abcdefgh"
            ep_file, ep_rank = self.en_passant_target
            en_passant = f"{files[ep_file]}{ep_rank + 1}"
        else:
            en_passant = "-"

        # Halfmove clock and fullmove number
        return f"{piece_placement} {active_color} {castling} {en_passant} {self.halfmove_clock} {self.fullmove_number}"

    @staticmethod
    def from_fen(fen: str) -> "Board":
        """Parse a FEN string and create a Board."""
        board = Board()
        parts = fen.split()

        if len(parts) < 4:
            raise ValueError(f"Invalid FEN: {fen}")

        # Piece placement
        ranks = parts[0].split("/")
        if len(ranks) != 8:
            raise ValueError(f"Invalid FEN rank count: {len(ranks)}")

        for rank_idx, rank_str in enumerate(ranks):
            rank = 7 - rank_idx
            file_idx = 0
            for char in rank_str:
                if char.isdigit():
                    file_idx += int(char)
                else:
                    if file_idx >= 8:
                        break
                    color = Color.WHITE if char.isupper() else Color.BLACK
                    piece_type = PieceType(char.lower())
                    board.grid[file_idx][rank] = Piece(piece_type, color)
                    file_idx += 1

        # Active color
        board.turn = Color.WHITE if parts[1] == "w" else Color.BLACK

        # Castling
        castling_str = parts[2]
        board.castling = CastlingRights(
            white_kingside="K" in castling_str,
            white_queenside="Q" in castling_str,
            black_kingside="k" in castling_str,
            black_queenside="q" in castling_str,
        )

        # En passant
        if parts[3] != "-":
            files = "abcdefgh"
            ep_file = files.index(parts[3][0])
            ep_rank = int(parts[3][1]) - 1
            board.en_passant_target = (ep_file, ep_rank)

        # Halfmove clock
        if len(parts) > 4:
            board.halfmove_clock = int(parts[4])

        # Fullmove number
        if len(parts) > 5:
            board.fullmove_number = int(parts[5])

        return board

    def display(self, flipped: bool = False) -> str:
        """Generate a text representation of the board."""
        lines = []
        lines.append("  +---+---+---+---+---+---+---+---+")

        ranks = range(8) if not flipped else range(7, -1, -1)
        for rank in ranks:
            rank_label = str(rank + 1)
            line = f"{rank_label} |"
            files = range(8) if not flipped else range(7, -1, -1)
            for file in files:
                piece = self.grid[file][rank]
                if piece:
                    cell = f" {piece} "
                else:
                    cell = "   "
                line += cell + "|"
            lines.append(line)
            lines.append("  +---+---+---+---+---+---+---+---+")

        file_labels = "    a   b   c   d   e   f   g   h"
        if flipped:
            file_labels = "    h   g   f   e   d   c   b   a"
        lines.append(file_labels)

        return "\n".join(lines)

    def __str__(self) -> str:
        return self.display()
