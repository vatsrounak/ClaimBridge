import SwiftUI
#if os(iOS)
import ClaimBridgeCore
#endif

@main
struct ClaimBridgeApp: App {
    init() {
        FirebaseSyncService.configure()
    }

    var body: some Scene {
        WindowGroup {
            AdjusterCaptureView()
                .preferredColorScheme(.dark)
        }
    }
}
