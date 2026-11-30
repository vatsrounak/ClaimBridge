import SwiftUI

public struct TelemetryHUDView: View {
    public let provenance: AiProvenance?
    public let shieldedCount: Int

    public init(provenance: AiProvenance?, shieldedCount: Int = 0) {
        self.provenance = provenance
        self.shieldedCount = shieldedCount
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label("On-Device AI Observability", systemImage: "cpu")
                    .font(.caption)
                    .fontWeight(.bold)
                    .foregroundColor(.white)
                Spacer()
                Text(provenance?.inferenceSource.rawValue ?? "IDLE")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .padding(.horizontal, 6)
                    .padding(.vertical, 2)
                    .background(sourceColor.opacity(0.2))
                    .foregroundColor(sourceColor)
                    .cornerRadius(4)
            }

            Divider().background(Color.gray.opacity(0.3))

            HStack {
                VStack(alignment: .leading) {
                    Text("MODEL")
                        .font(.system(size: 9, weight: .medium, design: .monospaced))
                        .foregroundColor(.gray)
                    Text(provenance?.modelLabel ?? "No inference executed yet")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(.white)
                }
                Spacer()
                VStack(alignment: .trailing) {
                    Text("LATENCY")
                        .font(.system(size: 9, weight: .medium, design: .monospaced))
                        .foregroundColor(.gray)
                    Text(provenance.map { "\($0.latencyMs) ms" } ?? "—")
                        .font(.system(size: 11, weight: .semibold, design: .monospaced))
                        .foregroundColor(.white)
                }
            }

            HStack {
                VStack(alignment: .leading) {
                    Text("AI INPUT TO CLOUD")
                        .font(.system(size: 9, weight: .medium, design: .monospaced))
                        .foregroundColor(.gray)
                    Text(provenance.map { "\($0.bytesSentToCloud) B to Cloud" } ?? "—")
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                        .foregroundColor(payloadColor)
                }
                Spacer()
                VStack(alignment: .trailing) {
                    Text("SHIELDED PII")
                        .font(.system(size: 9, weight: .medium, design: .monospaced))
                        .foregroundColor(.gray)
                    Text("\(shieldedCount) tokens")
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                        .foregroundColor(.cyan)
                }
            }
        }
        .padding(12)
        .background(Color(red: 0.08, green: 0.10, blue: 0.14))
        .cornerRadius(10)
        .overlay(
            RoundedRectangle(cornerRadius: 10)
                .stroke(Color.gray.opacity(0.2), lineWidth: 1)
        )
    }

    private var sourceColor: Color {
        switch provenance?.inferenceSource {
        case .onDevice: return .green
        case .localDeterministicFallback: return .cyan
        case .inCloud: return .blue
        case .none: return .gray
        }
    }

    private var payloadColor: Color {
        guard let bytes = provenance?.bytesSentToCloud else { return .gray }
        return bytes == 0 ? .green : .blue
    }
}
