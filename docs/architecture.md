# ClaimBridge — System Architecture & Topology

**Document:** `docs/architecture.md`  
**Platform Version:** 1.0.0 (Production Feature Freeze)  
**Target Environments:** Apple iOS 16+ / macOS 13+ (Native Swift), Google Chrome Desktop v131+ (React 19 + TypeScript), Firebase Serverless Control Plane.

---

## 1. Executive Architectural Overview

ClaimBridge solves the fundamental property claims dilemma: **field adjusters operate in cellular dead zones and inspect sensitive homeowner Personally Identifiable Information (PII), while complex policy determinations require cross-referencing full ~10,000-token insurance policies that exceed the capacity of small on-device models.**

ClaimBridge breaks this deadlock with an **Offline-to-Online Hybrid AI Topology**:
1. **At the Edge (Field):** Native iOS / macOS client captures damage observations via voice dictation or text, executes on-device PII entity recognition, redacts sensitive identity fields into deterministic tokens, and encrypts the identity map into an authenticated AES-256-GCM vault locally.
2. **In Transit (Airlock & Sync):** Sanitized claim documents and ciphertext vaults are queued in Firestore's persistent offline disk cache. When network connectivity restores, documents synchronize automatically to scoped workspace paths (`/workspaces/{workspaceId}/claims/{claimId}`).
3. **At the Desk (Triage & Underwriting):** Desk adjusters triage incoming claims instantly using Chrome's built-in Gemini Nano model ($0 compute cost, 0 egress bytes).
4. **In the Cloud (Deep Policy Synthesis):** When deep coverage analysis is requested, only the cloud-safe sanitized note and the full canonical Homeowners (HO-3) policy fixture are sent to Cloud Gemini via Firebase AI Logic, returning literal clause citations.
5. **In Browser Memory (Zero-Knowledge Rehydration):** The desk reviewer unlocks the vault client-side using their workspace passphrase, rehydrating homeowner identity exclusively inside DOM memory with zero cloud network calls.

---

## 2. System Topology Diagram

```mermaid
flowchart TD
    subgraph FIELD["1. Field Tier (Offline / Disaster Zone)"]
        UI_IOS["iPhone 17 / Mac Adjuster UI<br><i>SwiftUI + SFSpeechRecognizer</i>"]
        AIRLOCK_IOS["Apple Intelligence Privacy Airlock<br><i>NaturalLanguage NLTagger + Regex</i>"]
        VAULT_IOS["Client-Side PII Vault<br><i>CommonCrypto PBKDF2 (100k) + CryptoKit AES-GCM</i>"]
        CACHE_IOS["Offline Disk Cache<br><i>Firestore PersistentCacheSettings</i>"]

        UI_IOS -->|Raw Field Note| AIRLOCK_IOS
        AIRLOCK_IOS -->|Tokens + Plaintext PII Map| VAULT_IOS
        VAULT_IOS -->|Sanitized Note + Ciphertext Vault| CACHE_IOS
    end

    subgraph CLOUD["2. Control Plane & Cloud Reasoning (Zero PII Exposure)"]
        RULES["Firestore Security Rules<br><i>Anti-PII Rejection + Workspace Allowlist</i>"]
        FS_SYNC["Cloud Firestore<br><i>/workspaces/{workspaceId}/claims</i>"]
        RC["Firebase Remote Config<br><i>Dynamic Policy Routing</i>"]
        GEMINI["Cloud Gemini (gemini-3.8-flash)<br><i>Firebase AI Logic (firebase/ai)</i>"]
        HO3_FIX["Canonical HO-3 Policy Fixture<br><i>11.5 KB Standard Property Policy</i>"]

        CACHE_IOS -.->|Auto-Sync on Reconnect<br>0 B Plaintext PII| RULES
        RULES --> FS_SYNC
        FS_SYNC <--> RC
        GEMINI --- HO3_FIX
    end

    subgraph DESK["3. Desk Underwriting Tier (Chrome Desktop)"]
        FS_WEB["Real-Time Workspace Sync<br><i>Firestore onSnapshot + persistentLocalCache</i>"]
        NANO["On-Device Desk Triage<br><i>Chrome Gemini Nano Prompt API ($0 / 0 B)</i>"]
        SYNTH["Cloud Policy Synthesis Caller<br><i>Sanitized Claim + HO-3 Clause Matching</i>"]
        VALIDATOR["Client-Side Citation Validator<br><i>Verifies citations against HO-3 fixture</i>"]
        REHYDRATE["Client-Side PII Rehydration<br><i>Web Crypto PBKDF2 + AES-GCM (DOM Memory)</i>"]
        HUD["Telemetry & Observability HUD<br><i>Genuine SDK Latency, Source & Byte Counts</i>"]

        FS_SYNC -->|Real-Time Snapshot| FS_WEB
        FS_WEB --> NANO
        FS_WEB --> SYNTH
        SYNTH <-->|Sanitized Tokens Only| GEMINI
        SYNTH --> VALIDATOR
        FS_WEB --> REHYDRATE
        NANO --> HUD
        SYNTH --> HUD
    end
```

