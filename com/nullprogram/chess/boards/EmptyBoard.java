/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.boards;

import com.nullprogram.chess.boards.StandardBoard;

public class EmptyBoard
extends StandardBoard {
    static final int DEFAULT_WIDTH = 8;
    static final int DEFAULT_HEIGHT = 8;

    public EmptyBoard() {
        this(8, 8);
    }

    public EmptyBoard(int width, int height) {
        this.setWidth(width);
        this.setHeight(height);
        this.clear();
    }
}

