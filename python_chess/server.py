"""
OctoberChess API Server

FastAPI backend that runs Stockfish and exposes REST + WebSocket endpoints
for the TypeScript frontend to consume.

Usage:
    pip install fastapi uvicorn python-chess
    python server.py --engine /path/to/stockfish

Endpoints:
    POST /api/game/new          - Start new game
    POST /api/game/move         - Make a move
    POST /api/game/ai-move      - Get AI move
    GET  /api/game/state        - Get game state
    GET  /api/game/legal-moves  - Get legal moves
    POST /api/game/evaluate     - Evaluate position
    WS   /ws/game               - WebSocket for real-time play
"""

import os
import sys
import json
import time
import argparse
import asyncio
from typing import Optional, List, Dict, Any
from dataclasses import dataclass, asdict
from enum import Enum

try:
    import chess
except ImportError:
    print("[ERROR] python-chess not installed: pip install python-chess")
    sys.exit(1)

try:
    from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel
except ImportError:
    print("[ERROR] FastAPI not installed: pip install fastapi uvicorn")
    sys.exit(1)

import uvicorn

# Add python_chess directory to path for engine import
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "python_chess"))
from engine import StockfishEngine, EngineConfig, SearchParams


# ---------------------------------------------------------------------------
# Data models
# ---------------------------------------------------------------------------

class GameConfig(BaseModel):
    engine_path: str = "stockfish"
    player_color: str = "white"
    difficulty: int = 10
    think_time_ms: int = 2000
    threads: int = 2
    hash_mb: int = 128


class MoveRequest(BaseModel):
    move: str  # UCI format


class EvaluateRequest(BaseModel):
    depth: int = 20


class GameStateResponse(BaseModel):
    fen: str
    turn: str
    is_check: bool
    is_checkmate: bool
    is_stalemate: bool
    is_draw: bool
    is_game_over: bool
    result: str
    move_history: List[str]
    legal_moves: List[str]


# ---------------------------------------------------------------------------
# Game session
# ---------------------------------------------------------------------------

