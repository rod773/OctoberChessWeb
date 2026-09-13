/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.gui;

import com.nullprogram.chess.Game;
import java.awt.Color;
import java.awt.Dimension;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.util.Timer;
import java.util.TimerTask;
import javax.swing.JComponent;

public class StatusBar
extends JComponent {
    private static final long serialVersionUID = 1L;
    private static final long REPAINT_DELAY = 1000L;
    private static final int MIN = 60;
    private Game game;
    static final Color BACKGROUND = new Color(170, 170, 170);
    static final Color BAR_COLOR = new Color(64, 0, 255);
    static final Color STATUS_COLOR = new Color(0, 0, 0);
    static final int BAR_HEIGHT = 3;
    static final int BAR_PADDING_Y = 3;
    static final int BAR_PADDING_X = 10;
    private final Timer timer = new Timer(true);

    public StatusBar(Game observed) {
        this.setBackground(BACKGROUND);
        this.setPreferredSize(null);
        this.setMinimumSize(null);
        this.setMaximumSize(null);
        this.game = observed;
        this.timer.schedule(new TimerTask(){

            @Override
            public void run() {
                StatusBar.this.repaint();
            }
        }, 0L, 1000L);
    }

    public final void setGame(Game observed) {
        this.game = observed;
    }

    @Override
    public final Dimension getPreferredSize() {
        Graphics g = this.getGraphics();
        if (g != null) {
            FontMetrics fm = g.getFontMetrics();
            int bar = 9;
            return new Dimension(0, fm.getAscent() + bar);
        }
        return null;
    }

    @Override
    public final Dimension getMinimumSize() {
        return this.getPreferredSize();
    }

    @Override
    public final Dimension getMaximumSize() {
        return new Dimension(Integer.MAX_VALUE, (int)this.getPreferredSize().getHeight());
    }

    @Override
    public final void paintComponent(Graphics g) {
        super.paintComponent(g);
        if (this.game == null) {
            return;
        }
        Graphics2D g2 = (Graphics2D)g;
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        FontMetrics fm = g.getFontMetrics();
        int fh = fm.getAscent();
        g.setColor(BAR_COLOR);
        int barWidth = this.getWidth() - 20;
        int progress = (int)(this.game.getProgress() * (float)barWidth);
        g.fillRect(10, fh + 3, progress, 3);
        double secs = this.game.getETA();
        String eta = " ";
        if (secs < Double.POSITIVE_INFINITY) {
            int min = (int)(secs / 60.0);
            int sec = (int)(secs - (double)(min * 60));
            eta = String.format(" (est %d:%02d)", min, sec);
        }
        String status = String.valueOf(this.game.getStatus()) + eta;
        g.setColor(STATUS_COLOR);
        int width = fm.stringWidth(status);
        int height = fm.getHeight();
        Font f = fm.getFont();
        g.setFont(f.deriveFont(1));
        g.drawString(status, this.getWidth() / 2 - width / 2, height);
    }
}

