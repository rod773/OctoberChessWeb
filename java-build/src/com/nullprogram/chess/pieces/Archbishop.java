/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.pieces.Bishop;
import com.nullprogram.chess.pieces.Knight;

public class Archbishop
extends Piece {
    public Archbishop(Piece.Side side) {
        super(side, "Archbishop");
    }

    @Override
    public final MoveList getMoves(boolean check) {
        MoveList list = new MoveList(this.getBoard(), check);
        list = Bishop.getMoves(this, list);
        list = Knight.getMoves(this, list);
        return list;
    }
}

