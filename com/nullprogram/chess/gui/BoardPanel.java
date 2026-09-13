/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.gui;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.GameEvent;
import com.nullprogram.chess.GameListener;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Player;
import com.nullprogram.chess.Position;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Dimension;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.Stroke;
import java.awt.event.MouseEvent;
import java.awt.event.MouseListener;
import java.awt.geom.AffineTransform;
import java.awt.geom.NoninvertibleTransformException;
import java.awt.geom.Point2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.util.concurrent.CountDownLatch;
import java.util.logging.Logger;
import javax.swing.JComponent;

public class BoardPanel
extends JComponent
implements MouseListener,
Player,
GameListener {
    private static final Logger LOG = Logger.getLogger("gui.BoardPanel");
    private static final double TILE_SIZE = 200.0;
    private static final Shape TILE = new Rectangle2D.Double(0.0, 0.0, 200.0, 200.0);
    static final int HIGHLIGHT_PADDING = 15;
    static final Stroke HIGHLIGHT_STROKE = new BasicStroke(12.0f);
    private static final Shape HIGHLIGHT = new RoundRectangle2D.Double(15.0, 15.0, 170.0, 170.0, 60.0, 60.0);
    private static final long serialVersionUID = 1L;
    private Board board;
    private boolean flipped = true;
    private Position selected = null;
    private MoveList moves = null;
    static final Color DARK = new Color(209, 139, 71);
    static final Color LIGHT = new Color(255, 206, 158);
    static final Color SELECTED = new Color(0, 255, 255);
    static final Color MOVEMENT = new Color(127, 0, 0);
    static final Color LAST = new Color(0, 127, 255);
    static final int MIN_SIZE = 25;
    static final int PREF_SIZE = 75;
    private Mode mode = Mode.WAIT;
    private Piece.Side side;
    private CountDownLatch latch;
    private Move selectedMove;
    private volatile boolean undoRequested = false;

    protected BoardPanel() {
    }

    public BoardPanel(Board displayBoard) {
        this.board = displayBoard;
        this.updateSize();
        this.addMouseListener(this);
    }

    private void updateSize() {
        this.setPreferredSize(new Dimension(75 * this.board.getWidth(), 75 * this.board.getHeight()));
        this.setMinimumSize(new Dimension(25 * this.board.getWidth(), 25 * this.board.getHeight()));
    }

    @Override
    public final Dimension getPreferredSize() {
        return new Dimension(75 * this.board.getWidth(), 75 * this.board.getHeight());
    }

    public final void setBoard(Board b) {
        this.board = b;
        this.updateSize();
        this.repaint();
    }

    public final Board getBoard() {
        return this.board;
    }

    public final AffineTransform getTransform() {
        AffineTransform at = new AffineTransform();
        at.scale((double)this.getWidth() / (200.0 * (double)this.board.getWidth()), (double)this.getHeight() / (200.0 * (double)this.board.getHeight()));
        return at;
    }

    @Override
    public final void paintComponent(Graphics graphics) {
        int x;
        Graphics2D g = (Graphics2D)graphics;
        int h = this.board.getHeight();
        int w = this.board.getWidth();
        g.transform(this.getTransform());
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        AffineTransform at = new AffineTransform();
        int y = 0;
        while (y < h) {
            x = 0;
            while (x < w) {
                if ((x + y) % 2 == 0) {
                    g.setColor(LIGHT);
                } else {
                    g.setColor(DARK);
                }
                at.setToTranslation((double)x * 200.0, (double)y * 200.0);
                g.fill(at.createTransformedShape(TILE));
                ++x;
            }
            ++y;
        }
        y = 0;
        while (y < h) {
            x = 0;
            while (x < w) {
                Piece p = this.board.getPiece(new Position(x, y));
                if (p != null) {
                    BufferedImage tile = p.getImage();
                    int yy = y;
                    if (this.flipped) {
                        yy = this.board.getHeight() - 1 - y;
                    }
                    at.setToTranslation((double)x * 200.0, (double)yy * 200.0);
                    g.drawImage(tile, at, null);
                }
                ++x;
            }
            ++y;
        }
        Move last = this.board.last();
        if (last != null) {
            g.setColor(LAST);
            this.highlight(g, last.getOrigin());
            this.highlight(g, last.getDest());
        }
        if (this.selected != null) {
            g.setColor(SELECTED);
            this.highlight(g, this.selected);
            if (this.moves != null) {
                g.setColor(MOVEMENT);
                for (Move move : this.moves) {
                    this.highlight(g, move.getDest());
                }
            }
        }
    }

    private void highlight(Graphics2D g, Position pos) {
        int x = pos.getX();
        int y = pos.getY();
        if (this.flipped) {
            y = this.board.getHeight() - 1 - y;
        }
        g.setStroke(HIGHLIGHT_STROKE);
        AffineTransform at = new AffineTransform();
        at.translate((double)x * 200.0, (double)y * 200.0);
        g.draw(at.createTransformedShape(HIGHLIGHT));
    }

    @Override
    public final void mouseReleased(MouseEvent e) {
        switch (e.getButton()) {
            case 1: {
                this.leftClick(e);
            }
        }
        this.repaint();
    }

    private void leftClick(MouseEvent e) {
        if (this.mode == Mode.WAIT) {
            return;
        }
        Position pos = this.getPixelPosition(e.getPoint());
        if (!this.board.inRange(pos).booleanValue()) {
            return;
        }
        if (pos != null) {
            if (pos.equals(this.selected)) {
                this.selected = null;
                this.moves = null;
            } else if (this.moves != null && this.moves.containsDest(pos)) {
                this.mode = Mode.WAIT;
                Move move = this.moves.getMoveByDest(pos);
                this.selected = null;
                this.moves = null;
                this.selectedMove = move;
                this.latch.countDown();
            } else {
                Piece p = this.board.getPiece(pos);
                if (p != null && p.getSide() == this.side) {
                    this.selected = pos;
                    this.moves = p.getMoves(true);
                }
            }
        }
    }

    private Position getPixelPosition(Point2D p) {
        Point2D pout = null;
        try {
            pout = this.getTransform().inverseTransform(p, null);
        }
        catch (NoninvertibleTransformException t) {
            return null;
        }
        int x = (int)(pout.getX() / 200.0);
        int y = (int)(pout.getY() / 200.0);
        if (this.flipped) {
            y = this.board.getHeight() - 1 - y;
        }
        return new Position(x, y);
    }

    @Override
    public final Move takeTurn(Board turnBoard, Piece.Side currentSide) {
        this.latch = new CountDownLatch(1);
        this.board = turnBoard;
        this.side = currentSide;
        this.undoRequested = false;
        this.repaint();
        this.mode = Mode.PLAYER;
        try {
            this.latch.await();
        }
        catch (InterruptedException e) {
            LOG.warning("BoardPanel interrupted during turn.");
        }
        if (this.undoRequested) {
            return null;
        }
        return this.selectedMove;
    }

    public final void requestUndo() {
        this.undoRequested = true;
        if (this.latch != null) {
            this.latch.countDown();
        }
    }

    @Override
    public final void gameEvent(GameEvent e) {
        this.board = e.getGame().getBoard();
        if (e.getType() != 1) {
            this.repaint();
        }
    }

    public final double getRatio() {
        return (double)this.board.getWidth() / (1.0 * (double)this.board.getHeight());
    }

    @Override
    public void mouseExited(MouseEvent e) {
    }

    @Override
    public void mouseEntered(MouseEvent e) {
    }

    @Override
    public void mouseClicked(MouseEvent e) {
    }

    @Override
    public void mousePressed(MouseEvent e) {
    }

    private static enum Mode {
        WAIT,
        PLAYER;

    }
}

