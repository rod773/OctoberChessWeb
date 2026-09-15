"""
Chess Game Logic.

Handles move generation, validation, check/checkmate/stalemate detection,
and game state management. Uses python-chess for move generation and
Stockfish for AI moves.
"""

from typing import Optional, List, Tuple
from dataclasses import dataclass
from enum import Enum
import time

try:
    import chess
except ImportError:
    print("[ERROR] python-chess not installed. Run: pip install python-chess")
    raise

from engine import StockfishEngine, EngineConfig, SearchParams


class GameResult(Enum):
    ONGOING = "ongoing"
    CHECKMATE = "checkmate"
    STALEMATE = "stalemate"
    DRAW_50_MOVES = "draw_50_moves"
    DRAW_REPETITION = "draw_repetition"
    DRAW_INSUFFICIENT = "draw_insufficient_material"
    RESIGNATION = "resignation"


@dataclass
class GameState:
    fen: str
    turn: chess.Color
    is_check: bool
    is_checkmate: bool
    is_stalemate: bool
    is_draw: bool
    is_game_over: bool
    result: GameResult
    move_history: List[str]
    white_time_ms: int = 600000
    black_time_ms: int = 600000
    last_move_time: float = 0


class ChessGame:
    """Complete chess game with Stockfish AI."""

    INITIAL_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

    def __init__(
        self,
        engine_path: str,
        player_color: chess.Color = chess.WHITE,
        engine_config: Optional[EngineConfig] = None,
        think_time_ms: int = 2000,
    ):
        self.board = chess.Board()
        self.player_color = player_color
        self.think_time_ms = think_time_ms
        self.move_history: List[str] = []
        self.game_result = GameResult.ONGOING

        # Initialize engine
        self.engine = StockfishEngine(engine_path, engine_config)
        if not self.engine.start():
            raise RuntimeError("Failed to start Stockfish engine")

        # Time control (optional)
        self.white_time_ms = 600000  # 10 minutes
        self.black_time_ms = 600000
        self.time_increment_ms = 0
        self.last_move_timestamp = time.time()

    def get_state(self) -> GameState:
        """Get current game state."""
        result = GameResult.ONGOING

        if self.board.is_checkmate():
            result = GameResult.CHECKMATE
        elif self.board.is_stalemate():
            result = GameResult.STALEMATE
        elif self.board.is_fifty_moves():
            result = GameResult.DRAW_50_MOVES
        elif self.board.is_repetition():
            result = GameResult.DRAW_REPETITION
        elif self.board.is_insufficient_material():
            result = GameResult.DRAW_INSUFFICIENT

        return GameState(
            fen=self.board.fen(),
            turn=self.board.turn,
            is_check=self.board.is_check(),
            is_checkmate=self.board.is_checkmate(),
            is_stalemate=self.board.is_stalemate(),
            is_draw=self.board.is_draw(),
            is_game_over=self.board.is_game_over(),
            result=result,
            move_history=list(self.move_history),
            white_time_ms=self.white_time_ms,
            black_time_ms=self.black_time_ms,
            last_move_time=self.last_move_timestamp,
        )

    def is_player_turn(self) -> bool:
        """Check if it's the player's turn."""
        return self.board.turn == self.player_color

    def is_engine_turn(self) -> bool:
        """Check if it's the engine's turn."""
        return self.board.turn != self.player_color

    def make_move(self, move_uci: str) -> bool:
        """Make a move in UCI format (e.g., 'e2e4'). Returns True if valid."""
        try:
            move = chess.Move.from_uci(move_uci)
            if move not in self.board.legal_moves:
                print(f"[ERROR] Illegal move: {move_uci}")
                return False

            # Check for promotion (auto-promote to queen if not specified)
            if self.board.is_legal(move):
                san = self.board.san(move)
                self.board.push(move)
                self.move_history.append(san)
                self._update_time()
                self._check_game_over()
                return True

        except (chess.InvalidMoveError, chess.IllegalMoveError) as e:
            print(f"[ERROR] Invalid move: {e}")

        return False

    def get_engine_move(self) -> Optional[str]:
        """Get the engine's best move."""
        if self.board.is_game_over():
            return None

        print("[ENGINE] Thinking...")
        start_time = time.time()

        # Configure search based on game phase
        params = self._get_search_params()

        # Get best move
        self.engine.set_position(self.board.fen())
        response = self.engine.go(params)

        elapsed = time.time() - start_time
        print(f"[ENGINE] Thought for {elapsed:.1f}s, depth={response.depth}")

        if response.score_cp is not None:
            score = response.score_cp / 100
            print(f"[ENGINE] Evaluation: {score:+.2f}")
        elif response.score_mate is not None:
            print(f"[ENGINE] Mate in {response.score_mate}")

        # Make the move
        if response.bestmove and response.bestmove != "0000":
            try:
                move = chess.Move.from_uci(response.bestmove)
                if move in self.board.legal_moves:
                    san = self.board.san(move)
                    self.board.push(move)
                    self.move_history.append(san)
                    self._update_time()
                    self._check_game_over()
                    return response.bestmove
            except Exception as e:
                print(f"[ERROR] Engine move error: {e}")

        return None

    def _get_search_params(self) -> SearchParams:
        """Get search parameters based on game phase."""
        # Check if we're in endgame (few pieces)
        piece_count = len(self.board.piece_map())

        if piece_count <= 10:
            # Endgame: search deeper
            return SearchParams(depth=25, movetime_ms=self.think_time_ms * 2)
        elif piece_count <= 20:
            # Middlegame: standard search
            return SearchParams(depth=20, movetime_ms=self.think_time_ms)
        else:
            # Opening: faster search
            return SearchParams(depth=15, movetime_ms=self.think_time_ms)

    def _update_time(self):
        """Update time control after a move."""
        now = time.time()
        elapsed_ms = int((now - self.last_move_timestamp) * 1000)
        self.last_move_timestamp = now

        if self.board.turn == chess.WHITE:
            # Just moved as black, deduct from black's time
            self.black_time_ms = max(0, self.black_time_ms - elapsed_ms + self.time_increment_ms)
        else:
            # Just moved as white, deduct from white's time
            self.white_time_ms = max(0, self.white_time_ms - elapsed_ms + self.time_increment_ms)

    def _check_game_over(self):
        """Check if the game has ended."""
        if self.board.is_checkmate():
            winner = "Black" if self.board.turn == chess.WHITE else "White"
            print(f"\n[GAME] Checkmate! {winner} wins!")
            self.game_result = GameResult.CHECKMATE
        elif self.board.is_stalemate():
            print("\n[GAME] Stalemate - Draw!")
            self.game_result = GameResult.STALEMATE
        elif self.board.is_fifty_moves():
            print("\n[GAME] 50-move rule - Draw!")
            self.game_result = GameResult.DRAW_50_MOVES
        elif self.board.is_repetition():
            print("\n[GAME] Threefold repetition - Draw!")
            self.game_result = GameResult.DRAW_REPETITION
        elif self.board.is_insufficient_material():
            print("\n[GAME] Insufficient material - Draw!")
            self.game_result = GameResult.DRAW_INSUFFICIENT
        elif self.board.is_game_over():
            print("\n[GAME] Game over!")
            self.game_result = GameResult.ONGOING

    def resign(self):
        """Player resigns the game."""
        winner = "Black" if self.player_color == chess.WHITE else "White"
        print(f"\n[GAME] {winner} wins by resignation!")
        self.game_result = GameResult.RESIGNATION

    def get_legal_moves(self, square: Optional[str] = None) -> List[str]:
        """Get legal moves, optionally filtered by source square."""
        if square:
            try:
                sq = chess.parse_square(square)
                moves = [
                    move.uci() for move in self.board.legal_moves
                    if move.from_square == sq
                ]
                return moves
            except ValueError:
                return []
        else:
            return [move.uci() for move in self.board.legal_moves]

    def get_san_history(self) -> List[str]:
        """Get move history in SAN notation."""
        return list(self.move_history)

    def get_pgn(self) -> str:
        """Generate PGN from current game."""
        pgn_lines = []
        pgn_lines.append('[Event "Casual Game"]')
        pgn_lines.append('[Site "OctoberChessWeb"]')
        pgn_lines.append('[Date "*.*.*)"]')
        pgn_lines.append('[Round "1"]')
        if self.player_color == chess.WHITE:
            pgn_lines.append('[White "Human"]')
            pgn_lines.append('[Black "Stockfish"]')
        else:
            pgn_lines.append('[White "Stockfish"]')
            pgn_lines.append('[Black "Human"]')
        pgn_lines.append(f'[Result "*"]')
        pgn_lines.append("")

        # Format moves
        move_text = ""
        for i, san in enumerate(self.move_history):
            if i % 2 == 0:
                move_text += f"{i // 2 + 1}. {san} "
            else:
                move_text += f"{san} "
        pgn_lines.append(move_text.strip())

        return "\n".join(pgn_lines)

    def evaluate_current_position(self, depth: int = 20) -> dict:
        """Evaluate the current position."""
        return self.engine.evaluate_position(self.board.fen(), depth)

    def new_game(self, player_color: Optional[chess.Color] = None):
        """Start a new game."""
        if player_color is not None:
            self.player_color = player_color
        self.board = chess.Board()
        self.move_history = []
        self.game_result = GameResult.ONGOING
        self.white_time_ms = 600000
        self.black_time_ms = 600000
        self.last_move_timestamp = time.time()
        print("\n[GAME] New game started!")

    def quit(self):
        """Shut down the engine."""
        self.engine.quit()
