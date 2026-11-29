import SwiftUI
#if canImport(FirebaseCore)
import FirebaseCore
#endif
#if canImport(FirebaseAppCheck)
import FirebaseAppCheck
#endif

@main
struct ClaimBridgeApp: App {
    init() {
        #if canImport(FirebaseAppCheck)
        #if DEBUG
        // Configure App Check Debug Provider Factory strictly before FirebaseApp.configure()
        AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
        #else
        AppCheck.setAppCheckProviderFactory(DeviceCheckProviderFactory())
        #endif
        #endif

        #if canImport(FirebaseCore)
        if FirebaseApp.app() == nil {
            FirebaseApp.configure()
        }
        #endif

        FirebaseSyncService.configureOfflineFirestore()
    }

    var body: some Scene {
        WindowGroup {
            AdjusterCaptureView()
        }
    }
}
