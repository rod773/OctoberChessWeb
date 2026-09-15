"""
Stockfish API - Vercel Serverless Function

This module provides chess engine functionality via Python
running as a Vercel serverless function.

Uses bundled Stockfish binary for Linux (x86_64).
"""

import os
import sys
import json
import subprocess
import tempfile
from pathlib import Path
from typing import Optional


class StockfishLite:
    """Lightweight Stockfish interface for serverless deployment."""

    def __init__(self):
        self.engine_path = self._find_engine()
        if self.engine_path:
            # Ensure binary is executable
            try:
                os.chmod(self.engine_path, 0o755)
            except:
                pass

    def _find_engine(self) -> Optional[str]:
        """Find Stockfish binary."""
        # Check environment variable first
        env_path = os.environ.get("STOCKFISH_PATH")
        if env_path and os.path.exists(env_path):
            return env_path

        # Look for bundled binary relative to this file
        current_dir = Path(__file__).parent
        bundled_paths = [
            current_dir / "bin" / "stockfish" / "stockfish-ubuntu-x86-64-sse41-popcnt",
            current_dir / "bin" / "stockfish" / "stockfish-ubuntu-x86-64-avx2",
            current_dir / "bin" / "stockfish",
            current_dir / "stockfish",
            Path("/usr/bin/stockfish"),
            Path("/usr/local/bin/stockfish"),
        ]

        for path in bundled_paths:
            if path.exists():
                return str(path)

        # Check common locations
        common_paths = [
            "stockfish",
            "stockfish.exe",
            "./stockfish",
            "./stockfish.exe",
        ]
        for path in common_paths:
            if os.path.exists(path):
                return path

        return None

    def analyze(self, fen: str, depth: int = 15, movetime: int = 2000) -> dict:
        """Analyze position and return best move."""
        if not self.engine_path:
            return {
                "error": "Stockfish not available",
                "bestmove": None,
                "engine_path": None
            }

        try:
            # Build UCI commands
            commands = [
                "uci",
                "setoption name Threads value 1",
                "setoption name Hash value 64",
                "setoption name Move Overhead value 50",
                "isready",
                f"position fen {fen}",
                f"go depth {depth} movetime {movetime}",
            ]

            # Run Stockfish
            process = subprocess.Popen(
                [self.engine_path],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
            )

            # Send commands
            for cmd in commands:
                process.stdin.write(f"{cmd}\n")
                process.stdin.flush()

            # Read output until bestmove
            bestmove = None
            ponder = None
            score_cp = None
            score_mate = None
            pv = []
            result_depth = 0

            while True:
                line = process.stdout.readline().strip()
                if not line:
                    continue

                if line.startswith("bestmove"):
                    parts = line.split()
                    if len(parts) >= 2:
                        bestmove = parts[1]
                    if len(parts) >= 4:
                        ponder = parts[3]
                    break

                # Parse info lines
                if line.startswith("info"):
                    import re

                    depth_match = re.search(r"depth (\d+)", line)
                    if depth_match:
                        result_depth = int(depth_match.group(1))

                    score_match = re.search(r"score (cp|mate) (-?\d+)", line)
                    if score_match:
                        if score_match.group(1) == "cp":
                            score_cp = int(score_match.group(2))
                        else:
                            score_mate = int(score_match.group(2))

                    pv_match = re.search(r"pv (.+)", line)
                    if pv_match:
                        pv = pv_match.group(1).split()

            # Terminate engine
            process.stdin.write("quit\n")
            process.wait(timeout=3)

            return {
                "bestmove": bestmove,
                "ponder": ponder,
                "score_cp": score_cp,
                "score_mate": score_mate,
                "depth": result_depth,
                "pv": pv[:10],
                "engine_path": self.engine_path,
            }

        except Exception as e:
            return {"error": str(e), "bestmove": None}


# Global instance (reused across warm invocations)
_engine = None


def get_engine() -> StockfishLite:
    """Get or create engine instance."""
    global _engine
    if _engine is None:
        _engine = StockfishLite()
    return _engine


# ---------------------------------------------------------------------------
# Vercel Serverless Handler
# ---------------------------------------------------------------------------

def handler(request):
    """Main handler for Vercel serverless function."""
    import json as _json

    # Set CORS headers
    headers = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
    }

    method = request.get("method", "GET") if isinstance(request, dict) else getattr(request, "method", "GET")

    # Handle preflight
    if method == "OPTIONS":
        return {"statusCode": 200, "headers": headers, "body": ""}

    # Parse request
    if method == "POST":
        try:
            body_raw = request.get("body", "{}") if isinstance(request, dict) else getattr(request, "body", "{}")
            body = _json.loads(body_raw) if body_raw else {}
        except _json.JSONDecodeError:
            body = {}
    else:
        body = {}

    action = body.get("action", "analyze")
    engine = get_engine()

    if action == "analyze":
        fen = body.get("fen", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
        depth = min(int(body.get("depth", 15)), 25)
        movetime = min(int(body.get("movetime", 2000)), 10000)

        result = engine.analyze(fen, depth, movetime)
        return {"statusCode": 200, "headers": {**headers, "Content-Type": "application/json"}, "body": _json.dumps(result)}

    elif action == "health":
        result = {
            "status": "ok",
            "engine_available": engine.engine_path is not None,
            "engine_path": engine.engine_path,
        }
        return {"statusCode": 200, "headers": {**headers, "Content-Type": "application/json"}, "body": _json.dumps(result)}

    else:
        return {"statusCode": 400, "headers": {**headers, "Content-Type": "application/json"}, "body": _json.dumps({"error": f"Unknown action: {action}"})}
