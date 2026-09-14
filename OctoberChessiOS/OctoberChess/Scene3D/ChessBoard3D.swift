import SwiftUI
import SceneKit

struct ChessBoard3D: UIViewRepresentable {
    @Binding var gameState: GameState
    @Binding var selectedPosition: Position?
    @Binding var validMoves: [Move]
    let onSquareTapped: (Position) -> Void
    
    func makeUIView(context: Context) -> SCNView {
        let sceneView = SCNView()
        sceneView.allowsCameraControl = true
        sceneView.autoenablesDefaultLighting = false
        sceneView.antialiasingMode = .multisampling4X
        
        let scene = SCNScene()
        sceneView.scene = scene
        sceneView.backgroundColor = UIColor(red: 0.04, green: 0.035, blue: 0.027, alpha: 1)
        
        setupLighting(scene: scene)
        setupBoard(scene: scene)
        setupPieces(scene: scene, state: gameState)
        
        // Camera
        let camera = SCNCamera()
        camera.fieldOfView = 42
        camera.zNear = 0.1
        camera.zFar = 60
        let cameraNode = SCNNode()
        cameraNode.camera = camera
        cameraNode.position = SCNVector3(0, 9, 9)
        cameraNode.look(at: SCNVector3(0, 0, 0), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
        scene.rootNode.addChildNode(cameraNode)
        
        // Gestures
        let tapGesture = UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.handleTap(_:)))
        sceneView.addGestureRecognizer(tapGesture)
        
        context.coordinator.sceneView = sceneView
        context.coordinator.scene = scene
        
