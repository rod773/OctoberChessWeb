import Foundation

struct DifficultyLevel {
    let label: String
    let depth: Int
    let timeLimit: Int  // milliseconds
}

enum Difficulty {
    static let levels: [DifficultyLevel] = [
        DifficultyLevel(label: "Beginner (4 plies)",      depth: 4,  timeLimit: 2000),
        DifficultyLevel(label: "Easy (5 plies)",          depth: 5,  timeLimit: 4000),
        DifficultyLevel(label: "Medium (6 plies)",        depth: 6,  timeLimit: 8000),
        DifficultyLevel(label: "Hard (7 plies)",          depth: 7,  timeLimit: 15000),
        DifficultyLevel(label: "Expert (8 plies)",        depth: 8,  timeLimit: 25000),
        DifficultyLevel(label: "Master (9 plies)",        depth: 9,  timeLimit: 40000),
        DifficultyLevel(label: "Grandmaster (10 plies)",  depth: 10, timeLimit: 60000),
        DifficultyLevel(label: "Champion (11 plies)",     depth: 11, timeLimit: 90000),
        DifficultyLevel(label: "Legend (12 plies)",       depth: 12, timeLimit: 150000),
        DifficultyLevel(label: "Immortal (14 plies)",     depth: 14, timeLimit: 240000),
        DifficultyLevel(label: "God (16 plies)",          depth: 16, timeLimit: 360000),
    ]
    
    static let defaultIndex = 3
}
