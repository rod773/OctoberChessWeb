package com.nullprogram.chess;

import com.nullprogram.chess.ai.Minimax;
import com.nullprogram.chess.boards.StandardBoard;
import com.nullprogram.chess.boards.EmptyBoard;
import com.nullprogram.chess.pieces.*;
import org.teavm.jso.JSBody;

/**
 * TeaVM entry point - Java chess engine compiled to JS.
 * Uses @JSBody for JS interop (reads/writes self._chessCmd / self._chessResult).
 */
public class ChessEngine {

    private Board board;

    public ChessEngine() {
        this.board = newBoard();
    }

    private static Board newBoard() {
        Board b = new StandardBoard();
        Piece.Side w = Piece.Side.WHITE;
        new Pawn(w); new Knight(w); new Bishop(w); new Rook(w);
        new Queen(w); new King(w); new Archbishop(w); new Chancellor(w);
        new EmptyBoard();
        return b;
    }

    private void loadBoard(String[] rows) {
        this.board = newBoard();
        for (int y = 0; y < 8; y++) {
            for (int x = 0; x < 8; x++) {
                this.board.setPiece(x, y, null);
            }
        }
        for (int y = 0; y < rows.length && y < 8; y++) {
            String row = rows[y];
            for (int x = 0; x < row.length() && x < 8; x++) {
                char c = row.charAt(x);
                if (c == '.') continue;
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
                if (piece != null) this.board.setPiece(x, y, piece);
            }
        }
    }

    private String processCommand(String cmd) {
        String[] parts = cmd.split("\\|", -1);
        String action = parts[0];

        if ("findBestMove".equals(action)) {
            int sideVal = Integer.parseInt(parts[1]);
            int depth = Integer.parseInt(parts[2]);
            long timeMs = 0;
            try { timeMs = Long.parseLong(parts[3]); } catch (Exception ignored) {}
            if (timeMs <= 0) timeMs = (long) depth * 2000;
            String[] rows = new String[8];
            for (int i = 0; i < 8; i++) rows[i] = parts[4 + i];
            loadBoard(rows);

            Piece.Side side = sideVal == 1 ? Piece.Side.WHITE : Piece.Side.BLACK;
            Minimax ai = new Minimax(depth, 1.0, 0.0, 0.1, timeMs);
            Move move = ai.takeTurn(this.board, side);
            if (move == null || move.getOrigin() == null || move.getDest() == null) return "none";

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

        return "error:unknown_command";
    }

    @JSBody(script = "return typeof self !== 'undefined' ? self._chessCmd : null;")
    private static native String getCmd();

    @JSBody(script = "if (typeof self !== 'undefined') self._chessResult = r;", params = {"r"})
    private static native void setResult(String r);

    public static void main(String[] args) {
        String cmd = getCmd();
        if (cmd != null) {
            String result;
            try {
                ChessEngine engine = new ChessEngine();
                result = engine.processCommand(cmd);
            } catch (Exception e) {
                result = "error:" + e.getMessage();
            }
            setResult(result);
        }
    }
}
