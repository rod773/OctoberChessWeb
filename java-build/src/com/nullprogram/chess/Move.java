/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;

public final class Move {
    private final Position origin;
    private final Position destination;
    private Move next;
    private Piece captured;
    private String replacement;
    private Piece.Side replacementSide;
    private double score;

    public Move(Position orig, Position dest) {
        this.destination = dest;
        this.origin = orig;
        this.next = null;
    }

    public Move(Move move) {
        this(move.getOrigin(), move.getDest());
        this.captured = move.getCaptured();
        this.replacement = move.getReplacement();
        this.replacementSide = move.getReplacementSide();
        if (move.getNext() != null) {
            this.next = new Move(move.getNext());
        }
    }

    public void setNext(Move move) {
        this.next = move;
    }

    public Move getNext() {
        return this.next;
    }

    public Position getOrigin() {
        return this.origin;
    }

    public Position getDest() {
        return this.destination;
    }

    public void setCaptured(Piece p) {
        this.captured = p;
    }

    public Piece getCaptured() {
        return this.captured;
    }

    public void setReplacement(String pieceName) {
        this.replacement = pieceName;
    }

    public String getReplacement() {
        return this.replacement;
    }

    public void setReplacementSide(Piece.Side side) {
        this.replacementSide = side;
    }

    public Piece.Side getReplacementSide() {
        return this.replacementSide;
    }

    public String toString() {
        return "" + this.origin + this.destination;
    }

    public double getScore() {
        return this.score;
    }

    public void setScore(double newscore) {
        this.score = newscore;
    }
}

