import SwiftUI

struct ContentView: View {
    @StateObject private var gameManager = GameManager()
    
    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                // Timer display
                if !gameManager.isNoClock {
                    TimerDisplayView(
                        whiteTime: gameManager.timer.whiteTime,
                        blackTime: gameManager.timer.blackTime,
                        isTimerRunning: gameManager.timer.isTimerRunning,
                        timerExpiredSide: gameManager.timer.timerExpiredSide,
                        activeSide: gameManager.activeSide,
                        formatTime: gameManager.timer.formatTime,
                        isWarning: gameManager.timer.isWarning,
                        isCritical: gameManager.timer.isCritical
                    )
                }
                
                // 3D Board
                ChessBoard3D(
                    gameState: $gameManager.gameState,
                    selectedPosition: $gameManager.selectedPosition,
                    validMoves: $gameManager.validMoves,
                    onSquareTapped: { pos in
                        gameManager.handleSquareTap(pos)
                    }
                )
                .frame(height: 400)
                .cornerRadius(12)
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(Color(red: 0.165, green: 0.133, blue: 0.082), lineWidth: 1)
                )
                
                // Status text
                Text(gameManager.statusText)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(statusColor)
                    .animation(.easeInOut, value: gameManager.statusText)
                
                // Controls
                HStack(spacing: 12) {
                    Button(action: { gameManager.newGame() }) {
                        HStack {
                            Image(systemName: "plus")
                            Text("New Game")
                        }
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(Color(red: 0.04, green: 0.04, blue: 0.04))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color(red: 0.788, green: 0.659, blue: 0.298))
                        .cornerRadius(10)
                    }
                    
                    Button(action: { gameManager.undo() }) {
                        HStack {
                            Image(systemName: "arrow.uturn.backward")
                            Text("Undo")
                        }
                        .font(.system(size: 14, weight: .medium))
                        .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color(red: 0.1, green: 0.09, blue: 0.07))
                        .overlay(
                            RoundedRectangle(cornerRadius: 10)
                                .stroke(Color(red: 0.165, green: 0.133, blue: 0.082), lineWidth: 1)
                        )
                    }
                    .disabled(gameManager.gameState.moveHistory.count < 2 || gameManager.isThinking)
                }
                
                // Difficulty
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Image(systemName: "gearshape.fill")
                            .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                        Text("Difficulty")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                            .textCase(.uppercase)
                            .tracking(1)
                    }
                    
                    Picker("Difficulty", selection: $gameManager.difficultyIndex) {
                        ForEach(0..<Difficulty.levels.count, id: \.self) { i in
                            Text(Difficulty.levels[i].label).tag(i)
                        }
                    }
                    .pickerStyle(.menu)
                    .tint(Color(red: 0.788, green: 0.659, blue: 0.298))
                }
                .padding(16)
                .background(
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color(red: 0.067, green: 0.067, blue: 0.063))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12)
                                .stroke(Color(red: 0.122, green: 0.11, blue: 0.082), lineWidth: 1)
                        )
                )
                
                // Time Control
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Image(systemName: "timer")
                            .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                        Text("Time Control")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                            .textCase(.uppercase)
                            .tracking(1)
                    }
                    
                    Picker("Time Control", selection: $gameManager.timeControlIndex) {
                        ForEach(0..<TimeControls.all.count, id: \.self) { i in
                            Text(TimeControls.all[i].label).tag(i)
                        }
                    }
                    .pickerStyle(.menu)
                    .tint(Color(red: 0.788, green: 0.659, blue: 0.298))
                }
                .padding(16)
                .background(
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color(red: 0.067, green: 0.067, blue: 0.063))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12)
                                .stroke(Color(red: 0.122, green: 0.11, blue: 0.082), lineWidth: 1)
                        )
                )
                
                // Moves
                MoveListView(moves: gameManager.moveHistoryStrings)
                
                // Tips
                VStack(alignment: .leading, spacing: 10) {
                    TipRow(icon: "cursorarrow.click.2", text: "Tap a gold piece to select")
                    TipRow(icon: "circle.fill", text: "Green markers = valid moves", iconColor: .green)
                    TipRow(icon: "trophy.fill", text: "Win games to unlock rewards!")
                    TipRow(icon: "timer", text: "Time controls add pressure")
                }
                .padding(16)
                .background(
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color(red: 0.055, green: 0.051, blue: 0.039))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12)
                                .stroke(Color(red: 0.1, green: 0.09, blue: 0.07), lineWidth: 1)
                        )
                )
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 16)
        }
        .background(Color(red: 0.04, green: 0.035, blue: 0.027).ignoresSafeArea())
        .overlay(
            Group {
                if gameManager.showWinOverlay {
                    WinMessageView(
                        isTimeout: gameManager.isTimeoutLoss,
                        isDraw: gameManager.isDraw,
                        loser: gameManager.timer.timerExpiredSide,
                        newlyUnlocked: gameManager.newlyUnlocked,
                        onDismiss: { gameManager.dismissOverlay() }
                    )
                }
            }
        )
    }
    
    private var statusColor: Color {
        if gameManager.statusText.contains("Congratulations") { return .green }
        if gameManager.statusText.contains("mate") { return .red }
        if gameManager.statusText.contains("Draw") { return .gray }
        if gameManager.statusText.contains("Check") { return Color(red: 0.831, green: 0.659, blue: 0.298) }
        return Color(red: 0.788, green: 0.659, blue: 0.298)
    }
}

struct TipRow: View {
    let icon: String
    let text: String
    var iconColor: Color = Color(red: 0.788, green: 0.659, blue: 0.298)
    
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: icon)
                .font(.system(size: 12))
                .foregroundColor(iconColor)
            Text(text)
                .font(.system(size: 12))
                .foregroundColor(Color(red: 0.416, green: 0.353, blue: 0.208))
        }
    }
}
