import SwiftUI

struct TimerDisplayView: View {
    let whiteTime: Int
    let blackTime: Int
    let isTimerRunning: Bool
    let timerExpiredSide: String?
    let activeSide: String?
    let formatTime: (Int) -> String
    let isWarning: (String) -> Bool
    let isCritical: (String) -> Bool
    
    var body: some View {
        HStack(spacing: 16) {
            TimerBlock(side: "black", time: blackTime, isActive: activeSide == "black" && isTimerRunning,
                       expired: timerExpiredSide == "black", formatTime: formatTime,
                       isWarning: isWarning, isCritical: isCritical)
            
            TimerBlock(side: "white", time: whiteTime, isActive: activeSide == "white" && isTimerRunning,
                       expired: timerExpiredSide == "white", formatTime: formatTime,
                       isWarning: isWarning, isCritical: isCritical)
        }
    }
}

struct TimerBlock: View {
    let side: String
    let time: Int
    let isActive: Bool
    let expired: Bool
    let formatTime: (Int) -> String
    let isWarning: (String) -> Bool
    let isCritical: (String) -> Bool
    
    var body: some View {
        HStack(spacing: 10) {
            Circle()
                .fill(expandedColor)
                .frame(width: 10, height: 10)
                .overlay(
                    isActive ? Circle().stroke(Color.yellow.opacity(0.5).lineStyle(LineWidth: 2)).scaleEffect(1.5) : nil
                )
            
            Text(side == "white" ? "White" : "Black")
                .font(.system(size: 10, weight: .medium))
                .foregroundColor(side == "white" ? Color(red: 0.788, green: 0.659, blue: 0.298) : Color(red: 0.478, green: 0.416, blue: 0.251))
                .textCase(.uppercase)
                .tracking(1)
            
            Text(formatTime(time))
                .font(.system(size: 18, weight: .bold, design: .monospaced))
                .foregroundColor(textColor)
            
            if expired {
                Text("TIME")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(.red)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(
            RoundedRectangle(cornerRadius: 10)
                .fill(expired ? Color.red.opacity(0.15) : isActive ? Color(red: 0.1, green: 0.09, blue: 0.07) : Color(red: 0.07, green: 0.067, blue: 0.063))
                .overlay(
                    RoundedRectangle(cornerRadius: 10)
                        .stroke(expired ? Color.red.opacity(0.6) : isActive ? Color.yellow.opacity(0.3) : Color(red: 0.12, green: 0.11, blue: 0.08), lineWidth: 1)
                )
        )
    }
    
    private var expandedColor: Color {
        if expired { return .red }
        if isActive { return Color(red: 0.788, green: 0.659, blue: 0.298) }
        return Color(red: 0.228, green: 0.196, blue: 0.125)
    }
    
    private var textColor: Color {
        if expired { return .red }
        if isCritical(side) { return .red }
        if isWarning(side) { return .yellow }
        if isActive { return Color(red: 0.788, green: 0.659, blue: 0.298) }
        return Color(red: 0.478, green: 0.416, blue: 0.251)
    }
}