class GameSession:
    """Manages a single chess game session with Stockfish."""

    def __init__(self, config: GameConfig):
        self.config = config
        self.board = chess.Board()
        self.move_history: List[str] = []
        self.player_color = chess.WHITE if config.player_color == "white" else chess.BLACK

        # Initialize Stockfish
        engine_config = EngineConfig(
            threads=config.threads,
            hash_mb=config.hash_mb,
            skill_level=config.difficulty,
            move_overhead_ms=50,
        )
        self.engine = StockfishEngine(config.engine_path, engine_config)
        if not self.engine.start():
            raise RuntimeError(f"Failed to start Stockfish at: {config.engine_path}")

        self.game_over = False
        self.result = "ongoing"

    def get_state(self) -> dict:
        """Get current game state."""
        result = "ongoing"
        if self.board.is_checkmate():
            winner = "black" if self.board.turn == chess.WHITE else "white"
            result = f"checkmate_{winner}"
        elif self.board.is_stalemate():
            result = "stalemate"
        elif self.board.is_draw():
            result = "draw"

        return {
            "fen": self.board.fen(),
            "turn": "white" if self.board.turn == chess.WHITE else "black",
            "is_check": self.board.is_check(),
            "is_checkmate": self.board.is_checkmate(),
            "is_stalemate": self.board.is_stalemate(),
            "is_draw": self.board.is_draw(),
            "is_game_over": self.board.is_game_over(),
            "result": result,
            "move_history": list(self.move_history),
            "legal_moves": [m.uci() for m in self.board.legal_moves],
            "player_color": "white" if self.player_color == chess.WHITE else "black",
        }

    def make_move(self, move_uci: str) -> dict:
        """Make a player move."""
        try:
            move = chess.Move.from_uci(move_uci)
            if move not in self.board.legal_moves:
                return {"success": False, "error": "Illegal move"}

            san = self.board.san(move)
            self.board.push(move)
            self.move_history.append(san)

            return {"success": True, "san": san, "state": self.get_state()}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def get_ai_move(self) -> dict:
        """Get Stockfish's best move."""
        if self.board.is_game_over():
            return {"success": False, "error": "Game is over"}

        # Search parameters based on game phase
        piece_count = len(self.board.piece_map())
        if piece_count <= 10:
            depth, movetime = 25, self.config.think_time_ms * 2
        elif piece_count <= 20:
            depth, movetime = 20, self.config.think_time_ms
        else:
            depth, movetime = 15, self.config.think_time_ms

        start = time.time()
        self.engine.set_position(self.board.fen())
        response = self.engine.go(SearchParams(depth=depth, movetime_ms=movetime))
        elapsed = time.time() - start

        if response.bestmove and response.bestmove != "0000":
            try:
                move = chess.Move.from_uci(response.bestmove)
                if move in self.board.legal_moves:
                    san = self.board.san(move)
                    self.board.push(move)
                    self.move_history.append(san)

                    return {
                        "success": True,
                        "move": response.bestmove,
                        "san": san,
                        "ponder": response.ponder,
                        "score_cp": response.score_cp,
                        "score_mate": response.score_mate,
                        "depth": response.depth,
                        "pv": response.pv,
                        "think_time": round(elapsed, 2),
                        "state": self.get_state(),
                    }
            except Exception as e:
                return {"success": False, "error": f"Engine move error: {e}"}

        return {"success": False, "error": "No valid move from engine"}

    def evaluate(self, depth: int = 20) -> dict:
        """Evaluate current position."""
        self.engine.set_position(self.board.fen())
        response = self.engine.go(SearchParams(depth=depth, movetime_ms=3000))
        return {
            "bestmove": response.bestmove,
            "ponder": response.ponder,
            "score_cp": response.score_cp,
            "score_mate": response.score_mate,
            "depth": response.depth,
            "pv": response.pv,
        }

    def new_game(self, player_color: Optional[str] = None):
        """Reset the game."""
        if player_color:
            self.player_color = chess.WHITE if player_color == "white" else chess.BLACK
        self.board = chess.Board()
        self.move_history = []
        self.game_over = False
        self.result = "ongoing"

    def quit(self):
        """Shut down the engine."""
        self.engine.quit()


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(title="OctoberChess API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global game session (single player for now)
game_session: Optional[GameSession] = None


@app.on_event("startup")
async def startup():
    """Initialize engine on server start."""
    global game_session
    engine_path = os.environ.get("STOCKFISH_PATH", "stockfish")
    config = GameConfig(engine_path=engine_path)
    try:
        game_session = GameSession(config)
        print(f"[SERVER] Stockfish ready: {engine_path}")
    except Exception as e:
        print(f"[SERVER] WARNING: Stockfish not available: {e}")
        print("[SERVER] AI moves will be unavailable")


@app.on_event("shutdown")
async def shutdown():
    """Clean up engine on server stop."""
    if game_session:
        game_session.quit()


@app.get("/api/health")
async def health():
    """Health check endpoint."""
    return {
        "status": "ok",
        "engine_available": game_session is not None,
    }


@app.post("/api/game/new")
async def new_game(config: Optional[GameConfig] = None):
    """Start a new game."""
    global game_session
    try:
        if config:
            game_session = GameSession(config)
        elif game_session:
            game_session.new_game()
        else:
            raise HTTPException(status_code=503, detail="Engine not available")
        return {"success": True, "state": game_session.get_state()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/game/state")
async def get_state():
    """Get current game state."""
    if not game_session:
        raise HTTPException(status_code=503, detail="No game session")
    return game_session.get_state()


@app.post("/api/game/move")
async def make_move(req: MoveRequest):
    """Make a player move."""
    if not game_session:
        raise HTTPException(status_code=503, detail="No game session")
    return game_session.make_move(req.move)


@app.post("/api/game/ai-move")
async def get_ai_move():
    """Get AI's best move."""
    if not game_session:
        raise HTTPException(status_code=503, detail="No game session")
    return game_session.get_ai_move()


@app.get("/api/game/legal-moves")
async def get_legal_moves(square: Optional[str] = None):
    """Get legal moves, optionally from a specific square."""
    if not game_session:
        raise HTTPException(status_code=503, detail="No game session")

    if square:
        try:
            sq = chess.parse_square(square)
            moves = [
                m.uci() for m in game_session.board.legal_moves
                if m.from_square == sq
            ]
            return {"moves": moves}
        except ValueError:
            return {"moves": []}
    else:
        return {"moves": [m.uci() for m in game_session.board.legal_moves]}


@app.post("/api/game/evaluate")
async def evaluate(req: EvaluateRequest):
    """Evaluate current position."""
    if not game_session:
        raise HTTPException(status_code=503, detail="No game session")
    return game_session.evaluate(req.depth)


@app.post("/api/game/config")
async def update_config(config: GameConfig):
    """Update engine configuration and restart."""
    global game_session
    try:
        if game_session:
            game_session.quit()
        game_session = GameSession(config)
        return {"success": True, "state": game_session.get_state()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------------------------------------------------------
# WebSocket for real-time play
# ---------------------------------------------------------------------------

@app.websocket("/ws/game")
async def websocket_game(websocket: WebSocket):
    """WebSocket endpoint for real-time game play."""
    await websocket.accept()

    # Send initial state
    if game_session:
        await websocket.send_json({"type": "state", "data": game_session.get_state()})

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "move":
                # Player move
                result = game_session.make_move(data["move"])
                await websocket.send_json({"type": "move_result", "data": result})

                # Auto-reply with AI move if game continues
                if result.get("success") and not game_session.board.is_game_over():
                    await websocket.send_json({"type": "ai_thinking", "data": {}})
                    ai_result = game_session.get_ai_move()
                    await websocket.send_json({"type": "ai_move", "data": ai_result})

            elif msg_type == "new_game":
                color = data.get("player_color", "white")
                game_session.new_game(color)
                await websocket.send_json({"type": "state", "data": game_session.get_state()})

            elif msg_type == "evaluate":
                depth = data.get("depth", 20)
                eval_result = game_session.evaluate(depth)
                await websocket.send_json({"type": "evaluation", "data": eval_result})

            elif msg_type == "legal_moves":
                square = data.get("square")
                if square:
                    sq = chess.parse_square(square)
                    moves = [m.uci() for m in game_session.board.legal_moves if m.from_square == sq]
                else:
                    moves = [m.uci() for m in game_session.board.legal_moves]
                await websocket.send_json({"type": "legal_moves", "data": {"moves": moves}})

    except WebSocketDisconnect:
        print("[WS] Client disconnected")
    except Exception as e:
        print(f"[WS] Error: {e}")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="OctoberChess API Server")
    parser.add_argument("--host", default="0.0.0.0", help="Host to bind")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on")
    parser.add_argument("--engine", default="stockfish", help="Path to Stockfish binary")
    args = parser.parse_args()

    os.environ["STOCKFISH_PATH"] = args.engine

    print(f"[SERVER] Starting OctoberChess API on {args.host}:{args.port}")
    print(f"[SERVER] Stockfish path: {args.engine}")
    uvicorn.run(app, host=args.host, port=args.port)
