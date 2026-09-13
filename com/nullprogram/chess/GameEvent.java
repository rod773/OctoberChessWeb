/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Game;

public class GameEvent {
    public static final int TURN = 0;
    public static final int STATUS = 1;
    public static final int GAME_END = 2;
    private final int type;
    private final Game game;

    public GameEvent(Game where, int eventtype) {
        this.game = where;
        this.type = eventtype;
    }

    public final int getType() {
        return this.type;
    }

    public final Game getGame() {
        return this.game;
    }
}

