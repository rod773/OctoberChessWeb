/*
 * Decompiled with CFR 0.152.
 */
package com.nullprogram.chess.gui;

import java.awt.event.ActionEvent;
import java.awt.event.ActionListener;
import javax.swing.BorderFactory;
import javax.swing.BoxLayout;
import javax.swing.ButtonGroup;
import javax.swing.JLabel;
import javax.swing.JList;
import javax.swing.JPanel;
import javax.swing.JRadioButton;

public class PlayerSelector
extends JPanel {
    private static final long serialVersionUID = 1L;
    private static final String[] LABELS_AI = new String[]{"Fool (2 plies)", "Very Easy (3 plies)", "Easy (4 plies)", "Medium (5 plies)", "Hard (6 plies)", "Harder (7 plies)", "Challenging (8 plies)"};
    private static final String[] NAMES_AI = new String[]{"depth2", "depth3", "depth4", "depth5", "depth6", "depth7", "depth8"};
    private static final int DEFAULT_AI = 2;
    private JRadioButton human = new JRadioButton("Human");
    private JRadioButton minimax = new JRadioButton("Computer");
    private JList ai = new JList<String>(LABELS_AI);
    static final int V_PADDING = 15;
    static final int H_PADDING = 10;

    public PlayerSelector(String title, boolean humanSet) {
        this.setLayout(new BoxLayout(this, 1));
        JLabel label = new JLabel(title);
        this.add(label);
        ButtonGroup group = new ButtonGroup();
        group.add(this.human);
        group.add(this.minimax);
        this.human.setSelected(humanSet);
        this.minimax.setSelected(!humanSet);
        this.ai.setSelectionMode(0);
        this.ai.setSelectedIndex(2);
        this.ai.setEnabled(!humanSet);
        this.human.setAlignmentX(0.0f);
        this.minimax.setAlignmentX(0.0f);
        this.ai.setAlignmentX(0.0f);
        this.human.addActionListener(new ActionListener(){

            @Override
            public final void actionPerformed(ActionEvent e) {
                PlayerSelector.this.ai.setEnabled(!PlayerSelector.this.human.isSelected());
            }
        });
        this.minimax.addActionListener(new ActionListener(){

            @Override
            public final void actionPerformed(ActionEvent e) {
                PlayerSelector.this.ai.setEnabled(PlayerSelector.this.minimax.isSelected());
            }
        });
        this.add(this.human);
        this.add(this.minimax);
        this.add(this.ai);
        this.setBorder(BorderFactory.createEmptyBorder(10, 15, 10, 15));
    }

    public final String getPlayer() {
        if (this.human.isSelected()) {
            return "human";
        }
        int i = this.ai.getSelectedIndex();
        if (i < 0) {
            return "default";
        }
        return NAMES_AI[i];
    }
}

