/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.ai;

import java.util.HashMap;
import java.util.Properties;

public class Config
extends HashMap<String, Double> {
    static final String[] PLIST = new String[]{"depth", "Pawn", "Knight", "Bishop", "Rook", "Queen", "King", "Chancellor", "Archbishop", "material", "safety", "mobility"};
    private static final long serialVersionUID = 1L;

    public Config() {
    }

    public Config(Properties props) {
        String[] stringArray = PLIST;
        int n = PLIST.length;
        int n2 = 0;
        while (n2 < n) {
            String prop = stringArray[n2];
            this.put(prop, Double.parseDouble(props.getProperty(prop)));
            ++n2;
        }
    }

    public final Properties getProperties() {
        Properties props = new Properties();
        String[] stringArray = PLIST;
        int n = PLIST.length;
        int n2 = 0;
        while (n2 < n) {
            String prop = stringArray[n2];
            props.setProperty(prop, "" + this.get(prop));
            ++n2;
        }
        return props;
    }

    @Override
    public final String toString() {
        String str = "";
        String[] stringArray = PLIST;
        int n = PLIST.length;
        int n2 = 0;
        while (n2 < n) {
            String prop = stringArray[n2];
            str = String.valueOf(str) + prop + "=" + this.get(prop) + ",";
            ++n2;
        }
        return str;
    }
}

