// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "ClaimBridgeCore",
    platforms: [
        .iOS(.v16),
        .macOS(.v13)
    ],
    products: [
        .library(
            name: "ClaimBridgeCore",
            targets: ["ClaimBridgeCore"]
        )
    ],
    dependencies: [
        // Pinned per Decision D-001 & Gate 1C Deliverable C1
        .package(url: "https://github.com/firebase/firebase-ios-sdk.git", exact: "12.19.0")
    ],
    targets: [
        .target(
            name: "ClaimBridgeCore",
            dependencies: [
                .product(name: "FirebaseCore", package: "firebase-ios-sdk"),
                .product(name: "FirebaseAuth", package: "firebase-ios-sdk"),
                .product(name: "FirebaseFirestore", package: "firebase-ios-sdk"),
                .product(name: "FirebaseAppCheck", package: "firebase-ios-sdk"),
                .product(name: "FirebaseRemoteConfig", package: "firebase-ios-sdk"),
                .product(name: "FirebaseAI", package: "firebase-ios-sdk")
            ],
            path: "Sources/ClaimBridgeCore"
        ),
        .testTarget(
            name: "ClaimBridgeCoreTests",
            dependencies: ["ClaimBridgeCore"],
            path: "Tests/ClaimBridgeCoreTests"
        )
    ]
)
