# ClaimBridge

**Offline-First, Privacy-Airlocked Property Claims Intelligence**  
Powered by Hybrid AI: On-Device (Apple Intelligence & Chrome Gemini Nano) + Long-Context Cloud AI (Cloud Gemini via Firebase AI Logic).

---

## Overview

When major storms, hail, or plumbing disasters strike, property claims adjusters face an impossible three-way trap:
1. **Cellular Dead Zones:** Downed towers and concrete basements cut field teams off from cloud AI tools.
2. **Sensitive Homeowner PII:** Field notes interleave physical damage observations with homeowner names, addresses, and policy numbers that cannot be sent to third-party cloud LLMs.
3. **Complex Policy Reasoning:** Accurately cross-referencing field damage against a 40–50 page (~10,000+ token) Homeowners (HO-3) policy exceeds the context window and reasoning capabilities of small on-device models.

**ClaimBridge breaks this deadlock** with a purpose-built, cross-platform hybrid AI architecture where on-device and cloud models perform only the tasks they are fundamentally suited for.

---

## Key Architectural Capabilities

- **100% Offline Field Capture (iPhone 17 | SwiftUI):** Adjusters capture damage via voice or text in true Airplane Mode.
- **Zero-Knowledge Semantic PII Airlock:** On-device Apple Foundation Models detect and redact PII entities (`[POLICYHOLDER_1]`, `[ADDRESS_1]`) strictly locally. The plaintext entity map is encrypted client-side using `PBKDF2-HMAC-SHA256 (100k rounds) + AES-256-GCM` via a user-held passphrase.
- **Real-Time Evidence Nudges:** The on-device engine surfaces immediate missing-evidence prompts (e.g. *"Inspect attic decking above east wall for hail punctures"*) before the adjuster leaves the site.
- **Offline Firestore Queue:** Sanitized claim documents and ciphertext vaults are queued in Firestore's local disk cache and synchronize automatically upon network reconnection.
- **$0 Local Desk Triage (Chrome Desktop | Gemini Nano):** Desk underwriters triage incoming claims instantly using Chrome's built-in Gemini Nano model with zero cloud inference cost and zero egress bandwidth.
- **Deep Policy Synthesis (Cloud Gemini via Firebase AI Logic):** When deep coverage analysis is requested, only the sanitized claim text and the full HO-3 policy fixture are escalated to Cloud Gemini (`gemini-3.8-flash`), returning clause-cited determinations (e.g. *Perils Insured Against §2.c(8)* vs *Exclusion §1.e Repeated Seepage*).
- **Browser-Only PII Rehydration:** The desk reviewer unlocks the client-side vault in browser DOM memory via the Web Crypto API, restoring the homeowner identity for the final report with 0 network calls.
- **Verifiable Telemetry HUD:** Transparently displays SDK-verified execution provenance (`ON_DEVICE` vs `IN_CLOUD`), real inference latency, and scoped network payloads.

---

## Monorepo Layout

```text
ClaimBridge/
├── .gitignore
├── AGENTS.md                          # Public-safe contributor & agent guidelines
├── README.md                          # Project overview & system guide
├── apps/                              # Application packages (planned)
│   ├── ios/                           # Native SwiftUI Field Adjuster App
│   └── web/                           # Chrome Desktop Underwriter Command Center
├── shared/                            # Cross-platform contracts (planned)
│   ├── schemas/                       # Shared JSON Schemas
│   ├── fixtures/                      # Canonical HO-3 policy & field scripts
│   └── crypto-spec.md                 # E2EE PBKDF2 + AES-GCM specification
├── docs/                              # Verified public documentation
│   ├── architecture.md                # System topology & runtime contracts
│   ├── ai-pipeline.md                 # 3-tier hybrid routing design
│   └── security.md                    # Privacy airlock & E2EE cryptography
├── firebase.json                      # Firebase project configuration
├── firestore.rules                    # Anti-PII & workspace authorization rules
├── firestore.indexes.json             # Composite query indexes
└── remoteconfig.template.json         # Dynamic routing policies
```

> **Local Development Notice:**  
> Internal engineering checkpoints, technical audits, and setup prompts are maintained locally in the `.private/` directory, which is excluded from version control via `.gitignore`.

---

## Technology Stack

- **Mobile (Field):** iOS 26+, Swift, SwiftUI, Apple Foundation Models, Speech Framework (`SFSpeechRecognizer`), `CommonCrypto` + `CryptoKit`.
- **Web (Desk):** React 19, TypeScript, Vite, Tailwind CSS, Chrome Prompt API (Gemini Nano), Web Crypto API.
- **Cloud & Control Plane:** Firebase AI Logic (`firebase/ai`, `FirebaseAILogic`), Cloud Firestore (offline persistence enabled), Firebase App Check (reCAPTCHA Enterprise & Debug providers), Firebase Remote Config, Firebase Authentication.
- **Cloud AI Model:** Google Gemini (`gemini-3.8-flash`) via the Gemini Developer API backend.

---

## Development & Contribution

All contributors and AI agents must follow the instructions in [AGENTS.md](file:///Users/mac/Documents/ChatGPT/ClaimBridge/AGENTS.md):
- **Airlock-First:** Raw transcripts and PII must never reach cloud endpoints or remote sync.
- **Fail-Closed:** Unsanitized text must never be escalated if local recognition or validation fails.
- **Contract Parity:** Cryptographic implementations must pass byte-for-byte cross-platform verification before integration.

---

## Current Status

- **Phase:** Phase 0A (Technical Feasibility Audit Complete).
- **Progress:** System architecture audited and aligned with official platform SDKs; 5 P0 platform risks mitigated.
- **Next Milestone:** Phase 0 Preflight & Contract Freeze (`shared/`).
