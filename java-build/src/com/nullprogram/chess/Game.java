/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.GameEvent;
import com.nullprogram.chess.GameListener;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Player;
import java.util.Collection;
import java.util.concurrent.CopyOnWriteArraySet;
import java.util.logging.Logger;

import java.util.ArrayList;
import java.util.List;

public class Game
implements Runnable {
    private static final Logger LOG = Logger.getLogger("Game");
    private static final double MSEC_TO_SEC = 1000.0;
    private Board board;
    private Player white;
    private Player black;
    private Piece.Side turn;
    private String status = "";
    private float progress;
    private long progressStart;
    private long progressUpdate;
    private double etaUnit;
    private static final double ALPHA = 0.4;
    private volatile Boolean done = false;
    private Piece.Side winner;
    private Collection<GameListener> listeners = new CopyOnWriteArraySet<GameListener>();
    private volatile boolean undoRequested = false;
    private volatile int undoCount = 0;
    private List<Move> moveHistory = new ArrayList<Move>();

    protected Game() {
    }

    public Game(Board gameBoard) {
        this.board = gameBoard;
    }

    public final void seat(Player whitePlayer, Player blackPlayer) {
        this.white = whitePlayer;
        this.black = blackPlayer;
    }

    public final void end() {
        this.listeners.clear();
        this.winner = null;
        this.done = true;
    }

    public final void begin() {
        this.done = false;
        this.turn = Piece.Side.BLACK;
        this.callGameListeners(0);
        new Thread(this).start();
    }

    @Override
    public final void run() {
        while (!this.done.booleanValue()) {
            if (this.undoRequested) {
                this.handleUndo();
                continue;
            }
            Player player;
            if (this.turn == Piece.Side.WHITE) {
                this.turn = Piece.Side.BLACK;
                this.setStatus("Black's turn.");
                player = this.black;
            } else {
                this.turn = Piece.Side.WHITE;
                this.setStatus("White's turn.");
                player = this.white;
            }
            Move move = player.takeTurn(this.getBoard(), this.turn);
            if (move == null) {
                if (this.undoRequested) {
                    continue;
                }
                this.done = true;
                this.setStatus("Game over!");
                this.callGameListeners(2);
                return;
            }
            this.board.move(move);
            this.moveHistory.add(move);
            this.setProgress(0.0f);
            if (this.done.booleanValue()) {
                return;
            }
            Piece.Side opp = Piece.opposite(this.turn);
            if (this.board.checkmate(opp).booleanValue()) {
                this.done = true;
                if (opp == Piece.Side.BLACK) {
                    this.setStatus("White wins!");
                    this.winner = Piece.Side.WHITE;
                } else {
                    this.setStatus("Black wins!");
                    this.winner = Piece.Side.BLACK;
                }
                this.callGameListeners(2);
                return;
            }
            if (this.board.stalemate(opp).booleanValue()) {
                this.done = true;
                this.setStatus("Stalemate!");
                this.winner = null;
                this.callGameListeners(2);
                return;
            }
            this.callGameListeners(0);
        }
    }

    private void handleUndo() {
        this.undoRequested = false;
        int count = this.undoCount;
        this.undoCount = 0;
        if (count <= 0 || this.moveHistory.isEmpty()) {
            return;
        }
        int toUndo = Math.min(count, this.moveHistory.size());
        for (int i = 0; i < toUndo; i++) {
            this.board.undo();
            this.moveHistory.remove(this.moveHistory.size() - 1);
        }
        this.turn = Piece.opposite(this.turn);
        if (this.turn == Piece.Side.BLACK) {
            this.setStatus("Black's turn.");
        } else {
            this.setStatus("White's turn.");
        }
        this.callGameListeners(0);
    }

    public final void requestUndo(int moves) {
        if (!this.done && moves > 0 && !this.moveHistory.isEmpty()) {
            int actualMoves = Math.min(moves, this.moveHistory.size());
            this.undoCount = actualMoves;
            this.undoRequested = true;
        }
    }

    public final boolean canUndo() {
        return !this.done && !this.moveHistory.isEmpty();
    }

    public final Board getBoard() {
        return this.board.copy();
    }

    public final void addGameListener(GameListener listener) {
        this.listeners.add(listener);
    }

    private void callGameListeners(int type) {
        for (GameListener listener : this.listeners) {
            listener.gameEvent(new GameEvent(this, type));
        }
    }

    public final boolean isDone() {
        return this.done;
    }

    public final Piece.Side getWinner() {
        return this.winner;
    }

    public final void setStatus(String message) {
        LOG.info("status: " + message);
        if (message == null) {
            throw new NullPointerException();
        }
        this.status = message;
        this.callGameListeners(1);
    }

    public final String getStatus() {
        return this.status;
    }

    public final void setProgress(float value) {
        LOG.finest("Game progress: " + value);
        this.progress = value;
        if (value == 0.0f) {
            this.progressStart = System.currentTimeMillis();
            this.etaUnit = 0.0;
        } else {
            long diff = System.currentTimeMillis() - this.progressStart;
            double unit = (double)((float)diff / value) / 1000.0;
            this.etaUnit = this.etaUnit == 0.0 ? unit : 0.4 * this.etaUnit + 0.6 * unit;
        }
        this.progressUpdate = System.currentTimeMillis();
        this.callGameListeners(1);
    }

    public final double getETA() {
        long now = System.currentTimeMillis();
        if (this.progress > 0.0f) {
            double diff = (double)(now - this.progressUpdate) / 1000.0;
            double t = this.etaUnit * (1.0 - (double)this.progress) - diff;
            if (t < 0.0) {
                return 0.0;
            }
            return t;
        }
        return Double.POSITIVE_INFINITY;
    }

    public final float getProgress() {
        return this.progress;
    }
}

