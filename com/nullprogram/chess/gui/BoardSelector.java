/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.gui;

import javax.swing.BorderFactory;
import javax.swing.BoxLayout;
import javax.swing.ButtonGroup;
import javax.swing.JLabel;
import javax.swing.JPanel;
import javax.swing.JRadioButton;

public class BoardSelector
extends JPanel {
    private static final long serialVersionUID = 1L;
    private JRadioButton standard;
    private JRadioButton gothic;
    static final int V_PADDING = 15;
    static final int H_PADDING = 10;

    public BoardSelector() {
        this.setLayout(new BoxLayout(this, 1));
        JLabel label = new JLabel("Game type:");
        this.add(label);
        this.standard = new JRadioButton("Standard");
        this.gothic = new JRadioButton("Gothic");
        ButtonGroup group = new ButtonGroup();
        group.add(this.standard);
        group.add(this.gothic);
        this.standard.setSelected(true);
        this.add(this.standard);
        this.add(this.gothic);
        this.setBorder(BorderFactory.createEmptyBorder(10, 15, 10, 15));
    }

    public final String getBoard() {
        if (this.standard.isSelected()) {
            return "chess";
        }
        return "gothic";
    }
}

