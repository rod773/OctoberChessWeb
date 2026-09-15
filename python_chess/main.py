#!/usr/bin/env python3
"""
OctoberChessWeb - Python Chess with Stockfish AI

A complete chess game implementation using python-chess for game logic
and Stockfish for AI opponent.

Usage:
    python main.py [options]

Options:
    --engine PATH     Path to Stockfish binary (default: stockfish)
    --color COLOR     Player color: white or black (default: white)
    --difficulty N    Difficulty level 1-20 (default: 10)
    --think-time MS   Engine think time in milliseconds (default: 2000)
    --analyze         Enable position analysis mode
"""

import sys
import os
import argparse
import time

try:
    import chess
except ImportError:
    print("ERROR: python-chess not installed.")
    print("Run: pip install python-chess")
    sys.exit(1)

from game import ChessGame, GameResult
from engine import EngineConfig


def print_banner():
    """Print game banner."""
    print("""
╔══════════════════════════════════════════════════════════╗
║                  OctoberChessWeb                         ║
║              Python Chess with Stockfish                  ║
╚══════════════════════════════════════════════════════════╝
    """)


def print_help():
    """Print available commands."""
    print("""
Commands:
  <move>        Make a move in UCI format (e.g., e2e4, g1f3, e7e8q)
  legal         Show all legal moves
  legal <sq>    Show legal moves from a square (e.g., legal e2)
  board         Display the board
  fen           Show current FEN
  pgn           Show move history in PGN
  eval          Evaluate current position
  analysis      Analyze position (depth 25)
  time          Show time control
  new           Start a new game
  resign        Resign the game
  flip          Flip the board
  help          Show this help message
  quit          Exit the game
    """)


def format_time(ms: int) -> str:
    """Format milliseconds as MM:SS."""
    seconds = max(0, ms // 1000)
    minutes = seconds // 60
    secs = seconds % 60
    return f"{minutes}:{secs:02d}"


def main():
    parser = argparse.ArgumentParser(description="OctoberChessWeb - Python Chess with Stockfish")
    parser.add_argument("--engine", default="stockfish", help="Path to Stockfish binary")
    parser.add_argument("--color", choices=["white", "black"], default="white", help="Player color")
    parser.add_argument("--difficulty", type=int, default=10, choices=range(1, 21), help="Difficulty 1-20")
    parser.add_argument("--think-time", type=int, default=2000, help="Engine think time (ms)")
    parser.add_argument("--analyze", action="store_true", help="Enable analysis mode")
    args = parser.parse_args()

    print_banner()

    # Find Stockfish
    engine_path = args.engine
    if not os.path.exists(engine_path):
        # Try common locations
        common_paths = [
            "stockfish",
            "stockfish.exe",
            "./stockfish",
            "./stockfish.exe",
            "/usr/bin/stockfish",
            "/usr/local/bin/stockfish",
            "C:/stockfish/stockfish.exe",
            os.path.expanduser("~/stockfish"),
        ]
        for path in common_paths:
            if os.path.exists(path):
                engine_path = path
                break
        else:
            print(f"[ERROR] Stockfish not found at: {args.engine}")
            print("Please provide the path to Stockfish binary:")
            print("  python main.py --engine /path/to/stockfish")
            sys.exit(1)

    # Create engine config
    config = EngineConfig(
        threads=max(1, os.cpu_count() - 1) if os.cpu_count() else 2,
        hash_mb=128,
        skill_level=args.difficulty,
        move_overhead_ms=50,
    )

    # Create game
    player_color = chess.WHITE if args.color == "white" else chess.BLACK
    try:
        game = ChessGame(
            engine_path=engine_path,
            player_color=player_color,
            engine_config=config,
            think_time_ms=args.think_time,
        )
    except RuntimeError as e:
        print(f"[ERROR] {e}")
        sys.exit(1)

    flipped = player_color == chess.BLACK
    print(f"[INFO] Playing as {'White' if player_color == chess.WHITE else 'Black'}")
    print(f"[INFO] Difficulty: {args.difficulty}/20")
    print(f"[INFO] Think time: {args.think_time}ms")
    print("[INFO] Type 'help' for available commands\n")

    # Show initial board
    print(game.board.display(flipped=flipped))
    print()

    # Main game loop
    while True:
        state = game.get_state()

        # Check for game over
        if state.is_game_over:
            print(f"\n[GAME] Game Over! Result: {state.result.value}")
            print(game.board.display(flipped=flipped))
            break

        # Engine's turn
        if game.is_engine_turn():
            engine_move = game.get_engine_move()
            if engine_move:
                print(f"\n[ENGINE] plays: {engine_move}")
                print(game.board.display(flipped=flipped))
                print()
            continue

        # Player's turn
        try:
            cmd = input("Your move: ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            print("\n[GAME] Game interrupted.")
            break

        if not cmd:
            continue

        # Handle commands
        if cmd == "quit" or cmd == "exit":
            print("[GAME] Goodbye!")
            break
        elif cmd == "help":
            print_help()
            continue
        elif cmd == "board":
            print(game.board.display(flipped=flipped))
            continue
        elif cmd == "fen":
            print(f"[FEN] {game.board.fen()}")
            continue
        elif cmd == "pgn":
            print(game.get_pgn())
            continue
        elif cmd == "new":
            game.new_game()
            flipped = player_color == chess.BLACK
            print(game.board.display(flipped=flipped))
            continue
        elif cmd == "resign":
            game.resign()
            break
        elif cmd == "flip":
            flipped = not flipped
            print(game.board.display(flipped=flipped))
            continue
        elif cmd == "time":
            print(f"[TIME] White: {format_time(state.white_time_ms)}")
            print(f"[TIME] Black: {format_time(state.black_time_ms)}")
            continue
        elif cmd == "legal":
            moves = game.get_legal_moves()
            print(f"[LEGAL] {len(moves)} legal moves:")
            print(f"        {', '.join(moves)}")
            continue
        elif cmd.startswith("legal "):
            square = cmd.split()[1]
            moves = game.get_legal_moves(square)
            if moves:
                print(f"[LEGAL] Moves from {square}: {', '.join(moves)}")
            else:
                print(f"[LEGAL] No legal moves from {square}")
            continue
        elif cmd == "eval" or cmd == "analysis":
            depth = 25 if cmd == "analysis" else 15
            print(f"[EVAL] Analyzing at depth {depth}...")
            evaluation = game.evaluate_current_position(depth)
            print(f"[EVAL] Best move: {evaluation['bestmove']}")
            if evaluation.get('score_cp') is not None:
                print(f"[EVAL] Score: {evaluation['score_cp'] / 100:+.2f}")
            elif evaluation.get('score_mate') is not None:
                print(f"[EVAL] Mate in: {evaluation['score_mate']}")
            if evaluation.get('pv'):
                print(f"[EVAL] Line: {' '.join(evaluation['pv'][:10])}")
            continue

        # Try to make a move
        # Handle SAN notation (e.g., "Nf3", "e4", "O-O")
        if not cmd[0].isdigit():
            # Try to convert SAN to UCI
            try:
                move = game.board.parse_san(cmd)
                cmd = move.uci()
            except (chess.InvalidMoveError, chess.IllegalMoveError):
                print("[ERROR] Invalid move. Use UCI format (e.g., e2e4) or SAN (e.g., Nf3)")
                continue

        if game.make_move(cmd):
            print(game.board.display(flipped=flipped))
            print()
        else:
            print("[ERROR] Invalid move. Type 'legal' to see available moves.")

    # Cleanup
    game.quit()


if __name__ == "__main__":
    main()
