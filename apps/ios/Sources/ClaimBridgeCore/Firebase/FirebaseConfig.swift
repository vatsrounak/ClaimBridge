import Foundation
import Network
#if canImport(FirebaseCore)
import FirebaseCore
import FirebaseAppCheck
#endif
#if canImport(FirebaseAuth)
import FirebaseAuth
#endif
#if canImport(FirebaseFirestore)
import FirebaseFirestore
#endif

#if DEBUG && targetEnvironment(simulator) && canImport(FirebaseAppCheck)
private final class EmulatorAppCheckFactory: NSObject, AppCheckProviderFactory {
    func createProvider(with app: FirebaseApp) -> (any AppCheckProvider)? { nil }
}
#endif

public struct FirebaseWorkspaceConfig {
    public static let defaultWorkspaceId = "demo-storm-nov2026"

    public static func claimsCollectionPath(workspaceId: String = defaultWorkspaceId) -> String {
        return "workspaces/\(workspaceId)/claims"
    }

    public static func claimDocumentPath(claimId: String, workspaceId: String = defaultWorkspaceId) -> String {
        return "workspaces/\(workspaceId)/claims/\(claimId)"
    }

    public static func telemetryCollectionPath(workspaceId: String = defaultWorkspaceId) -> String {
        return "workspaces/\(workspaceId)/telemetry"
    }
}

/// Observes real device network reachability via Apple's Network framework (`NWPathMonitor`).
public final class NetworkConnectivityMonitor: ObservableObject {
    @Published public private(set) var isOnline: Bool = false

    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "dev.claimbridge.network.monitor")

    public init() {
        monitor.pathUpdateHandler = { [weak self] path in
            DispatchQueue.main.async {
                self?.isOnline = (path.status == .satisfied)
            }
        }
        monitor.start(queue: queue)
    }

    deinit {
        monitor.cancel()
    }
}

/// Keeps reviewed claims available across cold starts, including before authentication.
enum ClaimOutbox {
    private static func fileURL() throws -> URL {
        let directory = try FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
        ).appendingPathComponent("ClaimBridge", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let filename = FirebaseSyncService.usesLocalEmulators ? "emulator-claims.json" : "claims.json"
        return directory.appendingPathComponent(filename)
    }

    static func load() throws -> [Claim] {
        let file = try fileURL()
        guard FileManager.default.fileExists(atPath: file.path) else { return [] }
        return try JSONDecoder().decode([Claim].self, from: Data(contentsOf: file))
    }

    static func save(_ claims: [Claim]) throws {
        try JSONEncoder().encode(claims).write(to: fileURL(), options: .atomic)
    }
}

public enum FirebaseSyncService {
    static var usesLocalEmulators: Bool {
        #if DEBUG && targetEnvironment(simulator)
        ProcessInfo.processInfo.arguments.contains("--firebase-emulators")
        #else
        false
        #endif
    }

    public static var isConfigured: Bool {
        #if canImport(FirebaseCore)
        FirebaseApp.app() != nil
        #else
        false
        #endif
    }

    public static func configure() {
        #if canImport(FirebaseCore)
        guard FirebaseApp.app() == nil else { return }
        if usesLocalEmulators {
            #if DEBUG && targetEnvironment(simulator)
            AppCheck.setAppCheckProviderFactory(EmulatorAppCheckFactory())
            #endif
            let options = FirebaseOptions(googleAppID: "1:1234567890:ios:0000000000000000", gcmSenderID: "1234567890")
            options.projectID = "demo-claimbridge"
            // Firebase Installations validates the format even for a demo project.
            options.apiKey = "A" + String(repeating: "0", count: 38)
            FirebaseApp.configure(options: options)
            Auth.auth().useEmulator(withHost: "127.0.0.1", port: 9099)
        } else {
            guard let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
                  let options = FirebaseOptions(contentsOfFile: path) else { return }
            #if DEBUG
            AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
            #else
            AppCheck.setAppCheckProviderFactory(DeviceCheckProviderFactory())
            #endif
            FirebaseApp.configure(options: options)
        }

        let db = Firestore.firestore()
        let settings = db.settings
        if usesLocalEmulators {
            settings.host = "127.0.0.1:8080"
            settings.isSSLEnabled = false
        }
        // The outbox owns pending writes and retries across launches.
        settings.cacheSettings = MemoryCacheSettings()
        db.settings = settings
        #endif
    }

    static func authenticatedUid() async throws -> String {
        #if canImport(FirebaseAuth)
        if let uid = Auth.auth().currentUser?.uid { return uid }
        return try await Auth.auth().signInAnonymously().user.uid
        #else
        throw CocoaError(.featureUnsupported)
        #endif
    }

    static func validate(_ claim: Claim) throws {
        try HybridPolicyRouter.assertSafeForCloudDispatch(
            text: claim.sanitizedNote,
            vaultExists: !claim.encryptedPiiVault.ciphertextB64.isEmpty,
            airlockVerified: claim.airlockVerified
        )
    }

    /// Waits for Firestore acknowledgement. A previously acknowledged write is safe to retry.
    static func sync(_ claim: Claim) async throws {
        try validate(claim)
        #if canImport(FirebaseFirestore)
        let db = Firestore.firestore()
        let document = db.document(FirebaseWorkspaceConfig.claimDocumentPath(
            claimId: claim.claimId, workspaceId: claim.workspaceId
        ))
        let data = try JSONEncoder().encode(claim)
        guard let fields = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw CocoaError(.coderInvalidValue)
        }
        _ = try await db.runTransaction { transaction, errorPointer in
            do {
                if try !transaction.getDocument(document).exists {
                    transaction.setData(fields, forDocument: document)
                }
            } catch {
                errorPointer?.pointee = error as NSError
            }
            return nil
        }
        #else
        throw CocoaError(.featureUnsupported)
        #endif
    }
}
