import SwiftUI

struct WinMessageView: View {
    let isTimeout: Bool
    let isDraw: Bool
    let loser: String?
    let newlyUnlocked: [String]
    let onDismiss: () -> Void
    
    var body: some View {
        ZStack {
            Color.black.opacity(0.7)
                .ignoresSafeArea()
                .onTapGesture { onDismiss() }
            
            VStack(spacing: 0) {
                // Glow
                RoundedRectangle(cornerRadius: 24)
                    .fill(glowColor.opacity(0.15))
                    .frame(width: 320, height: 280)
                    .blur(radius: 30)
                    .overlay(
                        RoundedRectangle(cornerRadius: 24)
                            .stroke(glowColor.opacity(0.5), lineWidth: 2)
                    )
                
                VStack(spacing: 16) {
                    // Icon
                    Image(systemName: iconName)
                        .font(.system(size: 64))
                        .foregroundColor(iconColor)
                        .shadow(color: glowColor.opacity(0.5), radius: 20)
                    
                    // Title
                    Text(titleText)
                        .font(.system(size: 36, weight: .bold))
                        .foregroundColor(iconColor)
                        .shadow(color: glowColor.opacity(0.5), radius: 15)
                    
                    // Subtitle
                    Text(subtitleText)
                        .font(.system(size: 18, weight: .medium))
                        .foregroundColor(iconColor.opacity(0.8))
                    
                    // Reward unlocks
                    if !newlyUnlocked.isEmpty {
                        VStack(spacing: 8) {
                            ForEach(newlyUnlocked, id: \.self) { id in
                                if let reward = RewardManager.allRewards.first(where: { $0.id == id }) {
                                    HStack {
                                        Image(systemName: "gift.fill")
                                            .foregroundColor(.green)
                                        Text("Unlocked: \(reward.name)")
                                            .font(.system(size: 14, weight: .medium))
                                            .foregroundColor(.green)
                                        Image(systemName: "sparkles")
                                            .foregroundColor(.yellow)
                                    }
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 8)
                                    .background(Color.green.opacity(0.1))
                                    .cornerRadius(8)
                                }
                            }
                        }
                    }
                    
                    // Dismiss button
                    Button(action: onDismiss) {
                        Text(newlyUnlocked.isEmpty ? "Close" : "Claim Rewards")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundColor(buttonTextColor)
                            .padding(.horizontal, 24)
                            .padding(.vertical, 10)
                            .background(buttonBgColor.opacity(0.2))
                            .overlay(
                                RoundedRectangle(cornerRadius: 8)
                                    .stroke(buttonTextColor.opacity(0.3), lineWidth: 1)
                            )
                    }
                    .padding(.top, 8)
                }
                .frame(width: 320, height: 280)
                .background(
                    RoundedRectangle(cornerRadius: 24)
                        .fill(cardGradient)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 24)
                        .stroke(glowColor.opacity(0.5), lineWidth: 2)
                )
            }
        }
        .transition(.scale.combined(with: .opacity))
        .animation(.spring(response: 0.5, dampingFraction: 0.7), value: true)
    }
    
    // MARK: - Computed
    
    private var glowColor: Color {
        if isTimeout { return .red }
        if isDraw { return .gray }
        return .green
    }
    
    private var iconName: String {
        if isTimeout { return "timer" }
        if isDraw { return "minus.circle" }
        return "trophy.fill"
    }
    
    private var iconColor: Color {
        if isTimeout { return .red }
        if isDraw { return .gray }
        return .green
    }
    
    private var titleText: String {
        if isTimeout { return "Time's Up!" }
        if isDraw { return "Draw Game" }
        return "Congratulations!"
    }
    
    private var subtitleText: String {
        if isTimeout {
            return "\(loser == "white" ? "White" : "Black") ran out of time!"
        }
        if isDraw { return "The game ended in a draw." }
        return "You win by checkmate!"
    }
    
    private var buttonTextColor: Color {
        if isTimeout { return .red }
        if isDraw { return .gray }
        return .green
    }
    
    private var buttonBgColor: Color {
        if isTimeout { return .red }
        if isDraw { return .gray }
        return .green
    }
    
    private var cardGradient: LinearGradient {
        if isTimeout {
            return LinearGradient(colors: [Color(red: 0.1, green: 0.04, blue: 0.04), Color(red: 0.16, green: 0.06, blue: 0.06)], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
        if isDraw {
            return LinearGradient(colors: [Color(red: 0.07, green: 0.07, blue: 0.09), Color(red: 0.1, green: 0.11, blue: 0.14)], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
        return LinearGradient(colors: [Color(red: 0.06, green: 0.1, blue: 0.04), Color(red: 0.1, green: 0.16, blue: 0.06)], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}
