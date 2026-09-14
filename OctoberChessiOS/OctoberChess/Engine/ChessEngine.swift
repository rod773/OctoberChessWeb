import Foundation

final class ChessEngine {
    private(set) var state: GameState
    
    init() {
        self.state = GameState.create()
    }
    
    func reset() {
        state = GameState.create()
    }
    
    func getValidMoves(at pos: Position) -> [Move] {
        guard let piece = state.piece(at: pos), piece.side == state.turn else { return [] }
        
        var moves: [Move] = []
        
        switch piece.type {
        case .pawn:   moves = getPawnMoves(from: pos, piece: piece)
        case .rook:   moves = getSlidingMoves(from: pos, piece: piece, directions: [(0,1),(0,-1),(1,0),(-1,0)])
        case .bishop: moves = getSlidingMoves(from: pos, piece: piece, directions: [(1,1),(1,-1),(-1,1),(-1,-1)])
        case .queen:  moves = getSlidingMoves(from: pos, piece: piece, directions: [(0,1),(0,-1),(1,0),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)])
        case .knight: moves = getKnightMoves(from: pos, piece: piece)
        case .king:   moves = getKingMoves(from: pos, piece: piece)
        }
        
        // Filter moves that leave own king in check
        return moves.filter { move in
            !wouldBeInCheck(after: move, side: piece.side)
        }
    }
    
    func applyMove(_ move: Move) -> Bool {
        guard var newState = tryApplyMove(move, to: state) else { return false }
        
        // Record position for repetition detection
        let fenKey = newState.boardToFEN()
        newState.positionHistory.append(fenKey)
        
        // Switch turn
        newState.turn = newState.turn.opposite
        if newState.turn == .white { newState.fullmoveNumber += 1 }
        
        // Check game status
        newState.status = evaluateStatus(for: newState.turn, in: newState)
        
        state = newState
        return true
    }
    
    func undoLastMove() {
        guard state.moveHistory.count >= 2 else { return }
        let movesToUndo = min(2, state.moveHistory.count)
        var currentState = GameState.create()
        let remainingMoves = Array(state.moveHistory.dropLast(movesToUndo))
        for move in remainingMoves {
            if let next = tryApplyMove(move, to: currentState) {
                currentState = next
                currentState.turn = currentState.turn.opposite
                if currentState.turn == .white { currentState.fullmoveNumber += 1 }
            }
        }
        currentState.status = evaluateStatus(for: currentState.turn, in: currentState)
        state = currentState
    }
    
    // MARK: - Move Generation
    
    private func getPawnMoves(from pos: Position, piece: Piece) -> [Move] {
        var moves: [Move] = []
        let direction = piece.side == .white ? 1 : -1
        let startRow = piece.side == .white ? 1 : 6
        let promotionRow = piece.side == .white ? 7 : 0
        
        // Forward one
        let oneForward = Position(x: pos.x, y: pos.y + direction)
        if oneForward.isValid && state.piece(at: oneForward) == nil {
            if oneForward.y == promotionRow {
                for promo in [PieceType.queen, .rook, .bishop, .knight] {
                    moves.append(Move(from: pos, to: oneForward, promotion: promo))
                }
            } else {
                moves.append(Move(from: pos, to: oneForward))
            }
            
            // Forward two from start
            let twoForward = Position(x: pos.x, y: pos.y + direction * 2)
            if pos.y == startRow && twoForward.isValid && state.piece(at: twoForward) == nil {
                moves.append(Move(from: pos, to: twoForward))
            }
        }
        
        // Captures
        for dx in [-1, 1] {
            let capturePos = Position(x: pos.x + dx, y: pos.y + direction)
            guard capturePos.isValid else { continue }
            
            if let target = state.piece(at: capturePos), target.side != piece.side {
                if capturePos.y == promotionRow {
                    for promo in [PieceType.queen, .rook, .bishop, .knight] {
                        moves.append(Move(from: pos, to: capturePos, captured: target, promotion: promo))
                    }
                } else {
                    moves.append(Move(from: pos, to: capturePos, captured: target))
                }
            }
            
            // En passant
            if let ep = state.enPassantTarget, capturePos == ep {
                let capturedPawn = state.piece(at: Position(x: capturePos.x, y: pos.y))
                moves.append(Move(from: pos, to: capturePos, captured: capturedPawn, enPassant: true))
            }
        }
        
        return moves
    }
    
    private func getSlidingMoves(from pos: Position, piece: Piece, directions: [(Int, Int)]) -> [Move] {
        var moves: [Move] = []
        for (dx, dy) in directions {
            var current = Position(x: pos.x + dx, y: pos.y + dy)
            while current.isValid {
                if let target = state.piece(at: current) {
                    if target.side != piece.side {
                        moves.append(Move(from: pos, to: current, captured: target))
                    }
                    break
                }
                moves.append(Move(from: pos, to: current))
                current = Position(x: current.x + dx, y: current.y + dy)
            }
        }
        return moves
    }
    
    private func getKnightMoves(from pos: Position, piece: Piece) -> [Move] {
        let offsets = [(-2,-1),(-2,1),(-1,-2),(-1,2),(1,-2),(1,2),(2,-1),(2,1)]
        var moves: [Move] = []
        for (dx, dy) in offsets {
            let target = Position(x: pos.x + dx, y: pos.y + dy)
            guard target.isValid else { continue }
            if let targetPiece = state.piece(at: target) {
                if targetPiece.side != piece.side {
                    moves.append(Move(from: pos, to: target, captured: targetPiece))
                }
            } else {
                moves.append(Move(from: pos, to: target))
            }
        }
        return moves
    }
    
    private func getKingMoves(from pos: Position, piece: Piece) -> [Move] {
        let offsets = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
        var moves: [Move] = []
        for (dx, dy) in offsets {
            let target = Position(x: pos.x + dx, y: pos.y + dy)
            guard target.isValid else { continue }
            if let targetPiece = state.piece(at: target) {
                if targetPiece.side != piece.side {
                    moves.append(Move(from: pos, to: target, captured: targetPiece))
                }
            } else {
                moves.append(Move(from: pos, to: target))
            }
        }
        
        // Castling
        moves.append(contentsOf: getCastlingMoves(from: pos, piece: piece))
        return moves
    }
    
    private func getCastlingMoves(from pos: Position, piece: Piece) -> [Move] {
        var moves: [Move] = []
        guard !isInCheck(side: piece.side) else { return moves }
        
        let row = pos.y
        let rights: (king: Bool, queen: Bool) = piece.side == .white
            ? (state.castlingRights.whiteKingside, state.castlingRights.whiteQueenside)
            : (state.castlingRights.blackKingside, state.castlingRights.blackQueenside)
        
        // Kingside
        if rights.king {
            let f1 = Position(x: 5, y: row)
            let g1 = Position(x: 6, y: row)
            if state.piece(at: f1) == nil && state.piece(at: g1) == nil {
                if !wouldBeInCheck(after: Move(from: pos, to: f1), side: piece.side) &&
                   !wouldBeInCheck(after: Move(from: pos, to: g1), side: piece.side) {
                    moves.append(Move(from: pos, to: g1, castling: .kingside))
                }
            }
        }
        
        // Queenside
        if rights.queen {
            let d1 = Position(x: 3, y: row)
            let c1 = Position(x: 2, y: row)
            let b1 = Position(x: 1, y: row)
            if state.piece(at: d1) == nil && state.piece(at: c1) == nil && state.piece(at: b1) == nil {
                if !wouldBeInCheck(after: Move(from: pos, to: d1), side: piece.side) &&
                   !wouldBeInCheck(after: Move(from: pos, to: c1), side: piece.side) {
                    moves.append(Move(from: pos, to: c1, castling: .queenside))
                }
            }
        }
        
        return moves
    }
    
    // MARK: - Check Detection
    
    func isInCheck(side: Side) -> Bool {
        guard let kingPos = findKing(side: side) else { return false }
        let enemy = side.opposite
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = state.board[x][y], piece.side == enemy {
                    let rawMoves = getRawMoves(at: Position(x: x, y: y), piece: piece)
                    if rawMoves.contains(where: { $0.to == kingPos }) {
                        return true
                    }
                }
            }
        }
        return false
    }
    
    private func findKing(side: Side) -> Position? {
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = state.board[x][y], piece.type == .king, piece.side == side {
                    return Position(x: x, y: y)
                }
            }
        }
        return nil
    }
    
    private func getRawMoves(at pos: Position, piece: Piece) -> [Move] {
        switch piece.type {
        case .pawn:   return getPawnMoves(from: pos, piece: piece)
        case .rook:   return getSlidingMoves(from: pos, piece: piece, directions: [(0,1),(0,-1),(1,0),(-1,0)])
        case .bishop: return getSlidingMoves(from: pos, piece: piece, directions: [(1,1),(1,-1),(-1,1),(-1,-1)])
        case .queen:  return getSlidingMoves(from: pos, piece: piece, directions: [(0,1),(0,-1),(1,0),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1)])
        case .knight: return getKnightMoves(from: pos, piece: piece)
        case .king:   return getKingMoves(from: pos, piece: piece).filter { $0.castling == nil }
        }
    }
    
    private func wouldBeInCheck(after move: Move, side: Side) -> Bool {
        guard var simState = tryApplyMove(move, to: state) else { return true }
        simState.turn = simState.turn.opposite
        return isInCheckInBoard(side: side, board: simState.board)
    }
    
    private func isInCheckInBoard(side: Side, board: [[Piece?]]) -> Bool {
        guard let kingPos = findKingInBoard(side: side, board: board) else { return false }
        let enemy = side.opposite
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = board[x][y], piece.side == enemy {
                    let pos = Position(x: x, y: y)
                    let rawMoves = getRawMoves(at: pos, piece: piece)
                    if rawMoves.contains(where: { $0.to == kingPos }) {
                        return true
                    }
                }
            }
        }
        return false
    }
    
    private func findKingInBoard(side: Side, board: [[Piece?]]) -> Position? {
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = board[x][y], piece.type == .king, piece.side == side {
                    return Position(x: x, y: y)
                }
            }
        }
        return nil
    }
    
    // MARK: - Apply Move (Pure)
    
    private func tryApplyMove(_ move: Move, to current: GameState) -> GameState? {
        var newState = current
        guard let piece = newState.board[move.from.x][move.from.y] else { return nil }
        
        // Move piece
        newState.board[move.from.x][move.from.y] = nil
        newState.board[move.to.x][move.to.y] = Piece(
            type: piece.type, side: piece.side, moved: true
        )
        
        // Promotion
        if let promo = move.promotion {
            newState.board[move.to.x][move.to.y] = Piece(type: promo, side: piece.side, moved: true)
        }
        
        // En passant capture
        if move.enPassant {
            newState.board[move.to.x][move.from.y] = nil
        }
        
        // Castling - move rook
        if let castling = move.castling {
            let row = move.from.y
            if castling == .kingside {
                let rookFrom = Position(x: 7, y: row)
                let rookTo = Position(x: 5, y: row)
                if let rook = newState.board[rookFrom.x][rookFrom.y] {
                    newState.board[rookFrom.x][rookFrom.y] = nil
                    newState.board[rookTo.x][rookTo.y] = Piece(type: .rook, side: rook.side, moved: true)
                }
            } else {
                let rookFrom = Position(x: 0, y: row)
                let rookTo = Position(x: 3, y: row)
                if let rook = newState.board[rookFrom.x][rookFrom.y] {
                    newState.board[rookFrom.x][rookFrom.y] = nil
                    newState.board[rookTo.x][rookTo.y] = Piece(type: .rook, side: rook.side, moved: true)
                }
            }
        }
        
        // Update castling rights
        if piece.type == .king {
            if piece.side == .white {
                newState.castlingRights.whiteKingside = false
                newState.castlingRights.whiteQueenside = false
            } else {
                newState.castlingRights.blackKingside = false
                newState.castlingRights.blackQueenside = false
            }
        }
        if piece.type == .rook {
            if piece.side == .white {
                if move.from == Position(x: 0, y: 0) { newState.castlingRights.whiteQueenside = false }
                if move.from == Position(x: 7, y: 0) { newState.castlingRights.whiteKingside = false }
            } else {
                if move.from == Position(x: 0, y: 7) { newState.castlingRights.blackQueenside = false }
                if move.from == Position(x: 7, y: 7) { newState.castlingRights.blackKingside = false }
            }
        }
        // Rook captured
        if move.to == Position(x: 0, y: 0) { newState.castlingRights.whiteQueenside = false }
        if move.to == Position(x: 7, y: 0) { newState.castlingRights.whiteKingside = false }
        if move.to == Position(x: 0, y: 7) { newState.castlingRights.blackQueenside = false }
        if move.to == Position(x: 7, y: 7) { newState.castlingRights.blackKingside = false }
        
        // En passant target
        if piece.type == .pawn && abs(move.to.y - move.from.y) == 2 {
            newState.enPassantTarget = Position(x: move.from.x, y: (move.from.y + move.to.y) / 2)
        } else {
            newState.enPassantTarget = nil
        }
        
        // Halfmove clock
        if piece.type == .pawn || move.captured != nil {
            newState.halfmoveClock = 0
        } else {
            newState.halfmoveClock += 1
        }
        
        newState.moveHistory.append(move)
        return newState
    }
    
    // MARK: - Game Status
    
    private func evaluateStatus(for side: Side, in state: GameState) -> GameStatus {
        let hasLegalMoves = anyLegalMovesExist(side: side, in: state)
        
        if !hasLegalMoves {
            if isInCheckInBoard(side: side, board: state.board) {
                return .checkmate(winner: side.opposite)
            } else {
                return .stalemate
            }
        }
        
        // 50-move rule
        if state.halfmoveClock >= 100 {
            return .draw(reason: .fiftyMoveRule)
        }
        
        // Threefold repetition
        let currentFEN = state.boardToFEN()
        let count = state.positionHistory.filter { $0 == currentFEN }.count
        if count >= 3 {
            return .draw(reason: .threefoldRepetition)
        }
        
        // Insufficient material
        if isInsufficientMaterial(state: state) {
            return .draw(reason: .insufficientMaterial)
        }
        
        if isInCheckInBoard(side: side, board: state.board) {
            return .check
        }
        
        return .ongoing
    }
    
    private func anyLegalMovesExist(side: Side, in state: GameState) -> Bool {
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = state.board[x][y], piece.side == side {
                    let moves = getValidMoves(at: Position(x: x, y: y))
                    if !moves.isEmpty { return true }
                }
            }
        }
        return false
    }
    
    private func isInsufficientMaterial(state: GameState) -> Bool {
        var whitePieces: [PieceType] = []
        var blackPieces: [PieceType] = []
        
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = state.board[x][y] {
                    if piece.side == .white { whitePieces.append(piece.type) }
                    else { blackPieces.append(piece.type) }
                }
            }
        }
        
        // K vs K
        if whitePieces == [.king] && blackPieces == [.king] { return true }
        // K+B vs K or K+N vs K
        if whitePieces == [.king] && (blackPieces == [.king, .bishop] || blackPieces == [.king, .knight]) { return true }
        if blackPieces == [.king] && (whitePieces == [.king, .bishop] || whitePieces == [.king, .knight]) { return true }
        // K+B vs K+B (same color bishops)
        if whitePieces == [.bishop, .king] && blackPieces == [.bishop, .king] {
            // Simplified: assume same color = draw
            return true
        }
        
        return false
    }
}
