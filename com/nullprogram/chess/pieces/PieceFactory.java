/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import com.nullprogram.chess.Piece;
import com.nullprogram.chess.pieces.Queen;

public class PieceFactory {
    public static Piece create(String name, Piece.Side side) {
        if ("Queen".equals(name)) {
            return new Queen(side);
        }
        return null;
    }
}

