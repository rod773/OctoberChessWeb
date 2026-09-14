import Foundation
import AVFoundation

final class SoundManager {
    static let shared = SoundManager()
    private var movePlayer: AVAudioPlayer?
    
    private init() {
        setupAudioSession()
    }
    
    private func setupAudioSession() {
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
            try AVAudioSession.sharedInstance().setActive(true)
        } catch {
            print("[Sound] Failed to setup audio session: \(error)")
        }
    }
    
    func playMoveSound() {
        if let url = Bundle.main.url(forResource: "move", withExtension: "mp3") {
            do {
                movePlayer = try AVAudioPlayer(contentsOf: url)
                movePlayer?.play()
                return
            } catch {}
        }
        // Fallback: system sound
        AudioServicesPlaySystemSound(1104)
    }
    
    func playCheckSound() {
        AudioServicesPlaySystemSound(1057)
    }
    
    func playGameOverSound() {
        AudioServicesPlaySystemSound(1025)
    }
}
