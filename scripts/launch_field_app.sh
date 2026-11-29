#!/usr/bin/env bash
set -e

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_PATH="$REPO_ROOT/apps/ios/build/ClaimBridge.app"

echo "Building native Swift/SwiftUI ClaimBridge Field App..."
mkdir -p "$REPO_ROOT/apps/ios/build"

swiftc -module-cache-path /tmp/clang-cache \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Crypto/PIIVaultCrypto.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Models/ClaimModels.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Policy/HybridPolicyRouter.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Airlock/AppleAirlockService.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Triage/FieldTriageService.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Speech/OfflineSpeechRecognizer.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Firebase/FirebaseConfig.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Views/TelemetryHUDView.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Views/DamageTicketView.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Views/AirlockReviewSheet.swift" \
  "$REPO_ROOT/apps/ios/Sources/ClaimBridgeCore/Views/AdjusterCaptureView.swift" \
  "$REPO_ROOT/apps/ios/ClaimBridge/ClaimBridgeApp.swift" \
  -o /tmp/ClaimBridgeMacApp

mkdir -p "$APP_PATH/Contents/MacOS"
cp /tmp/ClaimBridgeMacApp "$APP_PATH/Contents/MacOS/ClaimBridge"
chmod +x "$APP_PATH/Contents/MacOS/ClaimBridge"

cat << 'EOF' > "$APP_PATH/Contents/Info.plist"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleExecutable</key>
    <string>ClaimBridge</string>
    <key>CFBundleIdentifier</key>
    <string>dev.claimbridge.field</string>
    <key>CFBundleName</key>
    <string>ClaimBridge Field</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0</string>
    <key>LSMinimumSystemVersion</key>
    <string>13.0</string>
    <key>NSHighResolutionCapable</key>
    <true/>
</dict>
</plist>
EOF

echo "Launching ClaimBridge Field App window..."
open "$APP_PATH"
osascript -e 'tell application "ClaimBridge" to activate'
echo "Done! The native ClaimBridge Field window is now open on your screen."
