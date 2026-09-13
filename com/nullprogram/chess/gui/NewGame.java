/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.gui;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Game;
import com.nullprogram.chess.Player;
import com.nullprogram.chess.ai.Minimax;
import com.nullprogram.chess.boards.Gothic;
import com.nullprogram.chess.boards.StandardBoard;
import com.nullprogram.chess.gui.BoardSelector;
import com.nullprogram.chess.gui.ChessFrame;
import com.nullprogram.chess.gui.PlayerSelector;
import java.awt.BorderLayout;
import java.awt.Component;
import java.awt.event.ActionEvent;
import java.awt.event.ActionListener;
import javax.swing.BorderFactory;
import javax.swing.Box;
import javax.swing.BoxLayout;
import javax.swing.JButton;
import javax.swing.JDialog;
import javax.swing.JPanel;

public class NewGame
extends JDialog
implements ActionListener {
    private static final long serialVersionUID = 1L;
    private ChessFrame parent;
    private PlayerSelector whitePanel;
    private PlayerSelector blackPanel;
    private BoardSelector boardPanel;
    static final int V_PADDING = 15;
    static final int H_PADDING = 10;
    private boolean cancelled = true;

    public NewGame(ChessFrame owner) {
        super(owner, "New game", true);
        this.parent = owner;
        this.setLayout(new BorderLayout());
        this.setLocationRelativeTo(owner);
        this.setDefaultCloseOperation(2);
        this.whitePanel = new PlayerSelector("White:", true);
        this.blackPanel = new PlayerSelector("Black:", false);
        this.add((Component)this.whitePanel, "Before");
        this.add((Component)this.blackPanel, "Center");
        this.boardPanel = new BoardSelector();
        this.add((Component)this.boardPanel, "After");
        JButton ok = new JButton("OK");
        JButton cancel = new JButton("Cancel");
        ok.addActionListener(this);
        cancel.addActionListener(this);
        this.getRootPane().setDefaultButton(ok);
        JPanel buttonRow = new JPanel();
        buttonRow.setLayout(new BoxLayout(buttonRow, 0));
        buttonRow.setBorder(BorderFactory.createEmptyBorder(10, 15, 10, 15));
        buttonRow.add(Box.createHorizontalGlue());
        buttonRow.add(ok);
        buttonRow.add(cancel);
        this.add((Component)buttonRow, "Last");
        this.pack();
    }

    @Override
    public final void actionPerformed(ActionEvent e) {
        if ("OK".equals(e.getActionCommand())) {
            this.cancelled = false;
        }
        this.setVisible(false);
        this.dispose();
    }

    private Player createPlayer(Game game, String name) {
        if ("human".equals(name)) {
            return this.parent.getPlayer();
        }
        return new Minimax(game, name);
    }

    private Board createBoard(String name) {
        if ("chess".equals(name)) {
            return new StandardBoard();
        }
        if ("gothic".equals(name)) {
            return new Gothic();
        }
        return null;
    }

    public final Game getGame() {
        if (this.cancelled) {
            return null;
        }
        Game game = new Game(this.createBoard(this.boardPanel.getBoard()));
        Player white = this.createPlayer(game, this.whitePanel.getPlayer());
        Player black = this.createPlayer(game, this.blackPanel.getPlayer());
        game.seat(white, black);
        return game;
    }
}

