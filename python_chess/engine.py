"""
Stockfish Engine Integration via UCI Protocol.

Based on best practices from:
- georgeck/chess-app: Proper Stockfish configuration
- NguyenVietDat2108: Move Overhead, dynamic threads
- ToonChess: Robust UCI communication
"""

import subprocess
import threading
import time
import os
from typing import Optional, Tuple, List
from dataclasses import dataclass
from enum import Enum


class EngineStatus(Enum):
    IDLE = "idle"
    THINKING = "thinking"
    ERROR = "error"


@dataclass
class EngineConfig:
    threads: int = 2
    hash_mb: int = 128
    skill_level: int = 20
    move_overhead_ms: int = 50
    multipv: int = 1
    uci_limit_strength: bool = False
    uci_elo: int = 3000


@dataclass
class SearchParams:
    depth: int = 20
    movetime_ms: int = 5000
    nodes: Optional[int] = None
    searchmoves: Optional[List[str]] = None


@dataclass
class EngineResponse:
    bestmove: str
    ponder: Optional[str] = None
    score_cp: Optional[int] = None
    score_mate: Optional[int] = None
    depth: int = 0
    pv: List[str] = None

    def __post_init__(self):
        if self.pv is None:
            self.pv = []


class StockfishEngine:
    """Manages Stockfish engine process via UCI protocol."""

    def __init__(self, engine_path: str, config: Optional[EngineConfig] = None):
        self.engine_path = engine_path
        self.config = config or EngineConfig()
        self.process: Optional[subprocess.Popen] = None
        self.status = EngineStatus.IDLE
        self._lock = threading.Lock()
        self._response_lines: List[str] = []
        self._ready = False
        self._supported_options: set = set()

    def start(self) -> bool:
        """Start the Stockfish process and initialize UCI."""
        try:
            if not os.path.exists(self.engine_path):
                print(f"[ERROR] Stockfish not found: {self.engine_path}")
                return False

            self.process = subprocess.Popen(
                [self.engine_path],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
            )

            # Start reader thread
            self._reader_thread = threading.Thread(
                target=self._read_output, daemon=True
            )
            self._reader_thread.start()

            # Initialize UCI
            self._send("uci")
            if not self._wait_for("uciok", timeout=10):
                print("[ERROR] Engine did not respond to 'uci'")
                return False

            # Configure engine
            self._configure()

            # Verify ready
            self._send("isready")
            if not self._wait_for("readyok", timeout=5):
                print("[ERROR] Engine not ready after configuration")
                return False

            self._ready = True
            print(f"[ENGINE] Stockfish started: {self._engine_name}")
            print(f"[ENGINE] Threads={self.config.threads}, Hash={self.config.hash_mb}MB, "
                  f"SkillLevel={self.config.skill_level}")
            return True

        except Exception as e:
            print(f"[ERROR] Failed to start Stockfish: {e}")
            return False

    def _configure(self):
        """Apply engine configuration via UCI options."""
        for opt in ["Threads", "Hash", "Skill Level", "Move Overhead",
                     "MultiPV", "UCI_LimitStrength", "UCI_Elo"]:
            self._supported_options.add(opt.lower())

        self._send_option("Threads", self.config.threads)
        self._send_option("Hash", self.config.hash_mb)
        self._send_option("Skill Level", self.config.skill_level)
        self._send_option("Move Overhead", self.config.move_overhead_ms)
        self._send_option("MultiPV", self.config.multipv)
        self._send_option("UCI_LimitStrength", str(self.config.uci_limit_strength).lower())
        if self.config.uci_limit_strength:
            self._send_option("UCI_Elo", self.config.uci_elo)

    def _send(self, command: str):
        """Send a UCI command to the engine."""
        if self.process and self.process.stdin:
            with self._lock:
                self.process.stdin.write(f"{command}\n")
                self.process.stdin.flush()

    def _send_option(self, name: str, value):
        """Send a setoption command if supported."""
        if name.lower() in self._supported_options:
            self._send(f"setoption name {name} value {value}")

    def _read_output(self):
        """Read engine output in a separate thread."""
        self._engine_name = "Unknown"
        while self.process and self.process.poll() is None:
            try:
                line = self.process.stdout.readline().strip()
                if not line:
                    continue

                with self._lock:
                    self._response_lines.append(line)

                # Capture engine name
                if line.startswith("id name "):
                    self._engine_name = line[8:]

                # Discover supported options
                if line.startswith("option name "):
                    import re
                    match = re.search(r"option name (.*?) type", line, re.IGNORECASE)
                    if match:
                        self._supported_options.add(match.group(1).lower())

            except Exception:
                break

    def _wait_for(self, expected: str, timeout: float = 10) -> bool:
        """Wait for a specific response from the engine."""
        deadline = time.time() + timeout
        while time.time() < deadline:
            with self._lock:
                for i, line in enumerate(self._response_lines):
                    if expected in line.lower():
                        self._response_lines = self._response_lines[i + 1:]
                        return True
            time.sleep(0.01)
        return False

    def set_position(self, fen: str, moves: Optional[List[str]] = None):
        """Set the current position using FEN and optional move list."""
        if moves:
            move_str = " ".join(moves)
            self._send(f"position fen {fen} moves {move_str}")
        else:
            self._send(f"position fen {fen}")

    def go(self, params: SearchParams) -> EngineResponse:
        """Start a search and return the best move."""
        with self._lock:
            self._response_lines.clear()
            self.status = EngineStatus.THINKING

        # Build go command
        cmd_parts = []
        if params.depth:
            cmd_parts.append(f"depth {params.depth}")
        if params.movetime_ms:
            cmd_parts.append(f"movetime {params.movetime_ms}")
        if params.nodes:
            cmd_parts.append(f"nodes {params.nodes}")
        if params.searchmoves:
            cmd_parts.append(f"searchmoves {' '.join(params.searchmoves)}")

        self._send(f"go {' '.join(cmd_parts)}")

        # Wait for bestmove
        response = self._parse_response()
        self.status = EngineStatus.IDLE
        return response

    def stop(self):
        """Stop the current search."""
        self._send("stop")

    def _parse_response(self) -> EngineResponse:
        """Parse the engine response after a search."""
        bestmove = "0000"
        ponder = None
        score_cp = None
        score_mate = None
        depth = 0
        pv = []

        deadline = time.time() + 60  # Max 60s wait
        while time.time() < deadline:
            with self._lock:
                lines = list(self._response_lines)
                self._response_lines.clear()

            for line in lines:
                if line.startswith("bestmove"):
                    parts = line.split()
                    if len(parts) >= 2:
                        bestmove = parts[1]
                    if len(parts) >= 4:
                        ponder = parts[3]
                    return EngineResponse(
                        bestmove=bestmove,
                        ponder=ponder,
                        score_cp=score_cp,
                        score_mate=score_mate,
                        depth=depth,
                        pv=pv,
                    )

                # Parse info lines
                if line.startswith("info"):
                    import re

                    depth_match = re.search(r"depth (\d+)", line)
                    if depth_match:
                        depth = int(depth_match.group(1))

                    score_match = re.search(r"score (cp|mate) (-?\d+)", line)
                    if score_match:
                        score_type = score_match.group(1)
                        score_val = int(score_match.group(2))
                        if score_type == "cp":
                            score_cp = score_val
                        else:
                            score_mate = score_val

                    pv_match = re.search(r"pv (.+)", line)
                    if pv_match:
                        pv = pv_match.group(1).split()

            time.sleep(0.01)

        return EngineResponse(bestmove=bestmove)

    def evaluate_position(self, fen: str, depth: int = 20) -> dict:
        """Get detailed position evaluation."""
        self.set_position(fen)
        response = self.go(SearchParams(depth=depth, movetime_ms=3000))
        return {
            "bestmove": response.bestmove,
            "ponder": response.ponder,
            "score_cp": response.score_cp,
            "score_mate": response.score_mate,
            "depth": response.depth,
            "pv": response.pv,
        }

    def quit(self):
        """Gracefully shut down the engine."""
        if self.process:
            try:
                self._send("quit")
                self.process.wait(timeout=3)
            except Exception:
                pass
            if self.process.poll() is None:
                self.process.kill()
            self.process = None
            self._ready = False
            print("[ENGINE] Stockfish shut down")

    def __del__(self):
        self.quit()
