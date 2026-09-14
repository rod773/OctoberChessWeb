import Foundation

struct Reward: Identifiable {
    let id: String
    let name: String
    let category: Category
    let unlockWins: Int
    let minDifficulty: Int?
    let colors: RewardColors
    
    enum Category: String {
        case board, piece, combo
    }
    
    struct RewardColors {
        let darkSquare: UInt32?
        let lightSquare: UInt32?
        let base: UInt32?
        let border: UInt32?
        let white: UInt32?
        let black: UInt32?
    }
}

struct RewardsData: Codable {
    var wins: Int = 0
    var maxDifficultyUsed: Int = 0
    var unlockedIds: [String] = []
    var equippedBoard: String? = nil
    var equippedPieces: String? = nil
}

final class RewardManager {
    static let shared = RewardManager()
    private let key = "chess-rewards"
    private let defaults = UserDefaults.standard
    
    static let allRewards: [Reward] = [
        // Board themes
        Reward(id: "emerald_realm", name: "Emerald Realm", category: .board, unlockWins: 3, minDifficulty: nil,
               colors: .init(darkSquare: 0x0a3a2a, lightSquare: 0x4a8a6a, base: 0x1a4a3a, border: 0x2a6a4a, white: nil, black: nil)),
        Reward(id: "royal_blue", name: "Royal Blue", category: .board, unlockWins: 5, minDifficulty: 3,
               colors: .init(darkSquare: 0x0a1a3a, lightSquare: 0x3a6a9a, base: 0x1a2a5a, border: 0x2a4a7a, white: nil, black: nil)),
        Reward(id: "marble_palace", name: "Marble Palace", category: .board, unlockWins: 8, minDifficulty: 5,
               colors: .init(darkSquare: 0x3a3a3a, lightSquare: 0xe0e0e0, base: 0x606060, border: 0x808080, white: nil, black: nil)),
        Reward(id: "obsidian_night", name: "Obsidian Night", category: .board, unlockWins: 12, minDifficulty: 7,
               colors: .init(darkSquare: 0x0a0a0a, lightSquare: 0x2a2a2a, base: 0x050505, border: 0x1a1a1a, white: nil, black: nil)),
        Reward(id: "crimson_throne", name: "Crimson Throne", category: .board, unlockWins: 15, minDifficulty: 9,
               colors: .init(darkSquare: 0x3a0a0a, lightSquare: 0x8a3a3a, base: 0x5a1a1a, border: 0x7a2a2a, white: nil, black: nil)),
        
        // Piece skins
        Reward(id: "sterling_silver", name: "Sterling Silver", category: .piece, unlockWins: 3, minDifficulty: nil,
               colors: .init(darkSquare: nil, lightSquare: nil, base: nil, border: nil, white: 0xc0c0c0, black: 0x404040)),
        Reward(id: "royal_purple", name: "Royal Purple", category: .piece, unlockWins: 6, minDifficulty: 4,
               colors: .init(darkSquare: nil, lightSquare: nil, base: nil, border: nil, white: 0x8a4aaa, black: 0x2a1a3a)),
        Reward(id: "pure_gold", name: "Pure Gold", category: .piece, unlockWins: 10, minDifficulty: 6,
               colors: .init(darkSquare: nil, lightSquare: nil, base: nil, border: nil, white: 0xffd700, black: 0x8a6a00)),
        Reward(id: "neon_glow", name: "Neon Glow", category: .piece, unlockWins: 15, minDifficulty: 8,
               colors: .init(darkSquare: nil, lightSquare: nil, base: nil, border: nil, white: 0x00ff88, black: 0xff0066)),
        Reward(id: "frozen_ice", name: "Frozen Ice", category: .piece, unlockWins: 20, minDifficulty: 10,
               colors: .init(darkSquare: nil, lightSquare: nil, base: nil, border: nil, white: 0xaaeeff, black: 0x336688)),
        
        // Premium combo
        Reward(id: "cyber_neon", name: "Cyber Neon", category: .combo, unlockWins: 25, minDifficulty: 10,
               colors: .init(darkSquare: 0x0a0a1a, lightSquare: 0x1a2a3a, base: 0x050510, border: 0x00ff88, white: 0x00ff88, black: 0xff0066)),
    ]
    
    func getData() -> RewardsData {
        guard let data = defaults.data(forKey: key),
              let decoded = try? JSONDecoder().decode(RewardsData.self, from: data) else {
            return RewardsData()
        }
        return decoded
    }
    
    func saveData(_ data: RewardsData) {
        if let encoded = try? JSONEncoder().encode(data) {
            defaults.set(encoded, forKey: key)
        }
    }
    
    func recordWin(difficulty: Int) -> [String] {
        var data = getData()
        data.wins += 1
        data.maxDifficultyUsed = max(data.maxDifficultyUsed, difficulty)
        
        var newlyUnlocked: [String] = []
        
        for reward in Self.allRewards {
            if !data.unlockedIds.contains(reward.id) {
                let winsOk = data.wins >= reward.unlockWins
                let diffOk = reward.minDifficulty == nil || difficulty >= reward.minDifficulty!
                if winsOk && diffOk {
                    data.unlockedIds.append(reward.id)
                    newlyUnlocked.append(reward.id)
                }
            }
        }
        
        saveData(data)
        return newlyUnlocked
    }
    
    func equipBoard(_ id: String?) {
        var data = getData()
        data.equippedBoard = id
        saveData(data)
    }
    
    func equipPieces(_ id: String?) {
        var data = getData()
        data.equippedPieces = id
        saveData(data)
    }
    
    func getEquippedBoardColors() -> Reward.RewardColors? {
        let data = getData()
        guard let id = data.equippedBoard,
              let reward = Self.allRewards.first(where: { $0.id == id }) else { return nil }
        return reward.colors
    }
    
    func getEquippedPieceColors() -> Reward.RewardColors? {
        let data = getData()
        guard let id = data.equippedPieces,
              let reward = Self.allRewards.first(where: { $0.id == id }) else { return nil }
        return reward.colors
    }
}
