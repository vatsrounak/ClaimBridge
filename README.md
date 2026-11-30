# ClaimBridge

**Offline-First, Privacy-Airlocked Property Claims Intelligence Platform**  
*Offline iPhone field capture, on-device Gemini Nano triage in Chrome, and cloud policy review through Firebase AI Logic.*

[![iOS Tests](https://img.shields.io/badge/Swift%20Tests-10%2F10%20PASS-brightgreen)](#test-evidence-matrix)
[![Security Rules](https://img.shields.io/badge/Firestore%20Rules-Anti--PII%20Hardened-blue)](#security--privacy-architecture)
[![Encryption](https://img.shields.io/badge/E2EE-AES--256--GCM%20(PBKDF2%20100k)-orange)](#security--privacy-architecture)

---

## Judge Quickstart

Open the [hosted ClaimBridge starter demo](https://claimbridge-f828b.web.app/) in Chrome to try the included synthetic claims without an account. The hosted demo includes local triage, browser vault unlock, and a sample policy memo.

To run the same starter demo from a fresh clone, use Node.js 22.18 or newer and run the following commands from the repository root.

```bash
cd apps/web
npm ci
npm run build
npm run preview
```

1. Open [the local Command Center](http://127.0.0.1:4173/) in Chrome. Select the **Starter sample** hail claim to inspect the tokenized field note and a sample coverage memo with source excerpts.
2. Select **Unlock PII Vault**, use the displayed synthetic sample key, and select **Rehydrated** to see the original fixture values restored in the browser.
3. Open **Interactive Web Airlock Sandbox**, choose a synthetic preset, and run the airlock. Review the redacted note before promoting it to the queue.
4. Select **Run Desk Triage**, then open **Telemetry HUD** to see the execution source, latency, and measured AI input to the cloud for the new run. The starter demo uses Chrome’s Prompt API when the on-device model is available and labels the rules fallback. With Firebase configured, desk triage uses Firebase AI Logic.
5. Follow the [iPhone simulator handoff](#5-run-the-iphone-simulator-and-local-firebase-handoff) to send a new claim from iOS to the browser. Use the [live Chrome setup](#6-reproduce-the-live-chrome-demo) to run Firebase AI Logic and generate a fresh policy memo.

---

## The Problem & The Solution

When severe storms, hail, or plumbing failures strike, property insurance adjusters face an impossible three-way trap:
1. **Cellular Dead Zones:** Concrete basements and post-disaster areas have zero cell connectivity.
2. **Sensitive Field Data:** Adjuster notes contain homeowner names, addresses, policy IDs, and phone numbers. ClaimBridge keeps that raw data on the capture device.
3. **Policy Review:** Property damage needs to be assessed against the terms, conditions, and exclusions of the relevant policy. The demo uses a synthetic HO-3 policy fixture.

**ClaimBridge breaks this deadlock** by routing tasks to the exact engine they are suited for:
- **On-device:** Redacts the field note, encrypts the token mapping, and identifies immediate damage to review.
- **In the cloud:** Sends the reviewed, redacted note and the synthetic HO-3 policy fixture to Gemini (`gemini-3.5-flash-lite`) via Firebase AI Logic for a coverage memo.
- **In browser memory:** Restores the tokenized details with Web Crypto when the reviewer unlocks the vault.

---

## System Topology & Data Flow

```mermaid
flowchart LR
    subgraph FIELD["iPhone field app"]
        IOS["SwiftUI field capture"]
        AIRLOCK["On-device redaction and review"]
        QUEUE["Local outbox<br/>Reviewed note + AES-256-GCM vault"]
        IOS --> AIRLOCK --> QUEUE
    end

    subgraph SYNC["Workspace sync"]
        RULES["Firestore rules<br/>Workspace access and schema validation"]
        FS["Cloud Firestore<br/>/workspaces/{id}/claims"]
        QUEUE -->|On reconnect| RULES --> FS
    end

    subgraph DESK["Chrome desk"]
        WEB["React and TypeScript"]
        NANO["On-device Gemini Nano triage"]
        REHYDRATE["Browser vault unlock<br/>Web Crypto"]

        FS --> WEB
        WEB --> NANO
        WEB --> REHYDRATE
    end

    CLOUD["Cloud Gemini policy review<br/>Firebase AI Logic"]
    WEB -->|Reviewed redacted note and HO-3 fixture| CLOUD
    CLOUD -->|Coverage memo| WEB
```

---

## Key Technical Innovations

### 1. On-Device Privacy Airlock
- The field app proposes redactions locally using Apple Natural Language and pattern matching. It also supports Apple Foundation Models when the framework and system model are available. The recorded simulator run used the local rules and `NLTagger` path.
- The demo restricts queueing to the included synthetic presets and requires manual review. The dispatch guard requires a reviewed note and an encrypted vault and checks for plaintext identifier patterns before sync or cloud inference.

### 2. Cross-Platform Cryptographic Interoperability
- Vaults use **PBKDF2-HMAC-SHA256 (100,000 iterations)** and **AES-256-GCM (12-byte IV, 16-byte tag)** derived from a user-supplied workspace passphrase.
- Implementations across iOS (Swift `CommonCrypto` + `CryptoKit`) and Web (`Web Crypto API`) share semantic canonical token ranking and RFC 8259 string escaping, achieving **100% bit-for-bit parity** (verified by Golden Vectors 1 & 2).

### 3. Long-Context Cloud AI & Anti-Hallucination Citation Validator
- Uses the official `firebase/ai` SDK (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `gemini-3.5-flash-lite`) with structured JSON schema constraints.
- A client-side validator looks for a unique matching clause and excerpt in `shared/fixtures/policy-ho3-standard.txt`. It displays **`FIXTURE VERIFIED`** for matches and **`UNVERIFIED_CITATION`** for references it cannot match.

### 4. Verifiable Telemetry & Observability (Core Invariant F)
- For a fresh Firebase AI Logic run, the Telemetry HUD displays SDK provenance (`response.inferenceSource`), elapsed time (`performance.now()`), and the UTF-8 size of the AI input supplied to cloud inference. Local AI runs show `0 B` for model input. Firestore traffic is outside the scope of this counter.
- The starter claims label their included results as fixtures. Running desk triage generates a new telemetry entry.

---

## Monorepo Layout

```text
ClaimBridge/
├── apps/
│   ├── ios/                           # SwiftUI field app and shared Swift sources
│   │   ├── ClaimBridge.xcodeproj/      # iPhone app project and shared ClaimBridge scheme
│   │   ├── ClaimBridge/               # SwiftUI app entry point and build configuration
│   │   ├── Package.swift              # ClaimBridgeCore Swift package definition
│   │   ├── Sources/ClaimBridgeCore/   # Airlock, crypto, Firebase sync, models, and views
│   │   └── Tests/                     # Standalone runner and Swift package tests
│   └── web/                           # Chrome Desktop Underwriter Command Center
│       ├── package.json               # Web install, build, preview, and test commands
│       ├── src/ai/                    # Firebase AI Logic, Airlock, Router, Citation Validator
│       ├── src/crypto/                # Web Crypto PBKDF2/AES-GCM PII Vault
│       ├── src/components/            # Claims Sidebar, Detail Workspace, Sandbox, HUD
│       └── src/firebase/              # Firebase App Check, Persistent Firestore, Remote Config
├── shared/
│   ├── schemas/                       # Shared JSON Schemas (Draft-07)
│   ├── fixtures/                      # Canonical HO-3 policy fixture (11.5 KB) & field scripts
│   └── crypto-spec.md                 # E2EE PBKDF2 + AES-GCM specification & Golden Vectors
├── docs/
│   ├── architecture.md                # System topology, offline handoff & data flow
│   ├── ai-pipeline.md                 # 3-tier hybrid routing & citation validator spec
│   └── security.md                    # Cryptographic specification & Firestore rules design
├── scripts/
│   └── launch_field_app.sh            # One-click native Swift macOS desktop runner
├── firestore.rules                    # Anti-PII rejected keys validator & workspace scoping
├── firestore.indexes.json             # Composite query indexes
├── remoteconfig.template.json         # Dynamic routing policies (pinned to gemini-3.5-flash-lite)
└── firebase.json                      # Firebase Hosting & Firestore configuration
```

---

## Implementation & Verification Call-Site Index

| Component | Responsibility | Verified Source Code Link |
| :--- | :--- | :--- |
| **Web AI engine** | Local browser airlock, Firebase desk triage (`PREFER_ON_DEVICE` or `PREFER_IN_CLOUD`), and `ONLY_IN_CLOUD` policy review | [apps/web/src/ai/hybridEngine.ts](apps/web/src/ai/hybridEngine.ts) |
| **Cloud dispatch guard** | Requires review and a vault, and blocks recognized plaintext identifier patterns | [apps/web/src/ai/policyRouter.ts](apps/web/src/ai/policyRouter.ts) |
| **Web Crypto Vault** | PBKDF2 (100k rounds) + AES-256-GCM vault | [apps/web/src/crypto/piiVault.ts](apps/web/src/crypto/piiVault.ts) |
| **Deterministic Airlock** | Local regex & entity tokenization engine | [apps/web/src/ai/deterministicAirlock.ts](apps/web/src/ai/deterministicAirlock.ts) |
| **Citation Validator** | Cross-checks LLM citations against verbatim HO-3 fixture | [apps/web/src/ai/citationValidator.ts](apps/web/src/ai/citationValidator.ts) |
| **Swift CommonCrypto Vault** | Native CommonCrypto + CryptoKit vault matching Web Crypto | [apps/ios/Sources/ClaimBridgeCore/Crypto/PIIVaultCrypto.swift](apps/ios/Sources/ClaimBridgeCore/Crypto/PIIVaultCrypto.swift) |
| **iOS privacy airlock** | On-device redaction via Natural Language and local rules, with Foundation Models support when available | [apps/ios/Sources/ClaimBridgeCore/Airlock/AppleAirlockService.swift](apps/ios/Sources/ClaimBridgeCore/Airlock/AppleAirlockService.swift) |
| **Field Triage Service** | On-device structured damage tickets and missing-evidence nudges | [apps/ios/Sources/ClaimBridgeCore/Triage/FieldTriageService.swift](apps/ios/Sources/ClaimBridgeCore/Triage/FieldTriageService.swift) |
| **Anti-PII Firestore Rules** | Rejects writes containing `rawNote`, `ssn`, `phone`, `email`, etc. | [firestore.rules](firestore.rules) |
| **Canonical HO-3 Policy** | 11.5 KB standard Homeowners policy fixture | [shared/fixtures/policy-ho3-standard.txt](shared/fixtures/policy-ho3-standard.txt) |

---

## Test Evidence Matrix

| Gate / Test ID | Test Scenario | Command | Observed Result | Status |
| :---: | :--- | :--- | :--- | :---: |
| **S1** | Workspace Isolation | `cd apps/web && npm run test:firestore` | Unauthorized and signed-out access blocked by the Firestore emulator | **PASS** |
| **S2** | Claim Validation | `cd apps/web && npm run test:firestore` | Unreviewed claims, disallowed fields and creator changes rejected by the Firestore emulator | **PASS** |
| **S3** | Tampered Ciphertext & Wrong Passphrase | `npm test` & Swift runner | Bit-flip in ciphertext throws `OperationError` / fails closed | **PASS** |
| **J1** | Cross-Platform Wire Parity | `cd apps/web && npm test` | Swift CommonCrypto vault cleanly decrypts in Web Crypto | **PASS** |
| **J4** | Remote Config Policy Update | `cd apps/web && npm test` | Simulated config update changes the routing preference in memory | **PASS** |
| **J6** | Pre-Seeded Judge Claims | `cd apps/web && npm test` | All 3 claims decrypt with `STORM-2026-VAULT` and distinct identities | **PASS** |
| **O1** | Local Airlock | `cd apps/web && npm test` | Deterministic redaction and vault encryption run in an isolated test | **PASS** |
| **O2** | Claim Deduplication | `cd apps/web && npm test` | Identical claim IDs merge to one record in an in-memory test | **PASS** |
| **P1** | Citation Validator Anti-Hallucination | `cd apps/web && npm test` | Verified valid HO-3 clauses; flagged fabricated clause | **PASS** |
| **iOS Core** | 10 Swift Unit & Integration Tests | `swiftc ... Tests/main.swift` | 10/10 automated Swift tests pass | **PASS** |
| **iOS Typecheck**| Swift Core Typecheck (macOS CLT) | `swiftc -typecheck ...` | Core sources type-check with the Swift command-line compiler | **PASS** |
| **Web Build** | Vite Production Bundle | `cd apps/web && npm run build` | TypeScript and the production build complete from a clean checkout | **PASS** |

---

## Local Developer & Reproduction Guide

### Prerequisites
- Node.js 22.18+ for running the TypeScript test imports directly (tested on Node 25.2.0 and npm 11.6.2)
- macOS and Swift Command Line Tools for the standalone native runner and tests. Use Xcode with an installed iPhone simulator runtime for the iOS app.
- [Chrome Desktop 139 or later with the on-device model available](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) for Firebase AI Logic local inference.

### 1. Run the Web Underwriter Command Center
```bash
cd apps/web
npm ci
npm run build
npm run preview
# App runs at: http://127.0.0.1:4173/
```

### 2. Run the Web and Cross-Platform Tests
```bash
cd apps/web
npm test
```

### 3. Launch the Native Swift App on macOS (No Xcode Required)
```bash
./scripts/launch_field_app.sh
```

### 4. Run the Standalone Native Swift Tests (10 Tests)
```bash
swiftc -module-cache-path /tmp/clang-cache \
  apps/ios/Sources/ClaimBridgeCore/Crypto/PIIVaultCrypto.swift \
  apps/ios/Sources/ClaimBridgeCore/Models/ClaimModels.swift \
  apps/ios/Sources/ClaimBridgeCore/Policy/HybridPolicyRouter.swift \
  apps/ios/Sources/ClaimBridgeCore/Airlock/AppleAirlockService.swift \
  apps/ios/Sources/ClaimBridgeCore/Triage/FieldTriageService.swift \
  apps/ios/Sources/ClaimBridgeCore/Speech/OfflineSpeechRecognizer.swift \
  apps/ios/Sources/ClaimBridgeCore/Firebase/FirebaseConfig.swift \
  apps/ios/Tests/main.swift \
  -o /tmp/swift_test_runner && /tmp/swift_test_runner
```

### 5. Run the iPhone Simulator and Local Firebase Handoff

From the repository root, start the Authentication and Firestore emulators. Firebase CLI 14 supports JDK 17 for this local run.

```bash
npx --yes firebase-tools@14 emulators:start --project demo-claimbridge --only auth,firestore
```

In a second terminal, run the web client against the same emulators.

```bash
cd apps/web
npm ci
VITE_FIREBASE_EMULATORS=true npm run dev -- --host 127.0.0.1 --port 4181
```

1. Open `apps/ios/ClaimBridge.xcodeproj` in Xcode. Select the **ClaimBridge** scheme and an iPhone simulator.
2. Under **Edit Scheme → Run → Arguments**, add `--firebase-emulators` and run the app. The field app shows **Local Firebase emulator**.
3. Open [the emulator-backed Command Center](http://127.0.0.1:4181/) in Chrome. Load a synthetic preset on iOS, review the redaction, and select **Confirm & Queue Claim**. Select the new `clm_ios_…` claim in Chrome and verify **Received from Firestore**.
4. Run `npm run test:firestore` inside `apps/web` with the emulators running to exercise the deployed-in-emulator rules using separate anonymous sessions.

### 6. Reproduce the Live Chrome Demo

Use a Firebase project you control. Enable Anonymous Authentication, create a Firestore database, and configure Firebase AI Logic with the Gemini Developer API and App Check. Copy `apps/web/.env.example` to `apps/web/.env.local` and enter the values from your Firebase web app configuration. Run `npm run dev -- --host 127.0.0.1` from `apps/web` with emulator mode disabled. Open the local URL in Chrome and use the starter hail claim for desk triage and policy synthesis.

For the iOS handoff, also place the downloaded configuration at `apps/ios/ClaimBridge/GoogleService-Info.plist` and run the Xcode app without `--firebase-emulators`. Both clients use the same Firebase project. When using membership-only Firestore rules, add both test users under `workspaces/demo-storm-nov2026/members`. The workspace shortcut in the repo rules is intended for synthetic demo data. Edited notes stay in local preview.

Live policy synthesis requires [Firebase AI Logic with the Gemini Developer API](https://firebase.google.com/docs/ai-logic/get-started?platform=web) and [Firebase App Check](https://firebase.google.com/docs/ai-logic/app-check). On localhost, set `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=true` and register the browser-generated token privately in the Firebase console. For a hosted deployment, set `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` to the public site key registered with App Check for the hosting domain.

---

## Technology Stack

- **Mobile client:** Swift, SwiftUI, Natural Language (`NLTagger`), Speech (`SFSpeechRecognizer`), `CommonCrypto` + `CryptoKit`, `Network.NWPathMonitor`, and `firebase-ios-sdk` (12.19.0). Foundation Models are used when supported by the device and operating system.
- **Web Client:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS 3.4, Chrome Prompt API (Gemini Nano), Web Crypto API (`window.crypto.subtle`), Lucide Icons.
- **Backend & Control Plane:** Firebase AI Logic (`firebase/ai`), Cloud Firestore (Persistent local disk cache), Firebase App Check (reCAPTCHA Enterprise & Debug providers), Firebase Remote Config, Firebase Anonymous Authentication.
- **Cloud Reasoning Model:** Google Gemini (`gemini-3.5-flash-lite`) via the Gemini Developer API backend.

---

## License

This project is licensed under the Apache License, Version 2.0.
