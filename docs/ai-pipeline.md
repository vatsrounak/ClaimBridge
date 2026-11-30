# ClaimBridge — Hybrid AI Pipeline & Privacy Airlock Specification

**Document:** `docs/ai-pipeline.md`  
**Status:** Approved & Verified (Core Invariant A, B & F Compliant)  
**SDK Interfaces:** Firebase AI Logic (`firebase/ai` v12.19.0), Apple Foundation Models / NaturalLanguage (`NLTagger`), Chrome Prompt API (`window.ai.languageModel`).

---

## 1. The 3-Tier Hybrid AI Model

ClaimBridge organizes AI execution into three distinct tiers, matching model capability and latency to task sensitivity:

| Tier | Engine / Target | Privacy Scope | Typical Latency | Cost | Task Ownership |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **Tier 1: Airlock** | Apple NaturalLanguage + Regex / Chrome Prompt API | **Local Only**<br>(0 B Cloud) | 5–25 ms | **$0** | PII detection, token substitution, E2EE vault creation. |
| **Tier 2: Desk Triage** | Chrome Gemini Nano (`InferenceMode.ONLY_ON_DEVICE`) | **Local Only**<br>(0 B Cloud) | 80–250 ms | **$0** | Rapid peril tagging, severity score, and missing-evidence checklists. |
| **Tier 3: Policy Synthesis** | Cloud Gemini (`gemini-3.8-flash` via `firebase/ai`) | **Sanitized Only**<br>(Cloud Tokens) | 900–1800 ms | Variable | Multi-clause reasoning over 11.5 KB HO-3 policy fixture; citation generation. |

---

## 2. On-Device Privacy Airlock (Tier 1)

### 2.1 The Problem & Fail-Closed Privacy Policy (Core Invariant B)
Property damage notes frequently interleave critical physical observations with personal data:
```text
"Met with homeowner John Doe at 1042 Maple Drive, Denver CO 80203. Policy HO3-847291.
Found heavy impact damage on south roof slope with multiple punctured shingles.
Drywall ceiling in master bedroom sagging with active water drip. Contact phone (303) 555-0199."
```
Sending this raw note to a third-party cloud LLM exposes homeowner identity, precise geographic coordinates, and policy numbers.

### 2.2 Semantic Redaction & Token Mapping
The Privacy Airlock operates in a single pass:
1. **Entity Extraction:** Detects person names (`NaturalLanguage.NLTagger`), street addresses, City/State/ZIP blocks, policy numbers, phone numbers, email addresses, and SSNs.
2. **Deterministic Token Substitution:** Replaces detected entities with canonical identifiers (`[POLICYHOLDER_1]`, `[ADDRESS_1]`, `[POLICY_ID_1]`, `[PHONE_1]`).
3. **Client-Side Vault Encryption:** The plaintext entity map is encrypted using **PBKDF2-HMAC-SHA256 (100k rounds) + AES-256-GCM** with a user-held passphrase.
4. **Mandatory Manual Review Gate (Decision `D-004`):** If any entity is extracted or ambiguity exists, `requiresManualReview: true` is enforced. Cloud dispatch is completely blocked (`assertSafeForCloudDispatch`) until an adjuster explicitly confirms that zero unredacted PII remains.

### 2.3 Sanitized Output
```text
"Met with homeowner [POLICYHOLDER_1] at [ADDRESS_1]. Policy [POLICY_ID_1].
Found heavy impact damage on south roof slope with multiple punctured shingles.
Drywall ceiling in master bedroom sagging with active water drip. Contact phone [PHONE_1]."
```
*Zero personal identifiers exist in this text. It is fully safe for cloud reasoning.*

---

## 3. Chrome Desktop Desk Triage (Tier 2)

When an incoming claim arrives at the desk underwriter workstation, the initial triage runs locally in Google Chrome:
- **API Call:** `ai.runDeskTriage(claim.sanitizedNote)`
- **Inference Mode:** `InferenceMode.ONLY_ON_DEVICE` / `InferenceMode.PREFER_ON_DEVICE`
- **Output:** Structured JSON adhering to `damage-ticket.schema.json`:
  - `perilCategory`: `WIND_HAIL` | `WATER_INTRUSION` | `FIRE_SMOKE` | `STRUCTURAL` | `OTHER`
  - `severity`: `LOW` | `MODERATE` | `HIGH` | `CRITICAL`
  - `estimatedUrgencyHours`: Integer (e.g. 24 hours for sagging drywall)
  - `missingEvidenceNudges`: Specific recommendations for follow-up evidence collection.
- **Cost:** **$0.00**.
- **Bandwidth:** **0 Bytes** sent to cloud servers.

---

## 4. Deep Policy Synthesis & Cloud Reasoning (Tier 3)

### 4.1 Long-Context Cloud AI Integration
Small on-device models lack the attention depth to accurately reason over 10,000+ tokens of dense legal and insurance contracts. When deep coverage analysis is requested:
- **SDK:** `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`)
- **Model:** `gemini-3.8-flash`
- **Inference Mode:** `InferenceMode.ONLY_IN_CLOUD`
- **Payload:**
  1. The cloud-safe sanitized note (`claim.sanitizedNote`).
  2. The full text of the canonical HO-3 policy (`shared/fixtures/policy-ho3-standard.txt`).
- **Response Schema:** Strict JSON adhering to `coverage-memo.schema.json` via Firebase AI `responseSchema` / `responseConstraint`.

### 4.2 Client-Side Citation Validator & Anti-Hallucination Guard (Test P1)
To ensure the cloud LLM does not fabricate insurance clauses, ClaimBridge runs a client-side citation validator (`apps/web/src/ai/citationValidator.ts`):
- Every clause cited in the coverage memo (e.g. *Perils Insured Against §2.c(8)* or *Exclusion §1.e*) is string-matched against the verbatim policy fixture.
- **Verified Citations:** Displayed with a green **`FIXTURE VERIFIED`** badge.
- **Fabricated / Unverified Citations:** Flagged immediately with an orange **`UNVERIFIED_CITATION`** warning badge, alerting the underwriter before any claims decision is finalized.

---

## 5. Verifiable Telemetry & Observability (Core Invariant F)

ClaimBridge rejects fake badges, hardcoded latencies, or simulated provenance. Every telemetry card in the HUD binds strictly to verifiable runtime execution metadata:

```typescript
export interface AiProvenance {
  platform: 'ios' | 'web';
  inferenceSource: 'ON_DEVICE' | 'IN_CLOUD' | 'LOCAL_DETERMINISTIC_FALLBACK';
  modelLabel: string;
  latencyMs: number;
  bytesSentToCloud: number;
  inputTokensApprox?: number;
}
```

- **`inferenceSource`:** Derived directly from the SDK response (`response.inferenceSource`) or set to `LOCAL_DETERMINISTIC_FALLBACK` when running offline algorithms.
- **`latencyMs`:** Measured using high-resolution monotonic clocks (`performance.now()` in browser, `CFAbsoluteTimeGetCurrent()` in Swift).
- **`bytesSentToCloud`:** Calculated by measuring the serialized byte length of outgoing HTTP payloads, strictly reporting `0 B to Cloud` for local operations.
