/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.Game;
import com.nullprogram.chess.GameEvent;
import com.nullprogram.chess.GameListener;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.ai.Minimax;
import com.nullprogram.chess.boards.StandardBoard;
import com.nullprogram.chess.gui.BoardPanel;
import java.util.logging.Logger;
import javax.swing.JApplet;
import javax.swing.JOptionPane;
import javax.swing.UIManager;

public final class ChessApplet
extends JApplet
implements GameListener {
    private static final Logger LOG = Logger.getLogger("ChessApplet");
    private static final long serialVersionUID = 34863129470926196L;

    @Override
    public void init() {
        try {
            String lnf = UIManager.getSystemLookAndFeelClassName();
            UIManager.setLookAndFeel(lnf);
        }
        catch (Exception e) {
            LOG.warning("Failed to set 'Look and Feel'.");
        }
        StandardBoard board = new StandardBoard();
        BoardPanel panel = new BoardPanel(board);
        this.add(panel);
        Game game = new Game(board);
        game.seat(panel, new Minimax(game));
        game.addGameListener(this);
        game.addGameListener(panel);
        game.begin();
    }

    @Override
    public void gameEvent(GameEvent e) {
        if (e.getGame().isDone()) {
            Piece.Side winner = e.getGame().getWinner();
            String message = winner == Piece.Side.WHITE ? "White wins" : (winner == Piece.Side.BLACK ? "Black wins" : "Stalemate");
            JOptionPane.showMessageDialog(null, message);
        }
    }
}

