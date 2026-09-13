/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.pieces;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.logging.Logger;
import javax.imageio.ImageIO;

public class ImageServer {
    private static final Logger LOG = Logger.getLogger("pieces.ImageServer");
    private static Map<String, BufferedImage> cache = new HashMap<String, BufferedImage>();

    public static BufferedImage getTile(String name) {
        BufferedImage cached = cache.get(name);
        if (cached != null) {
            return cached;
        }
        String file = String.valueOf(name) + ".png";
        try {
            BufferedImage i = ImageIO.read(ImageServer.class.getResource(file));
            cache.put(name, i);
            return i;
        }
        catch (IOException e) {
            String message = "Failed to read image: " + file + ": " + e;
            LOG.severe(message);
            System.exit(1);
        }
        catch (IllegalArgumentException e) {
            String message = "Failed to find image: " + file + ": " + e;
            LOG.severe(message);
            System.exit(1);
        }
        return null;
    }
}

