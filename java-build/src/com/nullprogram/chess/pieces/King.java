/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;

public class King
extends Piece {
    private MoveList enemy;
    private Boolean inCheck;

    public King(Piece.Side side) {
        super(side, "King");
    }

    @Override
    public final MoveList getMoves(boolean check) {
        MoveList list = new MoveList(this.getBoard(), check);
        Position pos = this.getPosition();
        int y = -1;
        while (y <= 1) {
            int x = -1;
            while (x <= 1) {
                if (x != 0 || y != 0) {
                    list.addCapture(new Move(pos, new Position(pos, x, y)));
                }
                ++x;
            }
            ++y;
        }
        this.enemy = null;
        this.inCheck = null;
        if (check && !this.moved().booleanValue()) {
            Move right;
            Move left = this.castle(-1);
            if (left != null) {
                list.add(left);
            }
            if ((right = this.castle(1)) != null) {
                list.add(right);
            }
        }
        return list;
    }

    private Move castle(int dir) {
        int dist = this.getBoard().getWidth() / 2 - 2;
        Position pos = this.getPosition();
        int max = dir < 0 ? 0 : this.getBoard().getWidth() - 1;
        Position rookPos = new Position(max, pos.getY());
        Piece rook = this.getBoard().getPiece(rookPos);
        if (rook == null || rook.moved().booleanValue()) {
            return null;
        }
        if (this.emptyRow(this.getPosition(), dir, max) && !this.inCheck()) {
            Position kpos = new Position(pos, dir * dist, 0);
            Move kingDest = new Move(pos, kpos);
            Position rpos = new Position(pos, dir * dist - dir, 0);
            Move rookDest = new Move(rookPos, rpos);
            kingDest.setNext(rookDest);
            return kingDest;
        }
        return null;
    }

    private boolean emptyRow(Position start, int dir, int max) {
        int i = start.getX() + dir;
        while (i != max) {
            Position pos = new Position(i, start.getY());
            if (this.getBoard().getPiece(pos) != null || this.enemyMoves().containsDest(pos)) {
                return false;
            }
            i += dir;
        }
        return true;
    }

    private MoveList enemyMoves() {
        if (this.enemy != null) {
            return this.enemy;
        }
        this.enemy = this.getBoard().allMoves(King.opposite(this.getSide()), false);
        return this.enemy;
    }

    private boolean inCheck() {
        if (this.inCheck != null) {
            return this.inCheck;
        }
        this.inCheck = this.getBoard().check(this.getSide());
        return this.inCheck;
    }
}

