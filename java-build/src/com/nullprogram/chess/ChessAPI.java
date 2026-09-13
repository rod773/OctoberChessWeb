package com.nullprogram.chess;

import com.nullprogram.chess.ai.Minimax;
import com.nullprogram.chess.boards.StandardBoard;
import com.nullprogram.chess.boards.EmptyBoard;
import com.nullprogram.chess.pieces.*;
import org.teavm.jso.JSBody;
import org.teavm.jso.JSFunction;
import org.teavm.jso.JSObject;

/**
 * TeaVM JSO bridge - Java chess engine compiled to JS/Wasm.
 * Exposes engine methods to JavaScript via TeaVM interop.
 */
public class ChessAPI implements JSObject {

    private Board board;

    @JSBody(script = "return new _ChessEngineBridge();")
    public static native ChessAPI create();

    public ChessAPI() {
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

    @JSFunction
    public String findBestMove(String command) {
        // command format: "sideValue|depth|row0|row1|...|row7"
        String[] parts = command.split("\\|");
        int sideValue = Integer.parseInt(parts[0]);
        int depth = Integer.parseInt(parts[1]);
        String[] rows = new String[8];
        for (int i = 0; i < 8; i++) rows[i] = parts[2 + i];

        loadBoard(rows);
        Piece.Side side = sideValue == 1 ? Piece.Side.WHITE : Piece.Side.BLACK;
        Minimax ai = new Minimax(depth, 1.0, 0.0, 0.1);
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

    @JSFunction
    public String getBoard(String command) {
        // command: "row0|row1|...|row7"
        String[] parts = command.split("\\|");
        loadBoard(parts);
        return boardStr();
    }

    private String boardStr() {
        StringBuilder sb = new StringBuilder();
        for (int y = 0; y < 8; y++) {
            if (y > 0) sb.append("|");
            for (int x = 0; x < 8; x++) {
                Piece p = this.board.getPiece(new Position(x, y));
                if (p == null) { sb.append("."); continue; }
                char c;
                String n = p.getClass().getSimpleName();
                switch (n) {
                    case "King": c = 'K'; break;
                    case "Queen": c = 'Q'; break;
                    case "Rook": c = 'R'; break;
                    case "Bishop": c = 'B'; break;
                    case "Knight": c = 'N'; break;
                    case "Pawn": c = 'P'; break;
                    default: c = '.'; break;
                }
                if (p.getSide() == Piece.Side.BLACK) c = Character.toLowerCase(c);
                sb.append(c);
            }
        }
        return sb.toString();
    }

    public static void main(String[] args) {
        // TeaVM entry point - bootstraps the JVM
    }
}
