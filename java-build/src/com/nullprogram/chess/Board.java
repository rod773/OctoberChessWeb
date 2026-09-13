/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Position;
import com.nullprogram.chess.boards.BoardFactory;
import com.nullprogram.chess.pieces.King;
import com.nullprogram.chess.pieces.PieceFactory;

public abstract class Board {
    private Piece[][] board;
    private int boardWidth;
    private int boardHeight;
    private MoveList moves = new MoveList(this);

    public final void clear() {
        this.board = new Piece[this.boardWidth][this.boardHeight];
    }

    public abstract Boolean checkmate(Piece.Side var1);

    public abstract Boolean stalemate(Piece.Side var1);

    public abstract Boolean check(Piece.Side var1);

    public final Boolean check() {
        return this.check(Piece.Side.WHITE) != false || this.check(Piece.Side.BLACK) != false;
    }

    public final Boolean checkmate() {
        return this.checkmate(Piece.Side.WHITE) != false || this.checkmate(Piece.Side.BLACK) != false;
    }

    public final Boolean stalemate() {
        return this.stalemate(Piece.Side.WHITE) != false || this.stalemate(Piece.Side.BLACK) != false;
    }

    public final Position findKing(Piece.Side side) {
        int y = 0;
        while (y < this.getHeight()) {
            int x = 0;
            while (x < this.getWidth()) {
                Position pos = new Position(x, y);
                Piece p = this.getPiece(pos);
                if (p != null && p instanceof King && p.getSide() == side) {
                    return pos;
                }
                ++x;
            }
            ++y;
        }
        return null;
    }

    protected final void setWidth(int width) {
        this.boardWidth = width;
    }

    public final int getWidth() {
        return this.boardWidth;
    }

    protected final void setHeight(int height) {
        this.boardHeight = height;
    }

    public final int getHeight() {
        return this.boardHeight;
    }

    public final void setPiece(int x, int y, Piece p) {
        this.setPiece(new Position(x, y), p);
    }

    public final void setPiece(Position pos, Piece p) {
        this.board[pos.getX()][pos.getY()] = p;
        if (p != null) {
            p.setPosition(pos);
            p.setBoard(this);
        }
    }

    public final Piece getPiece(Position pos) {
        return this.board[pos.getX()][pos.getY()];
    }

    public final void move(Move move) {
        this.moves.add(move);
        this.execMove(move);
    }

    private void execMove(Move move) {
        if (move == null) {
            return;
        }
        Position a = move.getOrigin();
        Position b = move.getDest();
        if (a != null && b != null) {
            move.setCaptured(this.getPiece(b));
            this.setPiece(b, this.getPiece(a));
            this.setPiece(a, null);
            this.getPiece(b).setPosition(b);
            this.getPiece(b).incMoved();
        } else if (a != null && b == null) {
            move.setCaptured(this.getPiece(a));
            this.setPiece(a, null);
        } else {
            this.setPiece(b, PieceFactory.create(move.getReplacement(), move.getReplacementSide()));
        }
        this.execMove(move.getNext());
    }

    public final void undo() {
        this.execUndo(this.moves.pop());
    }

    private void execUndo(Move move) {
        if (move == null) {
            return;
        }
        this.execUndo(move.getNext());
        Position a = move.getOrigin();
        Position b = move.getDest();
        if (a != null && b != null) {
            this.setPiece(a, this.getPiece(b));
            this.setPiece(b, move.getCaptured());
            this.getPiece(a).setPosition(a);
            this.getPiece(a).decMoved();
        } else if (a != null && b == null) {
            this.setPiece(a, move.getCaptured());
        } else {
            this.setPiece(b, null);
        }
    }

    public final Move last() {
        return this.moves.peek();
    }

    public final Boolean isEmpty(Position pos) {
        return this.getPiece(pos) == null;
    }

    public final Boolean isEmpty(Position pos, Piece.Side side) {
        Piece p = this.getPiece(pos);
        if (p == null) {
            return true;
        }
        return p.getSide() != side;
    }

    public final Boolean inRange(Position pos) {
        return pos.getX() >= 0 && pos.getY() >= 0 && pos.getX() < this.boardWidth && pos.getY() < this.boardHeight;
    }

    public final Boolean isFree(Position pos) {
        return this.inRange(pos) != false && this.isEmpty(pos) != false;
    }

    public final Boolean isFree(Position pos, Piece.Side side) {
        return this.inRange(pos) != false && this.isEmpty(pos, side) != false;
    }

    public final Board copy() {
        Board fresh = BoardFactory.create(this.getClass());
        for (Move move : this.moves) {
            fresh.move(new Move(move));
        }
        return fresh;
    }

    public final MoveList allMoves(Piece.Side side, boolean check) {
        MoveList list = new MoveList(this, false);
        int y = 0;
        while (y < this.boardHeight) {
            int x = 0;
            while (x < this.boardWidth) {
                Piece p = this.board[x][y];
                if (p != null && p.getSide() == side) {
                    list.addAll(p.getMoves(check));
                }
                ++x;
            }
            ++y;
        }
        return list;
    }

    public final int moveCount() {
        return this.moves.size();
    }
}

