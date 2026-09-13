/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.boards;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;
import com.nullprogram.chess.pieces.Bishop;
import com.nullprogram.chess.pieces.King;
import com.nullprogram.chess.pieces.Knight;
import com.nullprogram.chess.pieces.Pawn;
import com.nullprogram.chess.pieces.Queen;
import com.nullprogram.chess.pieces.Rook;

public class StandardBoard
extends Board {
    static final int WIDTH = 8;
    static final int HEIGHT = 8;
    static final int WHITE_PAWN_ROW = 1;
    static final int BLACK_PAWN_ROW = 6;
    static final int WHITE_ROW = 0;
    static final int BLACK_ROW = 7;
    static final int Q_ROOK = 0;
    static final int Q_KNIGHT = 1;
    static final int Q_BISHOP = 2;
    static final int QUEEN = 3;
    static final int KING = 4;
    static final int K_BISHOP = 5;
    static final int K_KNIGHT = 6;
    static final int K_ROOK = 7;

    public StandardBoard() {
        this.setWidth(8);
        this.setHeight(8);
        this.clear();
        int x = 0;
        while (x < 8) {
            this.setPiece(x, 1, new Pawn(Piece.Side.WHITE));
            this.setPiece(x, 6, new Pawn(Piece.Side.BLACK));
            ++x;
        }
        this.setPiece(0, 0, new Rook(Piece.Side.WHITE));
        this.setPiece(7, 0, new Rook(Piece.Side.WHITE));
        this.setPiece(0, 7, new Rook(Piece.Side.BLACK));
        this.setPiece(7, 7, new Rook(Piece.Side.BLACK));
        this.setPiece(1, 0, new Knight(Piece.Side.WHITE));
        this.setPiece(6, 0, new Knight(Piece.Side.WHITE));
        this.setPiece(1, 7, new Knight(Piece.Side.BLACK));
        this.setPiece(6, 7, new Knight(Piece.Side.BLACK));
        this.setPiece(2, 0, new Bishop(Piece.Side.WHITE));
        this.setPiece(5, 0, new Bishop(Piece.Side.WHITE));
        this.setPiece(2, 7, new Bishop(Piece.Side.BLACK));
        this.setPiece(5, 7, new Bishop(Piece.Side.BLACK));
        this.setPiece(3, 0, new Queen(Piece.Side.WHITE));
        this.setPiece(3, 7, new Queen(Piece.Side.BLACK));
        this.setPiece(4, 0, new King(Piece.Side.WHITE));
        this.setPiece(4, 7, new King(Piece.Side.BLACK));
    }

    @Override
    public final Boolean checkmate(Piece.Side side) {
        return this.check(side) != false && this.moveCount(side) == 0;
    }

    @Override
    public final Boolean stalemate(Piece.Side side) {
        return this.check(side) == false && this.moveCount(side) == 0;
    }

    public final int moveCount(Piece.Side side) {
        int count = 0;
        int y = 0;
        while (y < this.getHeight()) {
            int x = 0;
            while (x < this.getWidth()) {
                Piece p = this.getPiece(new Position(x, y));
                if (p != null && p.getSide() == side) {
                    count += p.getMoves(true).size();
                }
                ++x;
            }
            ++y;
        }
        return count;
    }

    @Override
    public final Boolean check(Piece.Side side) {
        Piece.Side attacker = side == Piece.Side.WHITE ? Piece.Side.BLACK : Piece.Side.WHITE;
        Position kingPos = this.findKing(side);
        if (kingPos == null) {
            return false;
        }
        int y = 0;
        while (y < this.getHeight()) {
            int x = 0;
            while (x < this.getWidth()) {
                Piece p = this.getPiece(new Position(x, y));
                if (p != null && p.getSide() == attacker && p.getMoves(false).containsDest(kingPos)) {
                    return true;
                }
                ++x;
            }
            ++y;
        }
        return false;
    }
}

