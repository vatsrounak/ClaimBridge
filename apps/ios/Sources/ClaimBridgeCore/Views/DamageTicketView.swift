import SwiftUI

public struct DamageTicketView: View {
    public let ticket: FieldDamageTicket

    public init(ticket: FieldDamageTicket) {
        self.ticket = ticket
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // Header
            HStack {
                Text(ticket.perilCategory.displayName)
                    .font(.headline)
                    .foregroundColor(.white)
                Spacer()
                Text(ticket.severity.displayName)
                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(severityColor.opacity(0.2))
                    .foregroundColor(severityColor)
                    .cornerRadius(6)
            }

            HStack {
                Label("Mitigation Window:", systemImage: "clock")
                    .font(.caption)
                    .foregroundColor(.gray)
                Text("\(ticket.estimatedUrgencyHours) Hours")
                    .font(.caption)
                    .fontWeight(.bold)
                    .foregroundColor(.white)
            }

            // Missing-Evidence Nudges (Adjuster Guidance)
            if !ticket.missingEvidenceNudges.isEmpty {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Image(systemName: "lightbulb.fill")
                            .foregroundColor(.orange)
                            .font(.caption)
                        Text("On-Device Field Guidance:")
                            .font(.caption)
                            .fontWeight(.bold)
                            .foregroundColor(.orange)
                    }
                    ForEach(ticket.missingEvidenceNudges, id: \.self) { nudge in
                        HStack(alignment: .top, spacing: 6) {
                            Text("•").foregroundColor(.orange)
                            Text(nudge)
                                .font(.caption)
                                .foregroundColor(Color(red: 0.95, green: 0.85, blue: 0.70))
                        }
                    }
                }
                .padding(10)
                .background(Color.orange.opacity(0.12))
                .cornerRadius(8)
                .overlay(
                    RoundedRectangle(cornerRadius: 8)
                        .stroke(Color.orange.opacity(0.3), lineWidth: 1)
                )
            }

            // Affected Assemblies
            VStack(alignment: .leading, spacing: 8) {
                Text("AFFECTED STRUCTURES")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .foregroundColor(.gray)

                ForEach(ticket.affectedAreas, id: \.observation) { area in
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            Text(area.room)
                                .font(.subheadline)
                                .fontWeight(.semibold)
                                .foregroundColor(.white)
                            Spacer()
                            Text(area.element)
                                .font(.caption2)
                                .foregroundColor(.gray)
                        }
                        Text(area.observation)
                            .font(.caption)
                            .foregroundColor(.gray)
                    }
                    .padding(8)
                    .background(Color.black.opacity(0.3))
                    .cornerRadius(6)
                }
            }
        }
        .padding(14)
        .background(Color(red: 0.08, green: 0.10, blue: 0.14))
        .cornerRadius(12)
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(Color.gray.opacity(0.2), lineWidth: 1)
        )
    }

    private var severityColor: Color {
        switch ticket.severity {
        case .critical: return .red
        case .high: return .orange
        case .moderate: return .blue
        case .low: return .gray
        }
    }
}
