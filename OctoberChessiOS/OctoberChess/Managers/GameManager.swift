import SwiftUI
import Combine

class GameManager: ObservableObject {
    @Published var gameState = GameState.create()
    @Published var selectedPosition: Position? = nil
    @Published var validMoves: [Move] = []
    @Published var isThinking = false
    @Published var statusText = "Your turn"
    @Published var moveHistoryStrings: [String] = []
    @Published var difficultyIndex: Int = UserDefaults.standard.integer(forKey: "chess-difficulty") {
        didSet {
            UserDefaults.standard.set(difficultyIndex, forKey: "chess-difficulty")
        }
    }
    @Published var timeControlIndex: Int = UserDefaults.standard.integer(forKey: "chess-time-control") {
        didSet {
            UserDefaults.standard.set(timeControlIndex, forKey: "chess-time-control")
        }
    }
    @Published var showWinOverlay = false
    @Published var isTimeoutLoss = false
    @Published var isDraw = false
    @Published var newlyUnlocked: [String] = []
    
    let engine = ChessEngine()
    let timer = GameTimer()
    private var stockfish: StockfishEngine?
    private var cancellables = Set<AnyCancellable>()
    
    var activeSide: String? {
        if isThinking { return "black" }
        if statusText == "Your turn" { return "white" }
        return nil
    }
    
    var isNoClock: Bool { timer.isNoClock }
    
