package com.nullprogram.chess.ai;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;
import com.nullprogram.chess.pieces.*;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public class Minimax {
    private Piece.Side side;
    private Map<String, Double> values;
    private int maxDepth;
    private double wMaterial;
    private double wSafety;
    private double wMobility;
    private long deadline;
    private boolean timedOut;

    public Minimax() {
        this(4, 1.0, 0.0, 0.1, 0);
    }

    public Minimax(int depth, double material, double safety, double mobility) {
        this(depth, material, safety, mobility, 0);
    }

    public Minimax(int depth, double material, double safety, double mobility, long timeLimitMs) {
        this.maxDepth = depth;
        this.wMaterial = material;
        this.wSafety = safety;
        this.wMobility = mobility;
        this.values = new HashMap<>();
        this.values.put("Pawn", 100.0);
        this.values.put("Knight", 320.0);
        this.values.put("Bishop", 330.0);
        this.values.put("Rook", 500.0);
        this.values.put("Queen", 900.0);
        this.values.put("King", 20000.0);
        this.values.put("Chancellor", 1200.0);
        this.values.put("Archbishop", 1200.0);
        this.timedOut = false;
        if (timeLimitMs > 0) {
            this.deadline = System.currentTimeMillis() + timeLimitMs;
        } else {
            this.deadline = Long.MAX_VALUE;
        }
    }

    public Move takeTurn(Board board, Piece.Side currentSide) {
        this.side = currentSide;
        this.timedOut = false;
        MoveList moves = board.allMoves(this.side, true);
        ArrayList<Move> moveList = new ArrayList<>();
        for (Move m : moves) {
            moveList.add(m);
        }
        Collections.shuffle(moveList);

        Move bestMove = null;
        for (Move move : moveList) {
            if (System.currentTimeMillis() >= this.deadline) {
                this.timedOut = true;
                break;
            }
            Board callboard = board.copy();
            callboard.move(move);
            double beta = bestMove != null ? -bestMove.getScore() : Double.POSITIVE_INFINITY;
            double v = this.search(callboard, this.maxDepth - 1, Piece.opposite(this.side), Double.NEGATIVE_INFINITY, beta);
            move.setScore(-v);
            if (bestMove == null || move.getScore() > bestMove.getScore()) {
                bestMove = move;
            }
        }
        return bestMove;
    }

    private double search(Board b, int depth, Piece.Side s, double alpha, double beta) {
        if (depth == 0 || System.currentTimeMillis() >= this.deadline) {
            double v = this.valuate(b);
            return s != this.side ? -v : v;
        }
        Piece.Side opps = Piece.opposite(s);
        double best = alpha;
        MoveList list = b.allMoves(s, true);
        for (Move move : list) {
            b.move(move);
            best = Math.max(best, -this.search(b, depth - 1, opps, -beta, -best));
            b.undo();
            if (beta <= best) return best;
        }
        return best;
    }

    private double valuate(Board b) {
        double material = this.materialValue(b);
        double kingSafety = this.kingInsafetyValue(b);
        double mobility = this.mobilityValue(b);
        return material * this.wMaterial + kingSafety * this.wSafety + mobility * this.wMobility;
    }

    private double materialValue(Board b) {
        double value = 0.0;
        for (int y = 0; y < b.getHeight(); y++) {
            for (int x = 0; x < b.getWidth(); x++) {
                Position pos = new Position(x, y);
                Piece p = b.getPiece(pos);
                if (p != null) {
                    Double pieceVal = this.values.get(p.getClass().getSimpleName());
                    if (pieceVal != null) {
                        value += pieceVal * (double) p.getSide().value();
                    }
                }
            }
        }
        return value * (double) this.side.value();
    }

    private double kingInsafetyValue(Board b) {
        return this.kingInsafetyFor(b, Piece.opposite(this.side)) - this.kingInsafetyFor(b, this.side);
    }

    private double kingInsafetyFor(Board b, Piece.Side s) {
        Position king = b.findKing(s);
        if (king == null) return Double.POSITIVE_INFINITY;
        MoveList list = new MoveList(b, false);
        Piece kingPiece = b.getPiece(king);
        if (kingPiece != null) {
            Rook.getMoves(kingPiece, list);
            Bishop.getMoves(kingPiece, list);
        }
        return list.size();
    }

    private double mobilityValue(Board b) {
        return b.allMoves(this.side, false).size() - b.allMoves(Piece.opposite(this.side), false).size();
    }
}
