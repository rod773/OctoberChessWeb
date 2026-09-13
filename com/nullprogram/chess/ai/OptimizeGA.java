/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.ai;

import com.nullprogram.chess.Game;
import com.nullprogram.chess.GameEvent;
import com.nullprogram.chess.GameListener;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.ai.Config;
import com.nullprogram.chess.ai.Minimax;
import com.nullprogram.chess.boards.StandardBoard;
import java.util.Arrays;
import java.util.Collections;
import java.util.Random;

public class OptimizeGA
implements GameListener {
    private static Random rng;
    static final double PIECE_RANGE = 10.0;
    static final int DEPTH = 4;
    static final int MAX_MOVES = 75;
    static final double MUTATION_RATE = 0.02;
    static final double MUTATION_VAR = 2.0;
    static final int POOL_SIZE = 20;
    private Config[] genes;
    private int[] geneScores;
    private int gene;

    protected OptimizeGA() {
        this.newPool();
        this.launch(this.genes[0], this.genes[1]);
    }

    public static void main(String[] args) {
        rng = new Random();
        new OptimizeGA();
    }

    private void newPool() {
        this.genes = new Config[20];
        this.geneScores = new int[20];
        this.gene = 0;
        this.genes[0] = new Config(Minimax.getConfig("default"));
        int i = 1;
        while (i < 20) {
            this.genes[i] = OptimizeGA.create();
            ++i;
        }
    }

    private void launchNext() {
        ++this.gene;
        if (this.gene >= 20) {
            this.nextPool();
            this.launch(this.genes[0], this.genes[1]);
        } else if (this.gene == 19) {
            this.launch(this.genes[this.gene], this.genes[0]);
        } else {
            this.launch(this.genes[this.gene], this.genes[this.gene + 1]);
        }
    }

    private void nextPool() {
        Config[] pool = new Config[20];
        int poolSize = 0;
        int i = 0;
        while (i < 20) {
            if (this.geneScores[i] > 0) {
                pool[poolSize] = this.genes[i];
                ++poolSize;
            }
            ++i;
        }
        if (poolSize == 0) {
            this.newPool();
        } else {
            i = poolSize;
            while (i < 20) {
                int a = rng.nextInt(poolSize);
                int b = rng.nextInt(poolSize);
                this.genes[i] = OptimizeGA.breed(this.genes[a], this.genes[b]);
                ++i;
            }
            Collections.shuffle(Arrays.asList(pool));
        }
        this.geneScores = new int[20];
        this.gene = 0;
        this.genes = pool;
    }

    private void launch(Config whiteConf, Config blackConf) {
        System.out.println(whiteConf);
        System.out.println(blackConf);
        StandardBoard board = new StandardBoard();
        Game game = new Game(board);
        Minimax white = new Minimax(game, whiteConf.getProperties());
        Minimax black = new Minimax(game, blackConf.getProperties());
        game.seat(white, black);
        game.addGameListener(this);
        game.begin();
    }

    @Override
    public final void gameEvent(GameEvent e) {
        boolean doScore = false;
        int adir = 0;
        int bdir = 0;
        Game game = e.getGame();
        if (game.isDone()) {
            System.out.println("Game complete: ");
            if (game.getWinner() == Piece.Side.WHITE) {
                System.out.println("White wins.");
                adir = 1;
                bdir = -1;
            } else if (game.getWinner() == Piece.Side.BLACK) {
                System.out.println("Black wins.");
                adir = -1;
                bdir = 1;
            } else {
                System.out.println("Stalemate.");
                adir = 0;
                bdir = 0;
            }
            doScore = true;
        } else if (game.getBoard().moveCount() > 75) {
            System.out.println("Game timeout!");
            game.end();
            doScore = true;
            adir = -1;
            bdir = -1;
        }
        if (doScore) {
            int a = this.gene;
            int b = this.gene + 1;
            if (b == 20) {
                b = 0;
            }
            int n = a;
            this.geneScores[n] = this.geneScores[n] + adir;
            int n2 = b;
            this.geneScores[n2] = this.geneScores[n2] + bdir;
            this.launchNext();
        }
    }

    private static Config create() {
        String[] pieces;
        Config conf = new Config();
        conf.put("depth", 4.0);
        String[] stringArray = pieces = new String[]{"Pawn", "Knight", "Bishop", "Rook", "Queen", "King", "Chancellor", "Archbishop"};
        int n = pieces.length;
        int n2 = 0;
        while (n2 < n) {
            String piece = stringArray[n2];
            Double v = rng.nextDouble() * 10.0;
            if ("King".equals(piece)) {
                v = v * 100.0;
            }
            conf.put(piece, v);
            ++n2;
        }
        conf.put("material", rng.nextDouble());
        conf.put("safety", rng.nextDouble());
        conf.put("mobility", rng.nextDouble());
        return conf;
    }

    private static Config breed(Config a, Config b) {
        Config child = new Config();
        String[] stringArray = Config.PLIST;
        int n = Config.PLIST.length;
        int n2 = 0;
        while (n2 < n) {
            String prop = stringArray[n2];
            double ave = ((Double)a.get(prop) + (Double)b.get(prop)) / 2.0;
            if ("depth".equals(prop)) {
                ave = 4.0;
            } else if (rng.nextDouble() < 0.02) {
                ave += rng.nextDouble() * 1.0 / 2.0 * 2.0;
                double max = 10.0;
                if ("King".equals(prop)) {
                    max = 1000.0;
                }
                if (ave > max) {
                    ave = max;
                } else if (ave < -max) {
                    ave = -max;
                }
            }
            child.put(prop, ave);
            ++n2;
        }
        return child;
    }
}

