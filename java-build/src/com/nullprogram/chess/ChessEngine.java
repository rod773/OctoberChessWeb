package com.nullprogram.chess;

import com.nullprogram.chess.ai.Minimax;
import com.nullprogram.chess.boards.StandardBoard;
import com.nullprogram.chess.boards.EmptyBoard;
import com.nullprogram.chess.pieces.*;

/**
 * TeaVM entry point - exposes the Java chess engine to JavaScript.
 * Pure computation, no AWT, no threading, no I/O.
 */
public class ChessEngine {

    private Board board;

    public ChessEngine() {
        this.board = newStandardBoard();
    }

    private static Board newStandardBoard() {
        Board b = new StandardBoard();
        // Force reference to all piece types
        new Pawn(Piece.Side.WHITE);
        new Knight(Piece.Side.WHITE);
        new Bishop(Piece.Side.WHITE);
        new Rook(Piece.Side.WHITE);
        new Queen(Piece.Side.WHITE);
        new King(Piece.Side.WHITE);
        new Archbishop(Piece.Side.WHITE);
        new Chancellor(Piece.Side.WHITE);
        new EmptyBoard();
        return b;
    }

    public void reset() {
        this.board = newStandardBoard();
    }

    /**
     * Load board from compact notation.
     * 8 rows separated by '|', each row has 8 chars:
     * K/Q/R/B/N/P = white, k/q/r/b/n/p = black, . = empty
     */
    public void loadBoard(String fen) {
        this.board = newStandardBoard();
        for (int y = 0; y < 8; y++) {
            for (int x = 0; x < 8; x++) {
                this.board.setPiece(x, y, null);
            }
        }
        String[] parts = fen.split("\\|");
        int row = 0;
        int col = 0;
        for (int p = 0; p < parts.length && row < 8; p++) {
            String segment = parts[p];
            for (int i = 0; i < segment.length() && col < 8; i++) {
                char c = segment.charAt(i);
                if (c == '/') continue;
                if (c == '.') { col++; continue; }
                Piece.Side side = Character.isUpperCase(c) ? Piece.Side.WHITE : Piece.Side.BLACK;
                char uc = Character.toUpperCase(c);
                Piece piece = null;
                switch (uc) {
                    case 'K': piece = new King(side); break;
                    case 'Q': piece = new Queen(side); break;
                    case 'R': piece = new Rook(side); break;
                    case 'B': piece = new Bishop(side); break;
                    case 'N': piece = new Knight(side); break;
                    case 'P': piece = new Pawn(side); break;
                }
                if (piece != null) {
                    this.board.setPiece(col, row, piece);
                }
                col++;
            }
            if (col >= 8) { col = 0; row++; }
        }
    }

    /**
     * Find best move: returns "fromX,fromY,toX,toY" or "none"
     */
    public String findBestMove(int sideValue, int depth) {
        Piece.Side side = sideValue == 1 ? Piece.Side.WHITE : Piece.Side.BLACK;
        Minimax ai = new Minimax(depth, 1.0, 0.0, 0.1);
        Move move = ai.takeTurn(this.board, side);
        if (move == null || move.getOrigin() == null || move.getDest() == null) {
            return "none";
        }
        Position o = move.getOrigin();
        Position d = move.getDest();
        StringBuilder sb = new StringBuilder();
        sb.append(o.getX()).append(",").append(o.getY()).append(",");
        sb.append(d.getX()).append(",").append(d.getY());

        Move next = move.getNext();
        if (next != null && next.getReplacement() != null) {
            sb.append(",").append(next.getReplacement());
        }
        return sb.toString();
    }

    /**
     * Apply a move. Returns true if valid.
     */
    public boolean applyMove(int fromX, int fromY, int toX, int toY) {
        Position origin = new Position(fromX, fromY);
        Piece piece = this.board.getPiece(origin);
        if (piece == null) return false;

        MoveList moves = this.board.allMoves(piece.getSide(), true);
        Position dest = new Position(toX, toY);
        Move found = moves.getMoveByDest(dest);
        if (found != null) {
            this.board.move(found);
            return true;
        }
        return false;
    }

    public boolean isCheckmate(int sideValue) {
        Piece.Side side = sideValue == 1 ? Piece.Side.WHITE : Piece.Side.BLACK;
        return this.board.checkmate(side);
    }

    public boolean isStalemate(int sideValue) {
        Piece.Side side = sideValue == 1 ? Piece.Side.WHITE : Piece.Side.BLACK;
        return this.board.stalemate(side);
    }

    public boolean isInCheck(int sideValue) {
        Piece.Side side = sideValue == 1 ? Piece.Side.WHITE : Piece.Side.BLACK;
        return this.board.check(side);
    }

    public static void main(String[] args) {
        // TeaVM entry - create engine to keep all classes referenced
        ChessEngine engine = new ChessEngine();
        engine.reset();
    }
}
