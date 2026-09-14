import SwiftUI

struct MoveListView: View {
    let moves: [String]
    
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Image(systemName: "book.fill")
                    .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                Text("Moves (\(moves.count))")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                    .textCase(.uppercase)
                    .tracking(1)
            }
            
            if moves.isEmpty {
                Text("No moves yet")
                    .font(.system(size: 13))
                    .foregroundColor(Color(red: 0.353, green: 0.29, blue: 0.165))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 24)
            } else {
                ScrollView {
                    LazyVGrid(columns: [
                        GridItem(.fixed(30), alignment: .trailing),
                        GridItem(.flexible(), alignment: .leading),
                        GridItem(.flexible(), alignment: .leading)
                    ], alignment: .leading, spacing: 4) {
                        ForEach(0..<movePairs.count, id: \.self) { i in
                            Text("\(i + 1).")
                                .font(.system(size: 12, design: .monospaced))
                                .foregroundColor(Color(red: 0.228, green: 0.196, blue: 0.125))
                            
                            Text(movePairs[i].0)
                                .font(.system(size: 12, design: .monospaced))
                                .foregroundColor(Color(red: 0.788, green: 0.659, blue: 0.298))
                            
                            Text(movePairs[i].1 ?? "")
                                .font(.system(size: 12, design: .monospaced))
                                .foregroundColor(Color(red: 0.478, green: 0.416, blue: 0.251))
                        }
                    }
                }
                .frame(maxHeight: 200)
            }
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 12)
                .fill(Color(red: 0.067, green: 0.067, blue: 0.063))
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .stroke(Color(red: 0.122, green: 0.11, blue: 0.082), lineWidth: 1)
                )
        )
    }
    
    private var movePairs: [(String, String?)] {
        var pairs: [(String, String?)] = []
        for i in stride(from: 0, to: moves.count, by: 2) {
            let white = moves[i]
            let black = i + 1 < moves.count ? moves[i + 1] : nil
            pairs.append((white, black))
        }
        return pairs
    }
}
