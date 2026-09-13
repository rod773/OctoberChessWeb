/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.Piece;

public interface Player {
    public Move takeTurn(Board var1, Piece.Side var2);
}

