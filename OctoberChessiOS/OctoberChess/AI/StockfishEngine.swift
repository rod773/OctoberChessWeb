import Foundation

final class StockfishEngine {
    private var process: Process?
    private var inputPipe: Pipe?
    private var outputPipe: Pipe?
    private var outputBuffer = ""
    private var isReady = false
    private var onBestMove: ((Move?) -> Void)?
    private var outputHandler: ((String) -> Void)?
    
    init?() {
        guard Bundle.main.path(forResource: "stockfish", ofType: nil) != nil else {
            print("[Stockfish] Binary not found in bundle")
            return nil
        }
        startProcess()
    }
    
    deinit {
        quit()
    }
    
    private func startProcess() {
        let process = Process()
        let inputPipe = Pipe()
        let outputPipe = Pipe()
        
        process.executableURL = URL(fileURLWithPath: Bundle.main.path(forResource: "stockfish", ofType: nil)!)
        process.standardInput = inputPipe
        process.standardOutput = outputPipe
        process.standardError = outputPipe
        
        outputPipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard let str = String(data: data, encoding: .utf8) else { return }
            self?.handleOutput(str)
        }
        
        do {
            try process.run()
            self.process = process
            self.inputPipe = inputPipe
            self.outputPipe = outputPipe
            sendCommand("uci")
        } catch {
            print("[Stockfish] Failed to start: \(error)")
        }
    }
    
    func getBestMove(
        state: GameState,
        depth: Int = 7,
        timeLimit: Int = 15000,
        completion: @escaping (Move?) -> Void
    ) {
        let fen = state.boardToFEN()
        let skillLevel = calculateSkillLevel()
        
        onBestMove = completion
        
        sendCommand("setoption name Skill Level value \(skillLevel)")
        sendCommand("position fen \(fen)")
        sendCommand("go depth \(depth) movetime \(timeLimit)")
    }
    
    func stop() {
        sendCommand("stop")
    }
    
    func quit() {
        sendCommand("quit")
        process?.terminate()
        process = nil
    }
    
    private func sendCommand(_ cmd: String) {
        guard let data = (cmd + "\n").data(using: .utf8) else { return }
        try? inputPipe?.fileHandleForWriting.write(data)
    }
    
    private func handleOutput(_ text: String) {
        outputBuffer += text
        let lines = outputBuffer.components(separatedBy: "\n")
        outputBuffer = lines.last ?? ""
        
        for line in lines.dropLast() {
            let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty else { continue }
            
            if trimmed == "uciok" {
                isReady = true
                sendCommand("isready")
            }
            
            if trimmed == "readyok" {
                isReady = true
            }
            
            if trimmed.hasPrefix("bestmove") {
                let parts = trimmed.split(separator: " ")
                if parts.count > 1 {
                    let uciMove = String(parts[1])
                    let move = parseUCIMove(uciMove)
                    onBestMove?(move)
                } else {
                    onBestMove?(nil)
                }
                onBestMove = nil
            }
        }
    }
    
    private func parseUCIMove(_ uci: String) -> Move? {
        guard uci.count >= 4, uci != "none" else { return nil }
        
        let fromX = Int(uci[uci.startIndex].asciiValue! - 97)
        let fromY = Int(String(uci[uci.index(uci.startIndex, offsetBy: 1)]))! - 1
        let toX = Int(uci[uci.index(uci.startIndex, offsetBy: 2)].asciiValue! - 97)
        let toY = Int(String(uci[uci.index(uci.startIndex, offsetBy: 3)]))! - 1
        
        var promotion: PieceType? = nil
        if uci.count > 4 {
            let promoChar = uci[uci.index(uci.startIndex, offsetBy: 4)]
            switch promoChar {
            case "q": promotion = .queen
            case "r": promotion = .rook
            case "b": promotion = .bishop
            case "n": promotion = .knight
            default: break
            }
        }
        
        return Move(
            from: Position(x: fromX, y: fromY),
            to: Position(x: toX, y: toY),
            promotion: promotion
        )
    }
    
    private func calculateSkillLevel() -> Int {
        let learning = LearningManager.shared.getData()
        let totalGames = learning.totalGames
        let multiplier: Double
        switch totalGames {
        case 0..<5:   multiplier = 1.0
        case 5..<10:  multiplier = 1.05
        case 10..<20: multiplier = 1.1
        case 20..<50: multiplier = 1.15
        case 50..<100: multiplier = 1.2
        default:      multiplier = 1.25
        }
        return max(0, min(20, Int((multiplier - 1.0) / 0.25 * 20)))
    }
}
