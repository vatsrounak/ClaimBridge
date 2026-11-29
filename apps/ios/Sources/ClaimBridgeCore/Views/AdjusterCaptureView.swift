import SwiftUI

public struct AdjusterCaptureView: View {
    @StateObject private var speechRecognizer = OfflineSpeechRecognizer()
    @StateObject private var networkMonitor = NetworkConnectivityMonitor()
    @State private var noteText: String = ""
    @State private var activeAirlockResult: AirlockResult? = nil
    @State private var activeDamageTicket: FieldDamageTicket? = nil
    @State private var showingReviewSheet: Bool = false
    @State private var claims: [Claim] = []
    @State private var latestProvenance: AiProvenance? = nil
    @State private var currentUid: String = "local_unauthenticated_device"
    @State private var errorMessage: String? = nil

    private let presetScenarios: [(title: String, note: String)] = [
        ("Hail Storm Roof", "Met with homeowner John Doe at 1042 Maple Drive, Denver CO 80203. Policy HO3-847291. Found heavy impact damage on south roof slope with multiple punctured shingles. Drywall ceiling in master bedroom sagging with active water drip. Contact phone (303) 555-0199."),
        ("Frozen Pipe Burst", "Inspected residence of Sarah Jenkins at 512 Birch Lane, Minneapolis MN 55401 under policy HO3-492810. Supply line in second floor bathroom burst during freeze. Hardwood flooring in hallway cupping. Email sjenkins@example.com."),
        ("Windstorm Cladding", "Site inspection for Robert Chen located at 893 Elm Court, Austin TX 78701. Policy identifier HO3-319024. High winds fractured exterior siding and wall framing. Mobile 512-555-0144.")
    ]

    public init() {}

