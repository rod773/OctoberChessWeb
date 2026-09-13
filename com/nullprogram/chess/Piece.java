/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Position;
import com.nullprogram.chess.pieces.ImageServer;
import java.awt.image.BufferedImage;

public abstract class Piece {
    private Side side;
    private Position pos;
    private Board board;
    private int moved = 0;
    private String name;

    protected Piece() {
    }

    protected Piece(Side owner, String pieceName) {
        this.side = owner;
        this.name = pieceName;
    }

    public abstract MoveList getMoves(boolean var1);

    public final void setPosition(Position position) {
        this.pos = position;
    }

    public final Position getPosition() {
        return this.pos;
    }

    public final void setBoard(Board surface) {
        this.board = surface;
    }

    public final Board getBoard() {
        return this.board;
    }

    public final void setSide(Side owner) {
        this.side = owner;
    }

    public final Side getSide() {
        return this.side;
    }

    public final BufferedImage getImage() {
        return ImageServer.getTile(String.valueOf(this.name) + "-" + (Object)((Object)this.side));
    }

    public final Boolean moved() {
        return this.moved != 0;
    }

    public final void incMoved() {
        ++this.moved;
    }

    public final void decMoved() {
        --this.moved;
    }

    public static Side opposite(Side s) {
        if (s == Side.BLACK) {
            return Side.WHITE;
        }
        return Side.BLACK;
    }

    public static enum Side {
        WHITE(1),
        BLACK(-1);

        private int value;

        private Side(int val) {
            this.value = val;
        }

        public int value() {
            return this.value;
        }
    }
}

