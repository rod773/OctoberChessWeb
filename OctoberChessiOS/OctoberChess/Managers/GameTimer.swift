import Foundation

struct TimeControl {
    let label: String
    let initialTime: Int  // seconds
    let increment: Int    // seconds
}

enum TimeControls {
    static let all: [TimeControl] = [
        TimeControl(label: "1+0 Bullet",   initialTime: 60,   increment: 0),
        TimeControl(label: "2+1 Blitz",    initialTime: 120,  increment: 1),
        TimeControl(label: "3+0 Blitz",    initialTime: 180,  increment: 0),
        TimeControl(label: "5+0 Rapid",    initialTime: 300,  increment: 0),
        TimeControl(label: "5+3 Rapid",    initialTime: 300,  increment: 3),
        TimeControl(label: "10+0 Rapid",   initialTime: 600,  increment: 0),
        TimeControl(label: "15+10 Classical", initialTime: 900, increment: 10),
        TimeControl(label: "60+5 Classical",  initialTime: 3600, increment: 5),
        TimeControl(label: "No Clock",     initialTime: 0,    increment: 0),
    ]
    
    static let defaultIndex = 3
}

final class GameTimer: ObservableObject {
    @Published var whiteTime: Int = 300
    @Published var blackTime: Int = 300
    @Published var isTimerRunning = false
    @Published var timerExpiredSide: String? = nil
    
    private var timer: Timer?
    private var timeControlIndex: Int = TimeControls.defaultIndex
    
    var timeControl: TimeControl {
        TimeControls.all[timeControlIndex]
    }
    
    var isNoClock: Bool {
        timeControl.initialTime == 0
    }
    
    func setTimeControl(_ index: Int) {
        timeControlIndex = index
        resetTimer()
    }
    
    func getTimeControlIndex() -> Int { timeControlIndex }
    
    func resetTimer() {
        stopTimer()
        let tc = timeControl
        whiteTime = tc.initialTime
        blackTime = tc.initialTime
        timerExpiredSide = nil
        isTimerRunning = false
    }
    
    func startTimer(side: String) {
        guard !isNoClock, timerExpiredSide == nil else { return }
        isTimerRunning = true
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            self?.tick()
        }
    }
    
    func stopTimer() {
        timer?.invalidate()
        timer = nil
        isTimerRunning = false
    }
    
    func switchTurn(to side: String) {
        guard !isNoClock, timerExpiredSide == nil else { return }
        let tc = timeControl
        if side == "white" {
            whiteTime += tc.increment
        } else {
            blackTime += tc.increment
        }
        isTimerRunning = true
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            self?.tick()
        }
    }
    
    private func tick() {
        guard timerExpiredSide == nil else { return }
        
        // Determine active side based on which timer should be counting
        // This is simplified - in production you'd track active side
        if isTimerRunning {
            // We need to know whose turn it is - this will be managed by the game manager
            // For now, decrement based on a flag
        }
    }
    
    func tickForSide(_ side: String) {
        guard timerExpiredSide == nil else { return }
        if side == "white" {
            whiteTime -= 1
            if whiteTime <= 0 {
                whiteTime = 0
                timerExpiredSide = "white"
                stopTimer()
            }
        } else {
            blackTime -= 1
            if blackTime <= 0 {
                blackTime = 0
                timerExpiredSide = "black"
                stopTimer()
            }
        }
    }
    
    func formatTime(_ seconds: Int) -> String {
        let m = seconds / 60
        let s = seconds % 60
        return String(format: "%d:%02d", m, s)
    }
    
    func isWarning(side: String) -> Bool {
        let time = side == "white" ? whiteTime : blackTime
        return time <= 30 && time > 10
    }
    
    func isCritical(side: String) -> Bool {
        let time = side == "white" ? whiteTime : blackTime
        return time <= 10 && time > 0
    }
}
