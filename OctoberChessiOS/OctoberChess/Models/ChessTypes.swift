import Foundation

// MARK: - Core Types

enum PieceType: String, CaseIterable, Codable {
    case pawn, rook, knight, bishop, queen, king
}

enum Side: String, Codable {
    case white, black
    
    var opposite: Side {
        self == .white ? .black : .white
    }
}

struct Position: Equatable, Hashable, Codable {
    let x: Int
    let y: Int
    
    var isValid: Bool {
        x >= 0 && x < 8 && y >= 0 && y < 8
    }
    
    var algebraic: String {
        let file = String(Character(UnicodeScalar(97 + x)!))
        return "\(file)\(y + 1)"
    }
    
    static func from(algebraic: String) -> Position? {
        guard algebraic.count == 2,
              let fileScalar = algebraic.first?.unicodeScalars.first,
              let rank = Int(String(algebraic.last!)) else { return nil }
        let file = Int(fileScalar.value) - 97
        return Position(x: file, y: rank - 1)
    }
}

struct Piece: Equatable, Codable {
    let type: PieceType
    let side: Side
    var moved: Bool = false
}

struct Move: Equatable, Codable {
    let from: Position
    let to: Position
    var captured: Piece? = nil
    var promotion: PieceType? = nil
    var castling: CastlingType? = nil
    var enPassant: Bool = false
    
    enum CastlingType: String, Codable {
        case kingside, queenside
    }
}

struct CastlingRights: Codable {
    var whiteKingside: Bool = true
    var whiteQueenside: Bool = true
    var blackKingside: Bool = true
    var blackQueenside: Bool = true
}

enum GameStatus: Equatable {
    case ongoing
    case check
    case checkmate(winner: Side)
    case stalemate
    case draw(reason: DrawReason)
    case timeout(loser: Side)
    
    enum DrawReason: String {
        case threefoldRepetition = "Threefold repetition"
        case fiftyMoveRule = "50-move rule"
        case insufficientMaterial = "Insufficient material"
        case mutualAgreement = "Mutual agreement"
    }
}

struct GameState {
    var board: [[Piece?]]
    var turn: Side
    var moveHistory: [Move]
    var castlingRights: CastlingRights
    var enPassantTarget: Position?
    var status: GameStatus = .ongoing
    var halfmoveClock: Int = 0
    var fullmoveNumber: Int = 1
    var positionHistory: [String] = []
    
    static func create() -> GameState {
        var state = GameState(
            board: Array(repeating: Array(repeating: nil, count: 8), count: 8),
            turn: .white,
            moveHistory: [],
            castlingRights: CastlingRights()
        )
        state.setupInitialPosition()
        return state
    }
    
    mutating func setupInitialPosition() {
        // Black pieces (row 7 = rank 8, row 6 = rank 7)
        let backRow: [PieceType] = [.rook, .knight, .bishop, .queen, .king, .bishop, .knight, .rook]
        for x in 0..<8 {
            board[x][7] = Piece(type: backRow[x], side: .black)
            board[x][6] = Piece(type: .pawn, side: .black)
        }
        // White pieces (row 0 = rank 1, row 1 = rank 2)
        for x in 0..<8 {
            board[x][0] = Piece(type: backRow[x], side: .white, moved: false)
            board[x][1] = Piece(type: .pawn, side: .white, moved: false)
        }
        positionHistory = [boardToFEN()]
    }
    
    func piece(at pos: Position) -> Piece? {
        guard pos.isValid else { return nil }
        return board[pos.x][pos.y]
    }
    
    func boardToFEN() -> String {
        var fen = ""
        for y in (0..<8).reversed() {
            var empty = 0
            for x in 0..<8 {
                if let piece = board[x][y] {
                    if empty > 0 { fen += "\(empty)"; empty = 0 }
                    let ch: Character
                    switch piece.type {
                    case .pawn: ch = "p"
                    case .rook: ch = "r"
                    case .knight: ch = "n"
                    case .bishop: ch = "b"
                    case .queen: ch = "q"
                    case .king: ch = "k"
                    }
                    fen += piece.side == .white ? ch.uppercased() : String(ch)
                } else {
                    empty += 1
                }
            }
            if empty > 0 { fen += "\(empty)" }
            if y > 0 { fen += "/" }
        }
        fen += " \(turn == .white ? "w" : "b")"
        var castle = ""
        if castlingRights.whiteKingside { castle += "K" }
        if castlingRights.whiteQueenside { castle += "Q" }
        if castlingRights.blackKingside { castle += "k" }
        if castlingRights.blackQueenside { castle += "q" }
        fen += " \(castle.isEmpty ? "-" : castle)"
        if let ep = enPassantTarget {
            fen += " \(ep.algebraic)"
        } else {
            fen += " -"
        }
        fen += " \(halfmoveClock) \(fullmoveNumber)"
        return fen
    }
}
