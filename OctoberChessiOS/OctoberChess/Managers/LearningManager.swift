import Foundation

struct LearningData: Codable {
    var consecutiveWins: Int = 0
    var consecutiveLosses: Int = 0
    var totalGames: Int = 0
    var history: [GameRecord] = []
    
    struct GameRecord: Codable {
        let result: String // "win", "loss", "draw"
        let difficulty: Int
        let timestamp: Date
    }
}

final class LearningManager {
    static let shared = LearningManager()
    private let key = "chess-learning"
    private let defaults = UserDefaults.standard
    
    func getData() -> LearningData {
        guard let data = defaults.data(forKey: key),
              let decoded = try? JSONDecoder().decode(LearningData.self, from: data) else {
            return LearningData()
        }
        return decoded
    }
    
    func saveData(_ data: LearningData) {
        if let encoded = try? JSONEncoder().encode(data) {
            defaults.set(encoded, forKey: key)
        }
    }
    
    func recordGameResult(_ result: String, difficulty: Int) {
        var data = getData()
        data.totalGames += 1
        
        data.history.append(LearningData.GameRecord(
            result: result,
            difficulty: difficulty,
            timestamp: Date()
        ))
        
        // Keep last 50
        if data.history.count > 50 {
            data.history = Array(data.history.suffix(50))
        }
        
        switch result {
        case "win":
            data.consecutiveWins += 1
            data.consecutiveLosses = 0
        case "loss":
            data.consecutiveLosses += 1
            data.consecutiveWins = 0
        default:
            data.consecutiveWins = 0
            data.consecutiveLosses = 0
        }
        
        saveData(data)
    }
    
    func getWinRate() -> Double {
        let data = getData()
        let recent = data.history.suffix(20)
        guard !recent.isEmpty else { return 0 }
        let wins = recent.filter { $0.result == "win" }.count
        return Double(wins) / Double(recent.count)
    }
}
