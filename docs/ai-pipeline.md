# ClaimBridge — Hybrid AI Pipeline & Privacy Airlock Specification

**Document:** `docs/ai-pipeline.md`  
**Status:** Approved & Verified (Core Invariant A, B & F Compliant)  
**SDK Interfaces:** Firebase AI Logic (`firebase/ai` v12.19.0), Apple Foundation Models / NaturalLanguage (`NLTagger`), Chrome Prompt API (`LanguageModel`).

---

## 1. The 3-Tier Hybrid AI Model

ClaimBridge organizes AI execution into three distinct tiers, matching model capability and latency to task sensitivity:

| Tier | Engine | Data and task |
| --- | --- | --- |
| Airlock | Apple Foundation Models or Chrome Gemini Nano, with local rules | Detect and replace identifying spans on-device, encrypt the identity map, and require human review. |
| Desk triage | Chrome Gemini Nano, Firebase AI Logic, or local rules | Flag hazards and evidence needs using only the reviewed note. |
| Policy synthesis | Cloud Gemini via Firebase AI Logic when configured | Analyze the reviewed note against an 11.5 KB synthetic HO-3 fixture and check citations against the fixture. |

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
4. **Mandatory Manual Review Gate (Decision `D-004`):** Each shared-demo claim requires a manual review before promotion. Cloud dispatch is completely blocked (`assertSafeForCloudDispatch`) until an adjuster explicitly confirms that zero unredacted PII remains.

### 2.3 Sanitized Output
```text
"Met with homeowner [POLICYHOLDER_1] at [ADDRESS_1]. Policy [POLICY_ID_1].
Found heavy impact damage on south roof slope with multiple punctured shingles.
Drywall ceiling in master bedroom sagging with active water drip. Contact phone [PHONE_1]."
```
The example shows the review text for one synthetic note.

---

## 3. Chrome Desktop Desk Triage (Tier 2)

Desk triage runs on the reviewed note and returns the brief, priority score, policy form reference and findings defined in `desk-triage.schema.json`. In local development, it calls Chrome’s Prompt API when Gemini Nano is ready and uses labeled local rules when inference is unavailable. With a configured Firebase AI Logic project, approved sanitized inputs can also use the Firebase hybrid route. The HUD displays measured latency and the actual source for each completed run.

---

## 4. Deep Policy Synthesis & Cloud Reasoning (Tier 3)

### 4.1 Long-Context Cloud AI Integration
Policy synthesis uses a configured Firebase AI Logic project.
- **SDK:** `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`)
- **Model:** `gemini-3.5-flash-lite`
- **Inference Mode:** `InferenceMode.ONLY_IN_CLOUD`
- **Payload:**
  1. The cloud-safe sanitized note (`claim.sanitizedNote`).
  2. The full text of the canonical HO-3 policy (`shared/fixtures/policy-ho3-standard.txt`).
- **Response Schema:** Strict JSON adhering to `coverage-memo.schema.json` via Firebase AI `responseJsonSchema`.

### 4.2 Client-Side Citation Validator & Anti-Hallucination Guard (Test P1)
ClaimBridge checks each returned clause reference with a client-side validator (`apps/web/src/ai/citationValidator.ts`):
- Every clause cited in the coverage memo (e.g. *Perils Insured Against §2.c(8)* or *Exclusion §1.e*) is matched to a unique clause heading in the policy fixture and displayed alongside an excerpt from that clause.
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
