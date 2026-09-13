/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;

public class Knight
extends Piece {
    static final int NEAR = 1;
    static final int FAR = 2;

    public Knight(Piece.Side side) {
        super(side, "Knight");
    }

    @Override
    public final MoveList getMoves(boolean check) {
        MoveList list = new MoveList(this.getBoard(), check);
        list = Knight.getMoves(this, list);
        return list;
    }

    public static MoveList getMoves(Piece p, MoveList list) {
        Position pos = p.getPosition();
        list.addCapture(new Move(pos, new Position(pos, 1, 2)));
        list.addCapture(new Move(pos, new Position(pos, 2, 1)));
        list.addCapture(new Move(pos, new Position(pos, -2, 1)));
        list.addCapture(new Move(pos, new Position(pos, -2, -1)));
        list.addCapture(new Move(pos, new Position(pos, 2, -1)));
        list.addCapture(new Move(pos, new Position(pos, 1, -2)));
        list.addCapture(new Move(pos, new Position(pos, -1, -2)));
        list.addCapture(new Move(pos, new Position(pos, -1, 2)));
        return list;
    }
}

