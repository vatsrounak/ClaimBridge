import SwiftUI

public struct AirlockReviewSheet: View {
    public let airlockResult: AirlockResult
    public let canQueue: Bool
    public let queueError: String?
    public let onConfirm: () -> Void
    public let onCancel: () -> Void

    @State private var hasConfirmedReview = false

    public init(
        airlockResult: AirlockResult,
        canQueue: Bool,
        queueError: String?,
        onConfirm: @escaping () -> Void,
        onCancel: @escaping () -> Void
    ) {
        self.airlockResult = airlockResult
        self.canQueue = canQueue
        self.queueError = queueError
        self.onConfirm = onConfirm
        self.onCancel = onCancel
    }

    public var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // Privacy Status Banner
                    HStack {
                        Image(systemName: "lock.shield.fill")
                            .foregroundColor(.green)
                            .font(.title3)
                        VStack(alignment: .leading) {
                            Text("Zero-Knowledge Privacy Airlock")
                                .font(.headline)
                                .foregroundColor(.white)
                            Text("\(airlockResult.provenance.modelLabel) · \(airlockResult.provenance.bytesSentToCloud) B AI payload to cloud")
                                .font(.caption)
                                .foregroundColor(.gray)
                        }
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.green.opacity(0.12))
                    .cornerRadius(8)

                    // Sanitized Text
                    VStack(alignment: .leading, spacing: 6) {
                        Text("PROPOSED REDACTION")
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundColor(.cyan)

                        Text(airlockResult.redactedText)
                            .font(.subheadline)
                            .foregroundColor(.white)
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.black.opacity(0.4))
                            .cornerRadius(8)
                    }

                    // Shielded Token Map
                    VStack(alignment: .leading, spacing: 6) {
                        Text("ENCRYPTED PII VAULT ENTITIES (\(airlockResult.piiMap.count))")
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundColor(.gray)

                        ForEach(airlockResult.entities, id: \.token) { entity in
                            HStack {
                                Text(entity.token)
                                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                                    .foregroundColor(.cyan)
                                Spacer()
                                Text(entity.originalValue)
                                    .font(.system(size: 11))
                                    .foregroundColor(.gray)
                            }
                            .padding(.vertical, 4)
                            .padding(.horizontal, 8)
                            .background(Color.gray.opacity(0.1))
                            .cornerRadius(4)
                        }
                    }

                    // Fail-Closed Confirmation
                    VStack(alignment: .leading, spacing: 8) {
                        if canQueue {
                            Button(action: { hasConfirmedReview.toggle() }) {
                                HStack(alignment: .top) {
                                    Image(systemName: hasConfirmedReview ? "checkmark.square.fill" : "square")
                                        .foregroundColor(hasConfirmedReview ? .green : .orange)
                                        .font(.title3)
                                    Text("I reviewed the redacted note and found no remaining homeowner PII.")
                                        .font(.caption)
                                        .foregroundColor(.white)
                                }
                            }
                        } else {
                            Text("Local preview. The shared demo queue accepts only the supplied synthetic presets.")
                                .font(.caption)
                                .foregroundColor(.orange)
                        }
                    }
                    .padding(12)
                    .background(Color.orange.opacity(0.1))
                    .cornerRadius(8)

                    if let queueError {
                        Text(queueError).font(.caption).foregroundColor(.red)
                    }

                    if canQueue {
                        Button(action: onConfirm) {
                            HStack {
                                Image(systemName: "arrow.up.circle.fill")
                                Text("Confirm & Queue Claim")
                            }
                            .font(.subheadline)
                            .fontWeight(.bold)
                            .foregroundColor(.white)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(hasConfirmedReview ? Color.blue : Color.gray.opacity(0.3))
                            .cornerRadius(8)
                        }
                        .disabled(!hasConfirmedReview)
                    }
                }
                .padding()
            }
            .background(Color(red: 0.05, green: 0.07, blue: 0.10).ignoresSafeArea())
            .navigationTitle("Airlock Review")
            #if os(iOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel", action: onCancel)
                        .foregroundColor(.gray)
                }
            }
        }
    }
}