    init() {
        // Load saved settings
        let savedDiff = UserDefaults.standard.integer(forKey: "chess-difficulty")
        if savedDiff >= 0 && savedDiff < Difficulty.levels.count {
            difficultyIndex = savedDiff
        } else {
            difficultyIndex = Difficulty.defaultIndex
        }
        
        let savedTC = UserDefaults.standard.integer(forKey: "chess-time-control")
        if savedTC >= 0 && savedTC < TimeControls.all.count {
            timeControlIndex = savedTC
        } else {
            timeControlIndex = TimeControls.defaultIndex
        }
        
        timer.setTimeControl(timeControlIndex)
        stockfish = StockfishEngine()
        
        // Timer tick
        Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            guard let self = self else { return }
            DispatchQueue.main.async {
                if self.timer.isTimerRunning && !self.isThinking {
                    let active = self.activeSide ?? "white"
                    self.timer.tickForSide(active)
                    if self.timer.timerExpiredSide != nil {
                        self.handleTimeout()
                    }
                }
            }
        }
    }
    
    func handleSquareTap(_ pos: Position) {
        guard !isThinking else { return }
        guard gameState.turn == .white else { return }
        guard timer.timerExpiredSide == nil else { return }
        guard !statusText.contains("mate") && !statusText.contains("Draw") else { return }
        
        if let selected = selectedPosition {
            // Try to make a move
            if validMoves.contains(where: { $0.to == pos }) {
                if let move = validMoves.first(where: { $0.to == pos }) {
                    executePlayerMove(move)
                    return
                }
            }
        }
        
        // Select a piece
        if let piece = gameState.piece(at: pos), piece.side == .white {
            let moves = engine.getValidMoves(at: pos)
            selectedPosition = pos
            validMoves = moves
        } else {
            selectedPosition = nil
            validMoves = []
        }
    }
    
    private func executePlayerMove(_ move: Move) {
        let applied = engine.applyMove(move)
        guard applied else { return }
        
        // Record move string
        let str = "\(move.from.algebraic)\(move.to.algebraic)"
        moveHistoryStrings.append(str)
        
        // Clear selection
        selectedPosition = nil
        validMoves = []
        
        // Play sound
        SoundManager.shared.playMoveSound()
        
        // Check game state
        switch engine.state.status {
        case .checkmate(let winner) where winner == .black:
            statusText = "Congratulations! You win by checkmate!"
            let unlocked = RewardManager.shared.recordWin(difficulty: difficultyIndex)
            newlyUnlocked = unlocked
            LearningManager.shared.recordGameResult("win", difficulty: difficultyIndex)
            timer.stopTimer()
            showWinOverlay = true
            return
            
        case .stalemate:
            statusText = "Draw by stalemate"
            LearningManager.shared.recordGameResult("draw", difficulty: difficultyIndex)
            timer.stopTimer()
            isDraw = true
            showWinOverlay = true
            return
            
        case .draw(let reason):
            statusText = "Draw — \(reason.rawValue)"
            LearningManager.shared.recordGameResult("draw", difficulty: difficultyIndex)
            timer.stopTimer()
            isDraw = true
            showWinOverlay = true
            return
            
        case .check:
            statusText = "Check! AI thinking..."
            
        default:
            statusText = "AI thinking..."
        }
        
        // Switch timer
        timer.switchTurn(to: "black")
        
        // AI move
        isThinking = true
        let currentDifficulty = Difficulty.levels[difficultyIndex]
        
        stockfish?.getBestMove(
            state: engine.state,
            depth: currentDifficulty.depth,
            timeLimit: currentDifficulty.timeLimit
        ) { [weak self] aiMove in
            DispatchQueue.main.async {
                self?.handleAIMove(aiMove)
            }
        }
    }
    
    private func handleAIMove(_ aiMove: Move?) {
        guard let aiMove = aiMove else {
            statusText = "Draw by stalemate"
            LearningManager.shared.recordGameResult("draw", difficulty: difficultyIndex)
            timer.stopTimer()
            isDraw = true
            showWinOverlay = true
            isThinking = false
            return
        }
        
        let applied = engine.applyMove(aiMove)
        guard applied else {
            isThinking = false
            statusText = "Error — AI move failed"
            return
        }
        
        let str = "\(aiMove.from.algebraic)\(aiMove.to.algebraic)"
        moveHistoryStrings.append(str)
        
        SoundManager.shared.playMoveSound()
        
        switch engine.state.status {
        case .checkmate(let winner) where winner == .white:
            statusText = "Checkmate — AI wins!"
            LearningManager.shared.recordGameResult("loss", difficulty: difficultyIndex)
            timer.stopTimer()
            
        case .stalemate:
            statusText = "Draw by stalemate"
            LearningManager.shared.recordGameResult("draw", difficulty: difficultyIndex)
            timer.stopTimer()
            isDraw = true
            showWinOverlay = true
            
        case .draw(let reason):
            statusText = "Draw — \(reason.rawValue)"
            LearningManager.shared.recordGameResult("draw", difficulty: difficultyIndex)
            timer.stopTimer()
            isDraw = true
            showWinOverlay = true
            
        case .check:
            statusText = "Check! Your turn"
            
        default:
            statusText = "Your turn"
        }
        
        // Switch timer to white
        timer.switchTurn(to: "white")
        isThinking = false
    }
    
    func handleTimeout() {
        guard let loser = timer.timerExpiredSide else { return }
        if loser == "white" {
            statusText = "Time's up! White loses!"
        } else {
            statusText = "Time's up! Black loses!"
        }
        isTimeoutLoss = true
        showWinOverlay = true
    }
    
    func newGame() {
        engine.reset()
        gameState = engine.state
        selectedPosition = nil
        validMoves = []
        isThinking = false
        statusText = "Your turn"
        moveHistoryStrings = []
        showWinOverlay = false
        isTimeoutLoss = false
        isDraw = false
        newlyUnlocked = []
        timer.resetTimer()
        timer.setTimeControl(timeControlIndex)
        if !isNoClock {
            timer.startTimer(side: "white")
        }
    }
    
    func undo() {
        guard gameState.moveHistory.count >= 2, !isThinking else { return }
        engine.undoLastMove()
        gameState = engine.state
        
        // Rebuild move history strings
        moveHistoryStrings = engine.state.moveHistory.map { move in
            "\(move.from.algebraic)\(move.to.algebraic)"
        }
        
        selectedPosition = nil
        validMoves = []
        statusText = "Your turn"
    }
    
    func dismissOverlay() {
        showWinOverlay = false
        newlyUnlocked = []
    }
}
