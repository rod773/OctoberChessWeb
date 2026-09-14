import Foundation
#if canImport(Darwin)
import Darwin
#endif

final class StockfishEngine {
    private var onBestMove: ((Move?) -> Void)?
    
    init?() {
        // Stockfish binary integration would go here
        // For iOS, Stockfish must be compiled as a static library
        // and linked via a bridging header or Swift module
    }
    
    func getBestMove(
        state: GameState,
        depth: Int = 7,
        timeLimit: Int = 15000,
        completion: @escaping (Move?) -> Void
    ) {
        // Placeholder: returns nil (no AI move)
        // In production, this would communicate with Stockfish
        // via a compiled C/C++ bridge
        completion(nil)
    }
    
    func stop() {}
    
    func quit() {}
}
