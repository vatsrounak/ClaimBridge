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
    @State private var errorMessage: String? = nil
    @State private var syncError: String?
    @State private var isSyncing = false
    @State private var isRunningAirlock = false
    @State private var queueLoaded = false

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
                        Text(connectionStatus)
                            .font(.caption)
                            .fontWeight(.semibold)
                            .foregroundColor(.white)
                        Spacer()
                        if syncError != nil {
                            Button("Retry Sync") { Task { await syncPendingClaims() } }
                                .font(.caption)
                                .disabled(isSyncing || !networkMonitor.isOnline)
                        }
                    }
                    .padding(10)
                    .background(networkMonitor.isOnline ? Color.green.opacity(0.15) : Color.orange.opacity(0.15))
                    .cornerRadius(8)

                    if let syncError {
                        Text(syncError)
                            .font(.caption)
                            .foregroundColor(.orange)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }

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
                        .disabled(isRunningAirlock)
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
                            .disabled(isRunningAirlock)
                        }

                        TextEditor(text: $noteText)
                            .accessibilityLabel("Field observation note")
                            .frame(height: 110)
                            .padding(8)
                            .background(Color.black.opacity(0.4))
                            .cornerRadius(8)
                            .foregroundColor(.white)
                            .overlay(
                                RoundedRectangle(cornerRadius: 8)
                                    .stroke(Color.gray.opacity(0.2), lineWidth: 1)
                            )
                            .disabled(isRunningAirlock)
                    }

                    // Process Button
                    Button(action: { Task { await runLocalAirlock() } }) {
                        HStack {
                            Image(systemName: "lock.shield.fill")
                            Text(isRunningAirlock ? "Reviewing on this device…" : "Run On-Device Airlock & Triage")
                        }
                        .font(.subheadline)
                        .fontWeight(.bold)
                        .foregroundColor(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(!noteText.isEmpty ? Color.blue : Color.gray.opacity(0.3))
                        .cornerRadius(8)
                    }
                    .disabled(noteText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isRunningAirlock || speechRecognizer.isRecording)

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
            .task {
                guard !queueLoaded else { return }
                do {
                    claims = try ClaimOutbox.load()
                    queueLoaded = true
                    await syncPendingClaims()
                } catch {
                    errorMessage = "The local claim queue could not be opened."
                }
            }
            .onReceive(networkMonitor.$isOnline) { online in
                if online { Task { await syncPendingClaims() } }
            }
            .sheet(isPresented: $showingReviewSheet) {
                if let res = activeAirlockResult {
                    AirlockReviewSheet(
                        airlockResult: res,
                        canQueue: isSyntheticPreset && queueLoaded,
                        queueError: errorMessage,
                        onConfirm: {
                            if commitClaim(res) { showingReviewSheet = false }
                        },
                        onCancel: {
                            showingReviewSheet = false
                        }
                    )
                }
            }
        }
    }

    private var connectionStatus: String {
        guard FirebaseSyncService.isConfigured else { return "Local queue · Firebase unavailable" }
        guard networkMonitor.isOnline else { return "Offline · Local disk queue active" }
        if syncError != nil { return "Sync paused · Claims saved locally" }
        if isSyncing { return "Syncing queued claims…" }
        return FirebaseSyncService.usesLocalEmulators ? "Online · Local Firebase emulator" : "Online · Firebase configured"
    }

    private var isSyntheticPreset: Bool {
        presetScenarios.contains { $0.note == noteText }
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

    @MainActor
    private func runLocalAirlock() async {
        guard !noteText.isEmpty, !isRunningAirlock else { return }
        isRunningAirlock = true
        defer { isRunningAirlock = false }
        errorMessage = nil
        do {
            let passphrase = isSyntheticPreset ? "STORM-2026-VAULT" : UUID().uuidString
            let airlockRes = try await AppleAirlockService.executeAdaptiveAirlock(rawNote: noteText, passphrase: passphrase)
            let ticket = FieldTriageService.triageClaim(sanitizedNote: airlockRes.redactedText)
            self.activeAirlockResult = airlockRes
            self.activeDamageTicket = ticket
            self.latestProvenance = airlockRes.provenance
            self.showingReviewSheet = true
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    private func commitClaim(_ res: AirlockResult) -> Bool {
        guard isSyntheticPreset, queueLoaded else { return false }
        errorMessage = nil
        let newClaimId = "clm_ios_\(UUID().uuidString.prefix(12).lowercased())"
        let nowIso = ISO8601DateFormatter().string(from: Date())
        let claim = Claim(
            claimId: newClaimId,
            workspaceId: FirebaseWorkspaceConfig.defaultWorkspaceId,
            createdByUid: "",
            sourcePlatform: "ios",
            createdAt: nowIso,
            updatedAt: nowIso,
            status: .triagedOffline,
            sanitizedNote: res.redactedText,
            airlockVerified: true,
            requiresManualReview: false,
            encryptedPiiVault: res.vault,
            fieldTriage: activeDamageTicket
        )

        do {
            try FirebaseSyncService.validate(claim)
            let updated = [claim] + claims
            try ClaimOutbox.save(updated)
            claims = updated
            noteText = ""
            Task { await syncPendingClaims() }
            return true
        } catch {
            errorMessage = error.localizedDescription
            return false
        }
    }

    @MainActor
    private func syncPendingClaims() async {
        guard queueLoaded, FirebaseSyncService.isConfigured, networkMonitor.isOnline,
              !isSyncing, claims.contains(where: { $0.status == .triagedOffline }) else { return }
        isSyncing = true
        syncError = nil
        defer { isSyncing = false }

        do {
            let uid = try await FirebaseSyncService.authenticatedUid()
            while networkMonitor.isOnline,
                  var claim = claims.last(where: { $0.status == .triagedOffline }) {
                claim.createdByUid = uid
                claim.status = .synced
                claim.updatedAt = ISO8601DateFormatter().string(from: Date())
                try await FirebaseSyncService.sync(claim)
                let updated = claims.map { $0.id == claim.id ? claim : $0 }
                try ClaimOutbox.save(updated)
                claims = updated
            }
        } catch {
            syncError = "Firestore did not acknowledge the handoff. Your claims are saved on this device."
            if FirebaseSyncService.usesLocalEmulators {
                let failure = error as NSError
                syncError? += " (\(failure.domain) \(failure.code))"
            }
        }
    }
}
