/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.boards;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.boards.EmptyBoard;
import com.nullprogram.chess.boards.Gothic;
import com.nullprogram.chess.boards.StandardBoard;

public class BoardFactory {
    private static Class gothic = new Gothic().getClass();
    private static Class standard = new StandardBoard().getClass();
    private static Class empty = new EmptyBoard().getClass();

    public static Board create(Class board) {
        if (board.equals(standard)) {
            return new StandardBoard();
        }
        if (board.equals(gothic)) {
            return new Gothic();
        }
        if (board.equals(empty)) {
            return new EmptyBoard();
        }
        return null;
    }
}

