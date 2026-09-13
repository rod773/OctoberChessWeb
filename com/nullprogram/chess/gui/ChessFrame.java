/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.gui;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Chess;
import com.nullprogram.chess.Game;
import com.nullprogram.chess.GameEvent;
import com.nullprogram.chess.GameListener;
import com.nullprogram.chess.Player;
import com.nullprogram.chess.boards.EmptyBoard;
import com.nullprogram.chess.gui.BoardPanel;
import com.nullprogram.chess.gui.NewGame;
import com.nullprogram.chess.gui.StatusBar;
import com.nullprogram.chess.pieces.ImageServer;
import java.awt.Container;
import java.awt.Dimension;
import java.awt.event.ActionEvent;
import java.awt.event.ActionListener;
import java.awt.event.ComponentEvent;
import java.awt.event.ComponentListener;
import javax.swing.BoxLayout;
import javax.swing.JButton;
import javax.swing.JFrame;
import javax.swing.JMenu;
import javax.swing.JMenuBar;
import javax.swing.JMenuItem;
import javax.swing.JPanel;
import javax.swing.JSeparator;

public class ChessFrame
extends JFrame
implements ComponentListener,
GameListener {
    private static final long serialVersionUID = 1L;
    private BoardPanel display;
    private StatusBar progress;
    private MenuHandler handler;
    private Game game;
    private JButton undoButton;

    public ChessFrame() {
        super(Chess.getTitle());
        this.setResizable(true);
        this.setLocationRelativeTo(null);
        this.setDefaultCloseOperation(3);
        this.setIconImage(ImageServer.getTile("King-WHITE"));
        this.setLayout(new BoxLayout(this.getContentPane(), 1));
        this.handler = new MenuHandler(this);
        this.handler.setUpMenu();
        this.display = new BoardPanel(new EmptyBoard());
        this.progress = new StatusBar(null);
        this.undoButton = new JButton("Undo Move");
        this.undoButton.setEnabled(false);
        this.undoButton.addActionListener(new ActionListener() {
            @Override
            public void actionPerformed(ActionEvent e) {
                ChessFrame.this.undoMove();
            }
        });
        JPanel buttonPanel = new JPanel();
        buttonPanel.setLayout(new BoxLayout(buttonPanel, 0));
        buttonPanel.add(this.undoButton);
        this.add(this.display);
        this.add(buttonPanel);
        this.add(this.progress);
        this.pack();
        this.addComponentListener(this);
        this.setLocationRelativeTo(null);
        this.setVisible(true);
    }

    public final void newGame() {
        NewGame ngFrame = new NewGame(this);
        ngFrame.setVisible(true);
        Game newGame = ngFrame.getGame();
        if (newGame == null) {
            return;
        }
        if (this.game != null) {
            this.game.end();
        }
        this.game = newGame;
        Board board = this.game.getBoard();
        this.display.setBoard(board);
        this.display.invalidate();
        this.setSize(this.getPreferredSize());
        this.handler.gameMode(true);
        this.progress.setGame(this.game);
        this.game.addGameListener(this);
        this.game.addGameListener(this.display);
        this.undoButton.setEnabled(true);
        this.game.begin();
    }

    private void undoMove() {
        if (this.game != null && this.game.canUndo()) {
            this.display.requestUndo();
            this.game.requestUndo(2);
        }
    }

    public final Player getPlayer() {
        return this.display;
    }

    @Override
    public final void componentResized(ComponentEvent e) {
        if ((this.getExtendedState() & 6) != 0) {
            return;
        }
        double ratio = this.display.getRatio();
        double barh = this.progress.getPreferredSize().getHeight();
        Container p = this.getContentPane();
        Dimension d = null;
        if ((double)p.getWidth() * ratio < (double)p.getHeight() - barh) {
            d = new Dimension((int)(((double)p.getHeight() - barh) * ratio), p.getHeight());
        } else if ((double)p.getWidth() * ratio > (double)p.getHeight() - barh) {
            d = new Dimension(p.getWidth(), (int)((double)p.getWidth() / ratio + barh));
        }
        if (d != null) {
            p.setPreferredSize(d);
            this.pack();
        }
    }

    @Override
    public final void gameEvent(GameEvent e) {
        this.progress.repaint();
    }

    @Override
    public void componentHidden(ComponentEvent e) {
    }

    @Override
    public void componentMoved(ComponentEvent e) {
    }

    @Override
    public void componentShown(ComponentEvent e) {
    }

    private class MenuHandler
    implements ActionListener {
        private JMenu game;
        private ChessFrame frame;
        private boolean gameMode;

        public MenuHandler(ChessFrame parent) {
            this.frame = parent;
        }

        @Override
        public final void actionPerformed(ActionEvent e) {
            if ("New Game".equals(e.getActionCommand())) {
                this.frame.newGame();
            } else if ("Undo Move".equals(e.getActionCommand())) {
                this.frame.undoMove();
            } else if ("Exit".equals(e.getActionCommand())) {
                System.exit(0);
            }
        }

        public final void setUpMenu() {
            JMenuBar menuBar = new JMenuBar();
            this.game = new JMenu("Game");
            this.game.setMnemonic('G');
            JMenuItem newGame = new JMenuItem("New Game");
            newGame.addActionListener(this);
            newGame.setMnemonic('N');
            this.game.add(newGame);
            JMenuItem undoMove = new JMenuItem("Undo Move");
            undoMove.addActionListener(this);
            undoMove.setMnemonic('U');
            this.game.add(undoMove);
            this.game.add(new JSeparator());
            JMenuItem exitGame = new JMenuItem("Exit");
            exitGame.addActionListener(this);
            exitGame.setMnemonic('x');
            this.game.add(exitGame);
            menuBar.add(this.game);
            ChessFrame.this.setJMenuBar(menuBar);
        }

        public void gameMode(boolean mode) {
            this.gameMode = mode;
        }
    }
}

