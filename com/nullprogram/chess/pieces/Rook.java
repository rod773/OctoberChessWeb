/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;

public class Rook
extends Piece {
    public Rook(Piece.Side side) {
        super(side, "Rook");
    }

    @Override
    public final MoveList getMoves(boolean check) {
        MoveList list = new MoveList(this.getBoard(), check);
        list = Rook.getMoves(this, list);
        return list;
    }

    public static MoveList getMoves(Piece p, MoveList list) {
        Position pos;
        Position home = p.getPosition();
        int x = home.getX();
        int y = home.getY();
        while (x >= 0) {
            if (!list.addCapture(new Move(home, pos = new Position(--x, y))) || !p.getBoard().isFree(pos).booleanValue()) break;
        }
        x = home.getX();
        y = home.getY();
        while (x < p.getBoard().getWidth()) {
            if (!list.addCapture(new Move(home, pos = new Position(++x, y))) || !p.getBoard().isFree(pos).booleanValue()) break;
        }
        x = home.getX();
        y = home.getY();
        while (y >= 0) {
            if (!list.addCapture(new Move(home, pos = new Position(x, --y))) || !p.getBoard().isFree(pos).booleanValue()) break;
        }
        x = home.getX();
        y = home.getY();
        while (y < p.getBoard().getHeight()) {
            if (!list.addCapture(new Move(home, pos = new Position(x, ++y))) || !p.getBoard().isFree(pos).booleanValue()) break;
        }
        return list;
    }
}

