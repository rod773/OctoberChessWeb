/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

public final class Position
implements Comparable<Position> {
    private final int x;
    private final int y;

    public Position(int posX, int posY) {
        this.x = posX;
        this.y = posY;
    }

    public Position(Position pos, int deltax, int deltay) {
        this(pos.x + deltax, pos.y + deltay);
    }

    public int getX() {
        return this.x;
    }

    public int getY() {
        return this.y;
    }

    public String toString() {
        return "" + (char)(97 + (char)this.x) + (this.y + 1);
    }

    public boolean equals(Position pos) {
        return pos != null && pos.x == this.x && pos.y == this.y;
    }

    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof Position)) {
            return false;
        }
        return this.equals((Position)o);
    }

    public int hashCode() {
        return new Integer(this.x).hashCode() ^ new Integer(this.y).hashCode();
    }

    @Override
    public int compareTo(Position pos) {
        if (pos.y == this.y) {
            return this.x - pos.x;
        }
        return this.y - pos.y;
    }
}

