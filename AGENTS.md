# ClaimBridge — Agent Operating Guide

Welcome to the **ClaimBridge** repository. ClaimBridge is a privacy-first, offline-to-online property claims intelligence platform combining on-device AI (Apple Intelligence & Chrome Gemini Nano) with long-context cloud AI (Cloud Gemini via Firebase AI Logic).

---

## 1. Local Operating Context & Internal Entrypoint

For local development using Antigravity, local-only guidance, original reference documents, internal engineering checkpoints, and execution prompts are maintained strictly in the local `.private/` workspace (which is ignored by Git and never committed):

### Relocated Internal Path Map
| Category | Current Valid Path | Former Path (Deprecated — Do Not Use) |
| :--- | :--- | :--- |
| **Operating Contract** | `.private/AGENTS_INTERNAL.md` | `AGENTS.md` (internal rules moved here) |
| **Control Room** | `.private/START_HERE.md` | `START_HERE.md` |
| **Engineering State** | `.private/engineering/STATE.md` | `docs/engineering/STATE.md` |
| **Technical Audit** | `.private/engineering/AUDIT.md` | `docs/engineering/AUDIT.md` |
| **Technical Architecture** | `.private/engineering/ARCHITECTURE.md` | `docs/engineering/ARCHITECTURE.md` |
| **Decision Register** | `.private/engineering/DECISIONS.md` | `docs/engineering/DECISIONS.md` |
| **Dependency Inventory** | `.private/engineering/DEPENDENCIES.md` | `docs/engineering/DEPENDENCIES.md` |
| **Execution Plan** | `.private/engineering/PLAN.md` | `docs/engineering/PLAN.md` |
| **Test Evidence Matrix** | `.private/engineering/TEST_MATRIX.md` | `docs/engineering/TEST_MATRIX.md` |
| **Reference Documents** | `.private/source/*.md` | `docs/source/*.md` |
| **Workflow Prompts** | `.private/prompts/*.md` | `prompts/*.md` |

- **Internal Operating Contract:** If `.private/AGENTS_INTERNAL.md` is present, read it for comprehensive internal operating guidelines, agent ownership boundaries, and execution gates.
- **Workflow Control Room:** Consult `.private/START_HERE.md` for the development setup sequence.
- **Engineering Checkpoint:** Always review `.private/engineering/STATE.md` for current phase status, blockers, and verified test records.
- **Next Task Entrypoint:** Execute `.private/prompts/00_AUDIT.md` (or `.private/prompts/01_PREFLIGHT.md`).

> **Note for New Environments & Independent Worktrees:**  
> The `.private/` directory is strictly local-only and excluded from version control via `.gitignore`. When cloning the repository to a new machine or worktree, the `.private/` directory must be supplied out-of-band; do not assume Git propagates it.

---

## 2. Core Engineering Invariants

All agents and contributors contributing to ClaimBridge must adhere to these non-negotiable principles:

### A. Privacy Airlock (Local-Only Execution)
- Raw voice transcripts, adjuster field observations, and homeowner Personally Identifiable Information (PII) must **never** be transmitted to cloud LLMs, cloud logging, analytics, Remote Config, or unencrypted database fields.
- PII entity recognition and substitution (`[POLICYHOLDER_1]`, `[ADDRESS_1]`) must execute strictly on-device.
- Plaintext PII maps must be encrypted client-side using authenticated end-to-end encryption before storage or sync.

### B. Fail-Closed Privacy Policy
- If on-device semantic recognition, validation, encryption, or user confirmation fails or returns ambiguous results, the system must **fail closed**.
- Raw, unredacted content must remain securely on-device and must be **blocked** from cloud escalation or remote synchronization. Regex pattern matching alone is not proof that arbitrary unstructured text is PII-free.

### C. Cross-Platform Cryptographic Interoperability
- Client-side vaults utilize **PBKDF2-HMAC-SHA256 (100,000 iterations)** and **AES-256-GCM (12-byte IV, 16-byte tag)** derived from a user-supplied workspace passphrase.
- Implementations across iOS (Swift via `CommonCrypto` + `CryptoKit`) and Chrome Web (`Web Crypto API`) must maintain bit-for-bit parity conforming to `shared/crypto-spec.md`.

### D. Multi-Device Authorization & Firebase Security
- Anonymous authentication assigns distinct UIDs to each device. Cross-device demo workflows must operate under explicitly authorized workspace paths (`/workspaces/{workspaceId}/claims/{claimId}`).
- Firestore security rules must reject any document payload containing plaintext PII keys (`rawNote`, `homeownerName`, `ssn`, `phone`, `plaintextPii`).
- Never rely on `request.auth != null` alone as workspace isolation.

### E. Contract-First Development
- Shared JSON schemas (`shared/schemas/`), synthetic insurance fixtures (`shared/fixtures/`), and cryptographic specifications (`shared/crypto-spec.md`) are the frozen sources of truth across iOS and Web.
- Contract modifications require cross-platform validation and coordinator sign-off before application code changes.

### F. Verifiable Telemetry & No Fabricated Results
- Never hardcode or fake inference sources (`ON_DEVICE` vs `IN_CLOUD`), latency metrics, or privacy claims.
- The telemetry display must bind to actual SDK execution metadata (`inferenceSource`).
- Accurately scope network measurements: distinguish AI model inference payloads (`0 B to Cloud`) from standard background platform synchronization (Firestore, App Check).
- Mark unexecuted checks as `NOT RUN`; `NOT RUN` is never a passing verdict.

---

## 3. Safe Development & Repository Hygiene

- **No Secret Commits:** Never commit `.env`, service account credentials, `GoogleService-Info.plist`, App Check debug tokens, or `.private/` contents.
- **Public Documentation Integrity:** Public documentation under `docs/` must describe verified system architecture, security design, and verified runtime behavior. Do not commit speculative plans, internal competition strategy, or unverified claims.
- **Explicit Human Authorization:** Never push to public remotes, deploy to production hosting, create paid cloud resources, or modify live account settings without explicit user authorization.
