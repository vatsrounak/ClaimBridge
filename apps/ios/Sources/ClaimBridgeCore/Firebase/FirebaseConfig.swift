import Foundation
import Network
#if canImport(FirebaseAuth)
import FirebaseAuth
#endif
#if canImport(FirebaseFirestore)
import FirebaseFirestore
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

/// Manages anonymous authentication, Firestore persistent offline disk cache, and fail-closed claim persistence.
public enum FirebaseSyncService {
    public static func configureOfflineFirestore() {
        #if canImport(FirebaseFirestore)
        let db = Firestore.firestore()
        let settings = db.settings
        settings.cacheSettings = PersistentCacheSettings()
        db.settings = settings
        #endif
    }

    public static func ensureAnonymousUid(completion: @escaping (String?) -> Void) {
        #if canImport(FirebaseAuth)
        if let existing = Auth.auth().currentUser?.uid {
            completion(existing)
            return
        }
        Auth.auth().signInAnonymously { result, _ in
            completion(result?.user.uid)
        }
        #else
        completion(nil)
        #endif
    }

    /// Validates fail-closed airlock invariants before writing a sanitized claim + encrypted vault
    /// to Firestore offline disk cache (auto-syncs on reconnect).
    public static func queueClaimForSync(_ claim: Claim) throws {
        try HybridPolicyRouter.assertSafeForCloudDispatch(
            text: claim.sanitizedNote,
            vaultExists: !claim.encryptedPiiVault.ciphertextB64.isEmpty,
            airlockVerified: claim.airlockVerified
        )

        #if canImport(FirebaseFirestore)
        let db = Firestore.firestore()
        let data = try JSONEncoder().encode(claim)
        if let jsonObject = try JSONSerialization.jsonObject(with: data) as? [String: Any] {
            db.document(FirebaseWorkspaceConfig.claimDocumentPath(claimId: claim.claimId, workspaceId: claim.workspaceId))
                .setData(jsonObject, merge: true)
        }
        #endif
    }
}