---

## 3. End-to-End Data Flow Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Adjuster as Field Adjuster (iPhone 17)
    participant Airlock as On-Device Privacy Airlock
    participant Vault as Client-Side PII Vault
    participant Firestore as Cloud Firestore
    actor Underwriter as Desk Underwriter (Chrome)
    participant Nano as Chrome Gemini Nano
    participant CloudAI as Cloud Gemini (Firebase AI)

    Note over Adjuster,Vault: 100% Offline (Airplane Mode / Dead Zone)
    Adjuster->>Airlock: Voice Dictation: "Inspected John Doe's roof at 1042 Maple Dr..."
    Airlock->>Airlock: Detect entities via NLTagger & Regex (Names, Addresses, Policy IDs)
    Airlock->>Vault: Replace PII with [POLICYHOLDER_1], [ADDRESS_1]; pass PII Map
    Vault->>Vault: Encrypt PII Map with PBKDF2 (100k rounds) + AES-256-GCM
    Airlock-->>Adjuster: Display Side-by-Side Review Sheet (Fail-Closed Gate)
    Adjuster->>Vault: Confirm zero unredacted PII (airlockVerified = true)

    Note over Vault,Firestore: Network Reconnection
    Vault->>Firestore: Sync sanitizedNote + encryptedPiiVault (0 B Plaintext to Cloud)
    Firestore->>Firestore: Evaluate firestore.rules (Rejects rawNote, ssn, phone, etc.)

    Note over Firestore,Underwriter: Underwriter Command Center
    Firestore-->>Underwriter: Real-time onSnapshot delivery
    Underwriter->>Nano: Run Desk Triage (InferenceMode.ONLY_ON_DEVICE)
    Nano-->>Underwriter: Damage Ticket & Missing-Evidence Checklist ($0 cost, 0 B network)

    opt Deep Coverage Analysis Requested
        Underwriter->>CloudAI: Send sanitizedNote + Canonical HO-3 Policy Fixture
        CloudAI-->>Underwriter: Coverage Memo citing §2.c(8) Wind/Hail & §1.e Seepage
        Underwriter->>Underwriter: Citation Validator marks citations FIXTURE VERIFIED
    end

    Note over Underwriter: Final Report Generation
    Underwriter->>Underwriter: Enter workspace passphrase (STORM-2026-VAULT)
    Underwriter->>Underwriter: Decrypt vault in DOM memory via Web Crypto API (0 network calls)
    Underwriter-->>Underwriter: Report rehydrated: "John Doe at 1042 Maple Dr: APPROVED §2.c(8)"
```

---

## 4. Platform Component Breakdown

### 4.1 Native Field App (`apps/ios/**`)
- **UI Framework:** SwiftUI, designed for one-handed tactical field use.
- **Audio & Dictation:** `SFSpeechRecognizer` configured with `requiresOnDeviceRecognition = true` and `AVAudioSession` scoped with `#if os(iOS)`.
- **Entity Detection:** Apple `NaturalLanguage.NLTagger(tagSchemes: [.nameType])` running reverse-order match substitution combined with regex pattern engines for addresses, policy numbers, phone numbers, emails, and SSNs.
- **Local Vault:** `CommonCrypto` PBKDF2-HMAC-SHA256 (100,000 iterations) + `CryptoKit.AES.GCM` wire-compatible with Web Crypto.
- **Local Resilience:** Monitored via Apple's `Network.NWPathMonitor`, queueing into Firestore's `PersistentCacheSettings()`.

### 4.2 Web Underwriter Command Center (`apps/web/**`)
- **UI Framework:** React 19 + TypeScript + Tailwind CSS with a 3-pane responsive layout (Claim Queue, Detail Workspace, and Telemetry HUD).
- **Client-Side Cryptography:** Web Crypto API (`window.crypto.subtle`) implementing bit-for-bit wire parity with iOS CommonCrypto.
- **Interactive Sandbox:** Provides judges without an iPhone with an interactive playground to test on-device redaction, token mapping, and manual review gates.
- **AI Integration (`hybridEngine.ts`):** Official `firebase/ai` SDK (`getAI`, `getGenerativeModel`, `GoogleAIBackend`) with structured JSON schema constraints.
- **Citation Validator (`citationValidator.ts`):** Cross-references clause citations in generated coverage memos against the literal text of `shared/fixtures/policy-ho3-standard.txt`.

### 4.3 Control Plane & Shared Contracts (`shared/**` & `firestore.rules`)
- **Shared Schemas:** Frozen JSON Schema Draft-07 contracts for airlock output, damage tickets, desk triage, and coverage memos.
- **Policy Fixture:** Canonical 11.5 KB Homeowners (HO-3) policy fixture loaded verbatim across both client and test runners.
- **Security Rules:** Server-side enforcement of workspace membership allowlists and anti-PII key rejection.