        return sceneView
    }
    
    func updateUIView(_ sceneView: SCNView, context: Context) {
        context.coordinator.updatePieces(state: gameState, selected: selectedPosition, validMoves: validMoves)
    }
    
    func makeCoordinator() -> Coordinator {
        Coordinator(onSquareTapped: onSquareTapped)
    }
    
    // MARK: - Setup
    
    private func setupLighting(scene: SCNScene) {
        // Key light
        let key = SCNLight()
        key.type = .directional
        key.color = UIColor(red: 1, green: 0.953, blue: 0.878, alpha: 1)
        key.intensity = 2200
        key.castsShadow = true
        key.shadowRadius = 10
        let keyNode = SCNNode()
        keyNode.light = key
        keyNode.position = SCNVector3(5, 10, 6)
        scene.rootNode.addChildNode(keyNode)
        
        // Fill light
        let fill = SCNLight()
        fill.type = .directional
        fill.color = UIColor(red: 0.816, green: 0.91, blue: 1, alpha: 1)
        fill.intensity = 500
        let fillNode = SCNNode()
        fillNode.light = fill
        fillNode.position = SCNVector3(-4, 6, -3)
        scene.rootNode.addChildNode(fillNode)
        
        // Ambient
        let ambient = SCNLight()
        ambient.type = .ambient
        ambient.color = UIColor(red: 0.251, green: 0.188, blue: 0.125, alpha: 1)
        ambient.intensity = 800
        let ambientNode = SCNNode()
        ambientNode.light = ambient
        scene.rootNode.addChildNode(ambientNode)
        
        // Rim light
        let rim = SCNLight()
        rim.type = .omni
        rim.color = UIColor(red: 0.788, green: 0.659, blue: 0.298, alpha: 1)
        rim.intensity = 600
        rim.attenuationStartDistance = 1
        rim.attenuationEndDistance = 20
        let rimNode = SCNNode()
        rimNode.light = rim
        rimNode.position = SCNVector3(-3, 1, -5)
        scene.rootNode.addChildNode(rimNode)
    }
    
    private func setupBoard(scene: SCNScene) {
        let darkColor = UIColor(red: 0.173, green: 0.063, blue: 0.031, alpha: 1)
        let lightColor = UIColor(red: 0.831, green: 0.663, blue: 0.416, alpha: 1)
        
        // Base
        let base = SCNBox(width: 9.2, height: 0.35, length: 9.2, chamferRadius: 0)
        base.firstMaterial?.diffuse.contents = UIColor(red: 0.239, green: 0.11, blue: 0.008, alpha: 1)
        let baseNode = SCNNode(geometry: base)
        baseNode.position = SCNVector3(0, -0.225, 0)
        baseNode.geometry?.firstMaterial?.lightingModel = .physicallyBased
        scene.rootNode.addChildNode(baseNode)
        
        // Border
        let border = SCNBox(width: 9.6, height: 0.06, length: 9.6, chamferRadius: 0)
        border.firstMaterial?.diffuse.contents = UIColor(red: 0.545, green: 0.271, blue: 0.075, alpha: 1)
        let borderNode = SCNNode(geometry: border)
        borderNode.position = SCNVector3(0, -0.02, 0)
        scene.rootNode.addChildNode(borderNode)
        
        // Squares
        for sy in 0..<8 {
            for sx in 0..<8 {
                let dark = (sx + sy) % 2 == 0
                let sq = SCNBox(width: 1.0, height: 0.08, length: 1.0, chamferRadius: 0)
                sq.firstMaterial?.diffuse.contents = dark ? darkColor : lightColor
                let sqNode = SCNNode(geometry: sq)
                sqNode.position = SCNVector3(Float(sx) - 3.5, 0.04, 3.5 - Float(sy))
                sqNode.name = "square_\(sx)_\(sy)"
                scene.rootNode.addChildNode(sqNode)
            }
        }
    }
    
    private func setupPieces(scene: SCNScene, state: GameState) {
        for x in 0..<8 {
            for y in 0..<8 {
                if let piece = state.board[x][y] {
                    let node = createPieceNode(piece: piece)
                    node.position = SCNVector3(Float(x) - 3.5, 0.08, 3.5 - Float(y))
                    node.name = "piece_\(x)_\(y)"
                    scene.rootNode.addChildNode(node)
                }
            }
        }
    }
    
    private func createPieceNode(piece: Piece) -> SCNNode {
        let isWhite = piece.side == .white
        let color: UIColor = isWhite
            ? UIColor(red: 0.788, green: 0.58, blue: 0.243, alpha: 1)
            : UIColor(red: 0.165, green: 0.165, blue: 0.165, alpha: 1)
        
        let group = SCNNode()
        
        switch piece.type {
        case .pawn:
            let body = SCNCylinder(radius: 0.22, height: 0.6)
            body.firstMaterial?.diffuse.contents = color
            body.firstMaterial?.metalness.contents = NSNumber(value: isWhite ? 0.85 : 0.6)
            body.firstMaterial?.roughness.contents = NSNumber(value: isWhite ? 0.2 : 0.35)
            let bodyNode = SCNNode(geometry: body)
            bodyNode.position.y = 0.3
            group.addChildNode(bodyNode)
            
            let head = SCNSphere(radius: 0.115)
            head.firstMaterial?.diffuse.contents = color
            let headNode = SCNNode(geometry: head)
            headNode.position.y = 0.68
            group.addChildNode(headNode)
            
        case .rook:
            let body = SCNCylinder(radius: 0.2, height: 0.8)
            body.firstMaterial?.diffuse.contents = color
            let bodyNode = SCNNode(geometry: body)
            bodyNode.position.y = 0.4
            group.addChildNode(bodyNode)
            
            let top = SCNTorus(ringRadius: 0.18, pipeRadius: 0.03)
            top.firstMaterial?.diffuse.contents = color
            let topNode = SCNNode(geometry: top)
            topNode.position.y = 0.85
            group.addChildNode(topNode)
            
        case .knight:
            let body = SCNCylinder(radius: 0.18, height: 0.7)
            body.firstMaterial?.diffuse.contents = color
            let bodyNode = SCNNode(geometry: body)
            bodyNode.position.y = 0.35
            group.addChildNode(bodyNode)
            
            let head = SCNBox(width: 0.15, height: 0.25, length: 0.2, chamferRadius: 0)
            head.firstMaterial?.diffuse.contents = color
            let headNode = SCNNode(geometry: head)
            headNode.position = SCNVector3(0, 0.75, 0.05)
            headNode.eulerAngles.x = -0.3
            group.addChildNode(headNode)
            
        case .bishop:
            let body = SCNCylinder(radius: 0.16, height: 0.85)
            body.firstMaterial?.diffuse.contents = color
            let bodyNode = SCNNode(geometry: body)
            bodyNode.position.y = 0.425
            group.addChildNode(bodyNode)
            
            let finial = SCNSphere(radius: 0.06)
            finial.firstMaterial?.diffuse.contents = color
            let finialNode = SCNNode(geometry: finial)
            finialNode.position.y = 0.95
            group.addChildNode(finialNode)
            
        case .queen:
            let body = SCNCylinder(radius: 0.19, height: 0.9)
            body.firstMaterial?.diffuse.contents = color
            let bodyNode = SCNNode(geometry: body)
            bodyNode.position.y = 0.45
            group.addChildNode(bodyNode)
            
            let orb = SCNSphere(radius: 0.05)
            orb.firstMaterial?.diffuse.contents = color
            let orbNode = SCNNode(geometry: orb)
            orbNode.position.y = 1.0
            group.addChildNode(orbNode)
            
        case .king:
            let body = SCNCylinder(radius: 0.2, height: 0.9)
            body.firstMaterial?.diffuse.contents = color
            let bodyNode = SCNNode(geometry: body)
            bodyNode.position.y = 0.45
            group.addChildNode(bodyNode)
            
            // Cross vertical
            let cv = SCNBox(width: 0.04, height: 0.24, length: 0.04, chamferRadius: 0)
            cv.firstMaterial?.diffuse.contents = color
            let cvNode = SCNNode(geometry: cv)
            cvNode.position.y = 1.02
            group.addChildNode(cvNode)
            
            // Cross horizontal
            let ch = SCNBox(width: 0.17, height: 0.04, length: 0.04, chamferRadius: 0)
            ch.firstMaterial?.diffuse.contents = color
            let chNode = SCNNode(geometry: ch)
            chNode.position.y = 1.08
            group.addChildNode(chNode)
        }
        
        group.scale = SCNVector3(0.76, 0.76, 0.76)
        return group
    }
    
    // MARK: - Coordinator
    
    class Coordinator: NSObject {
        let onSquareTapped: (Position) -> Void
        weak var sceneView: SCNView?
        weak var scene: SCNScene?
        
        init(onSquareTapped: @escaping (Position) -> Void) {
            self.onSquareTapped = onSquareTapped
        }
        
        @objc func handleTap(_ gesture: UITapGestureRecognizer) {
            guard let sceneView = sceneView else { return }
            let location = gesture.location(in: sceneView)
            
            let hitResults = sceneView.hitTest(location, options: nil)
            for result in hitResults {
                if let name = result.node.name, name.hasPrefix("square_") {
                    let parts = name.split(separator: "_")
                    if parts.count == 3,
                       let x = Int(parts[1]),
                       let y = Int(parts[2]) {
                        onSquareTapped(Position(x: x, y: y))
                        return
                    }
                }
            }
        }
        
        func updatePieces(state: GameState, selected: Position?, validMoves: [Move]) {
            guard let scene = scene else { return }
            
            // Remove old highlights
            scene.rootNode.enumerateChildNodes { node, _ in
                if node.name == "highlight" || node.name == "valid_move" {
                    node.removeFromParentNode()
                }
            }
            
            // Highlight selected square
            if let sel = selected {
                let highlight = SCNCylinder(radius: 0.5, height: 0.02)
                highlight.firstMaterial?.diffuse.contents = UIColor.yellow.withAlphaComponent(0.6)
                highlight.firstMaterial?.lightingModel = .constant
                let hlNode = SCNNode(geometry: highlight)
                hlNode.position = SCNVector3(Float(sel.x) - 3.5, 0.13, 3.5 - Float(sel.y))
                hlNode.name = "highlight"
                scene.rootNode.addChildNode(hlNode)
            }
            
            // Show valid moves
            for move in validMoves {
                let marker = SCNCylinder(radius: 0.2, height: 0.03)
                marker.firstMaterial?.diffuse.contents = UIColor(red: 0.133, green: 0.8, blue: 0.267, alpha: 0.7)
                marker.firstMaterial?.lightingModel = .constant
                let markerNode = SCNNode(geometry: marker)
                markerNode.position = SCNVector3(Float(move.to.x) - 3.5, 0.13, 3.5 - Float(move.to.y))
                markerNode.name = "valid_move"
                scene.rootNode.addChildNode(markerNode)
            }
            
            // Update piece positions
            scene.rootNode.enumerateChildNodes { node, _ in
                if node.name?.hasPrefix("piece_") == true {
                    node.removeFromParentNode()
                }
            }
            
            for x in 0..<8 {
                for y in 0..<8 {
                    if let piece = state.board[x][y] {
                        let node = createPieceNode(piece: piece)
                        node.position = SCNVector3(Float(x) - 3.5, 0.08, 3.5 - Float(y))
                        node.name = "piece_\(x)_\(y)"
                        scene.rootNode.addChildNode(node)
                    }
                }
            }
        }
        
        private func createPieceNode(piece: Piece) -> SCNNode {
            let isWhite = piece.side == .white
            let color: UIColor = isWhite
                ? UIColor(red: 0.788, green: 0.58, blue: 0.243, alpha: 1)
                : UIColor(red: 0.165, green: 0.165, blue: 0.165, alpha: 1)
            
            let group = SCNNode()
            
            switch piece.type {
            case .pawn:
                let body = SCNCylinder(radius: 0.22, height: 0.6)
                body.firstMaterial?.diffuse.contents = color
                let bodyNode = SCNNode(geometry: body)
                bodyNode.position.y = 0.3
                group.addChildNode(bodyNode)
                
                let head = SCNSphere(radius: 0.115)
                head.firstMaterial?.diffuse.contents = color
                let headNode = SCNNode(geometry: head)
                headNode.position.y = 0.68
                group.addChildNode(headNode)
                
            case .rook:
                let body = SCNCylinder(radius: 0.2, height: 0.8)
                body.firstMaterial?.diffuse.contents = color
                let bodyNode = SCNNode(geometry: body)
                bodyNode.position.y = 0.4
                group.addChildNode(bodyNode)
                
            case .knight:
                let body = SCNCylinder(radius: 0.18, height: 0.7)
                body.firstMaterial?.diffuse.contents = color
                let bodyNode = SCNNode(geometry: body)
                bodyNode.position.y = 0.35
                group.addChildNode(bodyNode)
                
                let head = SCNBox(width: 0.15, height: 0.25, length: 0.2, chamferRadius: 0)
                head.firstMaterial?.diffuse.contents = color
                let headNode = SCNNode(geometry: head)
                headNode.position = SCNVector3(0, 0.75, 0.05)
                group.addChildNode(headNode)
                
            case .bishop:
                let body = SCNCylinder(radius: 0.16, height: 0.85)
                body.firstMaterial?.diffuse.contents = color
                let bodyNode = SCNNode(geometry: body)
                bodyNode.position.y = 0.425
                group.addChildNode(bodyNode)
                
            case .queen:
                let body = SCNCylinder(radius: 0.19, height: 0.9)
                body.firstMaterial?.diffuse.contents = color
                let bodyNode = SCNNode(geometry: body)
                bodyNode.position.y = 0.45
                group.addChildNode(bodyNode)
                
            case .king:
                let body = SCNCylinder(radius: 0.2, height: 0.9)
                body.firstMaterial?.diffuse.contents = color
                let bodyNode = SCNNode(geometry: body)
                bodyNode.position.y = 0.45
                group.addChildNode(bodyNode)
                
                let cv = SCNBox(width: 0.04, height: 0.24, length: 0.04, chamferRadius: 0)
                cv.firstMaterial?.diffuse.contents = color
                let cvNode = SCNNode(geometry: cv)
                cvNode.position.y = 1.02
                group.addChildNode(cvNode)
                
                let ch = SCNBox(width: 0.17, height: 0.04, length: 0.04, chamferRadius: 0)
                ch.firstMaterial?.diffuse.contents = color
                let chNode = SCNNode(geometry: ch)
                chNode.position.y = 1.08
                group.addChildNode(chNode)
            }
            
            group.scale = SCNVector3(0.76, 0.76, 0.76)
            return group
        }
    }
}
