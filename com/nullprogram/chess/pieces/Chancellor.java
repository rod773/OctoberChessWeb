/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.pieces.Knight;
import com.nullprogram.chess.pieces.Rook;

public class Chancellor
extends Piece {
    public Chancellor(Piece.Side side) {
        super(side, "Chancellor");
    }

    @Override
    public final MoveList getMoves(boolean check) {
        MoveList list = new MoveList(this.getBoard(), check);
        list = Rook.getMoves(this, list);
        list = Knight.getMoves(this, list);
        return list;
    }
}

