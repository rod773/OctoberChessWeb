/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;

public class Pawn
extends Piece {
    public Pawn(Piece.Side side) {
        super(side, "Pawn");
    }

    @Override
    public final MoveList getMoves(boolean check) {
        MoveList list = new MoveList(this.getBoard(), check);
        Position pos = this.getPosition();
        Board board = this.getBoard();
        int dir = this.direction();
        Position dest = new Position(pos, 0, 1 * dir);
        Move first = new Move(pos, dest);
        this.addUpgrade(first);
        if (list.addMove(first) && !this.moved().booleanValue()) {
            list.addMove(new Move(pos, new Position(pos, 0, 2 * dir)));
        }
        Move captureLeft = new Move(pos, new Position(pos, -1, 1 * dir));
        this.addUpgrade(captureLeft);
        list.addCaptureOnly(captureLeft);
        Move captureRight = new Move(pos, new Position(pos, 1, 1 * dir));
        this.addUpgrade(captureRight);
        list.addCaptureOnly(captureRight);
        Move last = board.last();
        if (last != null) {
            Position left = new Position(pos, -1, 0);
            Position right = new Position(pos, 1, 0);
            Position lOrigin = last.getOrigin();
            Position lDest = last.getDest();
            if (left.equals(lDest) && lOrigin.getX() == lDest.getX() && lOrigin.getY() == lDest.getY() + dir * 2 && board.getPiece(left) instanceof Pawn) {
                Move passant = new Move(pos, new Position(pos, -1, dir));
                passant.setNext(new Move(left, null));
                list.addMove(passant);
            } else if (right.equals(lDest) && lOrigin.getX() == lDest.getX() && lOrigin.getY() == lDest.getY() + dir * 2 && board.getPiece(right) instanceof Pawn) {
                Move passant = new Move(pos, new Position(pos, 1, dir));
                passant.setNext(new Move(right, null));
                list.addMove(passant);
            }
        }
        return list;
    }

    private void addUpgrade(Move move) {
        if (move.getDest().getY() != this.upgradeRow()) {
            return;
        }
        move.setNext(new Move(move.getDest(), null));
        Move upgrade = new Move(null, move.getDest());
        upgrade.setReplacement("Queen");
        upgrade.setReplacementSide(this.getSide());
        move.getNext().setNext(upgrade);
    }

    private int direction() {
        if (this.getSide() == Piece.Side.WHITE) {
            return 1;
        }
        return -1;
    }

    private int upgradeRow() {
        if (this.getSide() == Piece.Side.BLACK) {
            return 0;
        }
        return this.getBoard().getHeight() - 1;
    }
}

