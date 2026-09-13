/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;
import java.util.ArrayList;

public class MoveList
extends ArrayList<Move> {
    private static final long serialVersionUID = 1L;
    private Board board;
    private boolean check;

    public MoveList(Board verifyBoard) {
        this(verifyBoard, true);
    }

    public MoveList(Board verifyBoard, boolean checkCheck) {
        this.board = verifyBoard;
        this.check = checkCheck;
    }

    public final boolean addMove(Move move) {
        if (this.board.isFree(move.getDest()).booleanValue()) {
            if (!this.causesCheck(move)) {
                super.add(move);
                return true;
            }
            return true;
        }
        return false;
    }

    public final boolean addCapture(Move move) {
        Piece p = this.board.getPiece(move.getOrigin());
        if (this.board.isFree(move.getDest(), p.getSide()).booleanValue()) {
            if (!this.causesCheck(move)) {
                super.add(move);
                return true;
            }
            return true;
        }
        return false;
    }

    public final boolean addCaptureOnly(Move move) {
        Piece p = this.board.getPiece(move.getOrigin());
        if (this.board.isFree(move.getDest(), p.getSide()).booleanValue() && !this.board.isFree(move.getDest()).booleanValue() && !this.causesCheck(move)) {
            super.add(move);
            return true;
        }
        return false;
    }

    private boolean causesCheck(Move move) {
        if (!this.check) {
            return false;
        }
        Piece p = this.board.getPiece(move.getOrigin());
        this.board.move(move);
        boolean ret = this.board.check(p.getSide());
        this.board.undo();
        return ret;
    }

    public final boolean containsDest(Position pos) {
        for (Move move : this) {
            if (!pos.equals(move.getDest())) continue;
            return true;
        }
        return false;
    }

    public final Move getMoveByDest(Position dest) {
        for (Move move : this) {
            if (!dest.equals(move.getDest())) continue;
            return move;
        }
        return null;
    }

    public final Move pop() {
        if (this.isEmpty()) {
            return null;
        }
        Move last = (Move)this.get(this.size() - 1);
        this.remove(this.size() - 1);
        return last;
    }

    public final Move peek() {
        if (this.isEmpty()) {
            return null;
        }
        return (Move)this.get(this.size() - 1);
    }
}