    public var body: some View {
        NavigationView {
            ScrollView {
                VStack(spacing: 16) {
                    // Real Network Connectivity Banner (NWPathMonitor)
                    HStack {
                        Image(systemName: networkMonitor.isOnline ? "antenna.radiowaves.left.and.right" : "airplane")
                            .foregroundColor(networkMonitor.isOnline ? .green : .orange)
                        Text(networkMonitor.isOnline ? "Online: Firestore Sync Ready" : "Offline / Dead Zone: Local Disk Queue Active")
                            .font(.caption)
                            .fontWeight(.semibold)
                            .foregroundColor(.white)
                        Spacer()
                    }
                    .padding(10)
                    .background(networkMonitor.isOnline ? Color.green.opacity(0.15) : Color.orange.opacity(0.15))
                    .cornerRadius(8)

                    if let errorMessage = errorMessage {
                        HStack(spacing: 8) {
                            Image(systemName: "exclamationmark.shield.fill")
                                .foregroundColor(.red)
                            Text(errorMessage)
                                .font(.caption)
                                .foregroundColor(.red)
                            Spacer()
                        }
                        .padding(10)
                        .background(Color.red.opacity(0.12))
                        .cornerRadius(8)
                    }

                    // Preset Scenario Buttons
                    VStack(alignment: .leading, spacing: 6) {
                        Text("QUICK FIELD PRESETS")
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundColor(.gray)

                        HStack(spacing: 8) {
                            ForEach(presetScenarios, id: \.title) { scenario in
                                Button(action: { noteText = scenario.note }) {
                                    Text(scenario.title)
                                        .font(.caption2)
                                        .fontWeight(.semibold)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(Color.blue.opacity(0.2))
                                        .foregroundColor(.white)
                                        .cornerRadius(6)
                                }
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)

                    // Observation Input Box
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text("FIELD OBSERVATION NOTE")
                                .font(.system(size: 10, weight: .bold, design: .monospaced))
                                .foregroundColor(.gray)
                            Spacer()
                            Button(action: toggleRecording) {
                                HStack(spacing: 4) {
                                    Image(systemName: speechRecognizer.isRecording ? "stop.circle.fill" : "mic.fill")
                                    Text(speechRecognizer.isRecording ? "Recording (On-Device)..." : "Dictate")
                                }
                                .font(.caption2)
                                .fontWeight(.bold)
                                .foregroundColor(speechRecognizer.isRecording ? .red : .cyan)
                            }
                        }

                        TextEditor(text: $noteText)
                            .frame(height: 110)
                            .padding(8)
                            .background(Color.black.opacity(0.4))
                            .cornerRadius(8)
                            .foregroundColor(.white)
                            .overlay(
                                RoundedRectangle(cornerRadius: 8)
                                    .stroke(Color.gray.opacity(0.2), lineWidth: 1)
                            )
                    }

                    // Process Button
                    Button(action: runLocalAirlock) {
                        HStack {
                            Image(systemName: "lock.shield.fill")
                            Text("Run On-Device Airlock & Triage")
                        }
                        .font(.subheadline)
                        .fontWeight(.bold)
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(!noteText.isEmpty ? Color.blue : Color.gray.opacity(0.3))
                        .cornerRadius(8)
                    }
                    .disabled(noteText.isEmpty)

                    // Damage Ticket View (if generated)
                    if let ticket = activeDamageTicket {
                        DamageTicketView(ticket: ticket)
                    }

                    // Telemetry HUD
                    TelemetryHUDView(
                        provenance: latestProvenance,
                        shieldedCount: activeAirlockResult?.piiMap.count ?? 0
                    )

                    // Recent Offline Queue
                    if !claims.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("LOCAL CLAIMS QUEUE (\(claims.count))")
                                .font(.system(size: 10, weight: .bold, design: .monospaced))
                                .foregroundColor(.gray)

                            ForEach(claims) { claim in
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(claim.claimId)
                                            .font(.caption)
                                            .fontWeight(.bold)
                                            .foregroundColor(.white)
                                        Text(claim.sanitizedNote)
                                            .font(.caption2)
                                            .foregroundColor(.gray)
                                            .lineLimit(1)
                                    }
                                    Spacer()
                                    Text(claim.status.displayName)
                                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                                        .padding(.horizontal, 6)
                                        .padding(.vertical, 2)
                                        .background(Color.orange.opacity(0.2))
                                        .foregroundColor(.orange)
                                        .cornerRadius(4)
                                }
                                .padding(10)
                                .background(Color(red: 0.08, green: 0.10, blue: 0.14))
                                .cornerRadius(8)
                            }
                        }
                    }
                }
                .padding()
            }
            .background(Color(red: 0.05, green: 0.07, blue: 0.10).ignoresSafeArea())
            .navigationTitle("ClaimBridge Field")
            .onAppear {
                FirebaseSyncService.ensureAnonymousUid { uid in
                    if let uid = uid {
                        self.currentUid = uid
                    }
                }
            }
            .sheet(isPresented: $showingReviewSheet) {
                if let res = activeAirlockResult {
                    AirlockReviewSheet(
                        rawNote: noteText,
                        airlockResult: res,
                        onConfirm: {
                            commitClaim(res)
                            showingReviewSheet = false
                        },
                        onCancel: {
                            showingReviewSheet = false
                        }
                    )
                }
            }
        }
    }

    private func toggleRecording() {
        if speechRecognizer.isRecording {
            speechRecognizer.stopRecording()
            if !speechRecognizer.transcript.isEmpty {
                noteText = speechRecognizer.transcript
            }
        } else {
            speechRecognizer.requestAuthorization { granted in
                if granted {
                    try? speechRecognizer.startRecording()
                }
            }
        }
    }

    private func runLocalAirlock() {
        guard !noteText.isEmpty else { return }
        errorMessage = nil
        do {
            let airlockRes = try AppleAirlockService.executeAirlock(rawNote: noteText)
            let ticket = FieldTriageService.triageClaim(sanitizedNote: airlockRes.redactedText)
            self.activeAirlockResult = airlockRes
            self.activeDamageTicket = ticket
            self.latestProvenance = airlockRes.provenance
            self.showingReviewSheet = true
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    private func commitClaim(_ res: AirlockResult) {
        errorMessage = nil
        let newClaimId = "clm_ios_\(Int(Date().timeIntervalSince1970))"
        let nowIso = ISO8601DateFormatter().string(from: Date())
        let claim = Claim(
            claimId: newClaimId,
            workspaceId: FirebaseWorkspaceConfig.defaultWorkspaceId,
            createdByUid: currentUid,
            sourcePlatform: "ios",
            createdAt: nowIso,
            updatedAt: nowIso,
            status: networkMonitor.isOnline ? .synced : .triagedOffline,
            sanitizedNote: res.redactedText,
            airlockVerified: true,
            requiresManualReview: false,
            encryptedPiiVault: res.vault,
            fieldTriage: activeDamageTicket
        )

        do {
            try FirebaseSyncService.queueClaimForSync(claim)
            claims.insert(claim, at: 0)
            noteText = ""
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }
}
