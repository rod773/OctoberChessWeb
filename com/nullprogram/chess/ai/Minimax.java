/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.ai;

import com.nullprogram.chess.Board;
import com.nullprogram.chess.Game;
import com.nullprogram.chess.Move;
import com.nullprogram.chess.MoveList;
import com.nullprogram.chess.Piece;
import com.nullprogram.chess.Player;
import com.nullprogram.chess.Position;
import com.nullprogram.chess.pieces.Archbishop;
import com.nullprogram.chess.pieces.Bishop;
import com.nullprogram.chess.pieces.Chancellor;
import com.nullprogram.chess.pieces.King;
import com.nullprogram.chess.pieces.Knight;
import com.nullprogram.chess.pieces.Pawn;
import com.nullprogram.chess.pieces.Queen;
import com.nullprogram.chess.pieces.Rook;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.Callable;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.Executors;
import java.util.logging.Logger;

public class Minimax
implements Player {
    private static final Logger LOG = Logger.getLogger("ai.Minimax");
    private static final int NTHREADS = Runtime.getRuntime().availableProcessors();
    private final Game game;
    private Piece.Side side;
    private volatile Move bestMove;
    private long startTime;
    private final Executor executor = Executors.newFixedThreadPool(NTHREADS);
    private Map<Class, Double> values;
    static final double MILLI = 1000.0;
    private Properties config;
    private int maxDepth;
    private double wMaterial;
    private double wSafety;
    private double wMobility;

    public Minimax(Game active) {
        this(active, "default");
    }

    public Minimax(Game active, String name) {
        this(active, Minimax.getConfig(name));
    }

    public Minimax(Game active, Properties props) {
        this.game = active;
        this.values = new HashMap<Class, Double>();
        this.config = props;
        this.values.put(new Pawn(this.side).getClass(), Double.parseDouble(this.config.getProperty("Pawn")));
        this.values.put(new Knight(this.side).getClass(), Double.parseDouble(this.config.getProperty("Knight")));
        this.values.put(new Bishop(this.side).getClass(), Double.parseDouble(this.config.getProperty("Bishop")));
        this.values.put(new Rook(this.side).getClass(), Double.parseDouble(this.config.getProperty("Rook")));
        this.values.put(new Queen(this.side).getClass(), Double.parseDouble(this.config.getProperty("Queen")));
        this.values.put(new King(this.side).getClass(), Double.parseDouble(this.config.getProperty("King")));
        this.values.put(new Chancellor(this.side).getClass(), Double.parseDouble(this.config.getProperty("Chancellor")));
        this.values.put(new Archbishop(this.side).getClass(), Double.parseDouble(this.config.getProperty("Archbishop")));
        this.maxDepth = (int)Double.parseDouble(this.config.getProperty("depth"));
        this.wMaterial = Double.parseDouble(this.config.getProperty("material"));
        this.wSafety = Double.parseDouble(this.config.getProperty("safety"));
        this.wMobility = Double.parseDouble(this.config.getProperty("mobility"));
    }

    public static Properties getConfig(String name) {
        Properties props = "default".equals(name) ? new Properties() : new Properties(Minimax.getConfig("default"));
        String filename = String.valueOf(name) + ".properties";
        try {
            props.load(Minimax.class.getResourceAsStream(filename));
        }
        catch (IOException e) {
            LOG.warning("Failed to load AI config: " + name + ": " + e);
        }
        return props;
    }

    @Override
    public final Move takeTurn(Board board, Piece.Side currentSide) {
        this.side = currentSide;
        MoveList moves = board.allMoves(this.side, true);
        Collections.shuffle(moves);
        if (this.game != null) {
            this.game.setProgress(0.0f);
            this.game.setStatus("Thinking ...");
        }
        this.startTime = System.currentTimeMillis();
        ExecutorCompletionService service = new ExecutorCompletionService(this.executor);
        int submitted = 0;
        this.bestMove = null;
        for (final Move move : moves) {
            final Board callboard = board.copy();
            service.submit(new Callable(){

                public Move call() {
                    callboard.move(move);
                    double beta = Double.POSITIVE_INFINITY;
                    if (Minimax.this.bestMove != null) {
                        beta = -Minimax.this.bestMove.getScore();
                    }
                    double v = Minimax.this.search(callboard, Minimax.this.maxDepth - 1, Piece.opposite(Minimax.this.side), Double.NEGATIVE_INFINITY, beta);
                    move.setScore(-v);
                    return move;
                }
            });
            ++submitted;
        }
        int i = 0;
        while (i < submitted) {
            try {
                Move m = (Move)service.take().get();
                if (this.bestMove == null || m.getScore() > this.bestMove.getScore()) {
                    this.bestMove = m;
                }
            }
            catch (Exception e) {
                LOG.warning("move went unevaluated");
            }
            if (this.game != null) {
                this.game.setProgress((float)i / (1.0f * (float)(submitted - 1)));
            }
            ++i;
        }
        long time = System.currentTimeMillis() - this.startTime;
        LOG.info("AI took " + (double)time / 1000.0 + " seconds (" + NTHREADS + " threads, " + this.maxDepth + " plies)");
        return this.bestMove;
    }

    private double search(Board b, int depth, Piece.Side s, double alpha, double beta) {
        if (depth == 0) {
            double v = this.valuate(b);
            return s != this.side ? -v : v;
        }
        Piece.Side opps = Piece.opposite(s);
        double best = alpha;
        MoveList list = b.allMoves(s, true);
        for (Move move : list) {
            b.move(move);
            best = Math.max(best, -this.search(b, depth - 1, opps, -beta, -best));
            b.undo();
            if (!(beta <= best)) continue;
            return best;
        }
        return best;
    }

    private double valuate(Board b) {
        double material = this.materialValue(b);
        double kingSafety = this.kingInsafetyValue(b);
        double mobility = this.mobilityValue(b);
        return material * this.wMaterial + kingSafety * this.wSafety + mobility * this.wMobility;
    }

    private double materialValue(Board b) {
        double value = 0.0;
        int y = 0;
        while (y < b.getHeight()) {
            int x = 0;
            while (x < b.getWidth()) {
                Position pos = new Position(x, y);
                Piece p = b.getPiece(pos);
                if (p != null) {
                    value += this.values.get(p.getClass()) * (double)p.getSide().value();
                }
                ++x;
            }
            ++y;
        }
        return value * (double)this.side.value();
    }

    private double kingInsafetyValue(Board b) {
        return this.kingInsafetyValue(b, Piece.opposite(this.side)) - this.kingInsafetyValue(b, this.side);
    }

    private double kingInsafetyValue(Board b, Piece.Side s) {
        Position king = b.findKing(s);
        if (king == null) {
            return Double.POSITIVE_INFINITY;
        }
        MoveList list = new MoveList(b, false);
        Rook.getMoves(b.getPiece(king), list);
        Bishop.getMoves(b.getPiece(king), list);
        return list.size();
    }

    private double mobilityValue(Board b) {
        return b.allMoves(this.side, false).size() - b.allMoves(Piece.opposite(this.side), false).size();
    }
}

