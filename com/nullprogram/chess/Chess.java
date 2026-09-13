/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess;

import com.nullprogram.chess.gui.ChessFrame;
import java.util.logging.Handler;
import java.util.logging.Level;
import java.util.logging.LogRecord;
import java.util.logging.Logger;
import java.util.logging.SimpleFormatter;
import javax.swing.UIManager;

public final class Chess {
    private static final Logger LOG = Logger.getLogger("Chess");

    public static void main(String[] args) {
        Logger root = Logger.getLogger("");
        Level level = Level.WARNING;
        String plevel = System.getProperty(".level");
        if (plevel != null) {
            level = Level.parse(plevel);
        }
        root.setLevel(level);
        Handler[] handlerArray = root.getHandlers();
        int n = handlerArray.length;
        int n2 = 0;
        while (n2 < n) {
            Handler h = handlerArray[n2];
            h.setFormatter(new SimpleFormatter(){

                @Override
                public String format(LogRecord r) {
                    return r.getLevel() + ": " + r.getMessage() + "\n";
                }
            });
            h.setLevel(level);
            ++n2;
        }
        try {
            String lnf = UIManager.getSystemLookAndFeelClassName();
            UIManager.setLookAndFeel(lnf);
        }
        catch (Exception e) {
            LOG.warning("Failed to set 'Look and Feel'");
        }
        ChessFrame frame = new ChessFrame();
    }

    public static String getTitle() {
        String version = "";
        return "October Chess " + version;
    }
}

