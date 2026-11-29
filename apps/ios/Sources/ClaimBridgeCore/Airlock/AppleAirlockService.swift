import Foundation
import NaturalLanguage

public struct AirlockEntity: Codable, Equatable {
    public let originalValue: String
    public let token: String
    public let entityType: String

    public init(originalValue: String, token: String, entityType: String) {
        self.originalValue = originalValue
        self.token = token
        self.entityType = entityType
    }
}

public struct AirlockResult: Equatable {
    public let redactedText: String
    public let piiMap: [String: String]
    public let entities: [AirlockEntity]
    public let vault: EncryptedPiiVault
    public let provenance: AiProvenance
    public let requiresManualReview: Bool
    public let confidenceScore: Double

    public init(
        redactedText: String,
        piiMap: [String: String],
        entities: [AirlockEntity],
        vault: EncryptedPiiVault,
        provenance: AiProvenance,
        requiresManualReview: Bool,
        confidenceScore: Double
    ) {
        self.redactedText = redactedText
        self.piiMap = piiMap
        self.entities = entities
        self.vault = vault
        self.provenance = provenance
        self.requiresManualReview = requiresManualReview
        self.confidenceScore = confidenceScore
    }
}

public enum AppleAirlockService {

    /// Executes Stage 1 on-device PII Airlock in Swift / iOS.
    /// Strictly local-only (0 B sent to cloud). Uses deterministic regex + Apple NaturalLanguage NLTagger.
    /// Always reports authentic `.localDeterministicFallback` provenance and `requiresManualReview: true` (D-004 / Invariant F).
    public static func executeAirlock(
        rawNote: String,
        passphrase: String = "STORM-2026-VAULT"
    ) throws -> AirlockResult {
        let startTime = CFAbsoluteTimeGetCurrent()

        var piiMap: [String: String] = [:]
        var entities: [AirlockEntity] = []
        var redacted = rawNote

        var counters: [String: Int] = [
            "POLICYHOLDER": 0,
            "ADDRESS": 0,
            "POLICY_ID": 0,
            "PHONE": 0,
            "EMAIL": 0,
            "FINANCIAL": 0,
            "OTHER": 0
        ]

        func registerEntity(originalValue: String, entityType: String) -> String {
            if let existing = entities.first(where: { $0.originalValue == originalValue && $0.entityType == entityType }) {
                return existing.token
            }
            counters[entityType, default: 0] += 1
            let count = counters[entityType]!
            let token = "[\(entityType)_\(count)]"
            piiMap[token] = originalValue
            entities.append(AirlockEntity(originalValue: originalValue, token: token, entityType: entityType))
            return token
        }

        func replacePattern(_ pattern: String, entityType: String) {
            guard let regex = try? NSRegularExpression(pattern: pattern, options: []) else { return }
            let matches = regex.matches(in: redacted, options: [], range: NSRange(redacted.startIndex..<redacted.endIndex, in: redacted))
            for match in matches.reversed() {
                guard let range = Range(match.range, in: redacted) else { continue }
                let original = String(redacted[range])
                let token = registerEntity(originalValue: original, entityType: entityType)
                redacted.replaceSubrange(range, with: token)
            }
        }

        // 1. SSN / Financial IDs (e.g. 123-45-6789)
        replacePattern("\\b\\d{3}-\\d{2}-\\d{4}\\b", entityType: "FINANCIAL")

        // 2. Phone numbers (e.g. (303) 555-0199 or 555-019-4821)
        replacePattern("(?:\\+?1[-.\\s]?)?\\(?\\d{3}\\)?[-.\\s]?\\d{3}[-.\\s]?\\d{4}\\b", entityType: "PHONE")

        // 3. Email addresses
        replacePattern("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}", entityType: "EMAIL")

        // 4. Policy IDs (e.g. HO3-847291, POL-123456, CLM-999999)
        replacePattern("\\b(?:HO3|POL|CLM)[-_]?\\d{5,8}\\b", entityType: "POLICY_ID")

        // 5. Street addresses with optional City, State, ZIP
        let addressPattern = "\\b\\d{1,5}\\s+(?:[A-Z][a-zA-Z0-9'.-]+\\s+){1,3}(?:Street|St\\.?|Terrace|Ter\\.?|Avenue|Ave\\.?|Road|Rd\\.?|Drive|Dr\\.?|Lane|Ln\\.?|Boulevard|Blvd\\.?|Court|Ct\\.?|Way|Plaza|Circle|Cir\\.?)(?:,\\s*[A-Z][a-zA-Z.\\s]+,?\\s+[A-Z]{2}\\s+\\d{5}(?:-\\d{4})?)?"
        replacePattern(addressPattern, entityType: "ADDRESS")

        // 6. Contextual person names after roles and prepositions
        let namePattern = "\\b((?:[Hh]omeowner|[Pp]olicyholder|[Ii]nsured|[Cc]laimant|[Rr]esidence of|[Pp]roperty of|[Ii]nspection for|[Cc]ontact)\\s+)([A-Z][a-z]+(?:\\s+[A-Z][a-z]+){1,2})\\b"
        if let nameRegex = try? NSRegularExpression(pattern: namePattern, options: []) {
            let matches = nameRegex.matches(in: redacted, options: [], range: NSRange(redacted.startIndex..<redacted.endIndex, in: redacted))
            for match in matches.reversed() {
                guard match.numberOfRanges >= 3,
                      let prefixRange = Range(match.range(at: 1), in: redacted),
                      let nameRange = Range(match.range(at: 2), in: redacted),
                      let fullRange = Range(match.range(at: 0), in: redacted) else { continue }
                let prefix = String(redacted[prefixRange])
                let name = String(redacted[nameRange])
                let token = registerEntity(originalValue: name, entityType: "POLICYHOLDER")
                redacted.replaceSubrange(fullRange, with: "\(prefix)\(token)")
            }
        }

        // 7. On-Device Semantic Entity Tagging via Apple NaturalLanguage
        // Collect ranges first, then replace in reverse order so earlier indices stay valid.
        let tagger = NLTagger(tagSchemes: [.nameType])
        tagger.string = redacted
        let fullRange = redacted.startIndex..<redacted.endIndex
        var nlMatches: [(range: Range<String.Index>, value: String)] = []
        tagger.enumerateTags(
            in: fullRange,
            unit: .word,
            scheme: .nameType,
            options: [.omitWhitespace, .omitPunctuation, .joinNames]
        ) { tag, tokenRange in
            if tag == .personalName {
                let name = String(redacted[tokenRange])
                if !name.hasPrefix("[") && !name.contains("]") && name.count > 2 && name.first?.isUppercase == true {
                    nlMatches.append((range: tokenRange, value: name))
                }
            }
            return true
        }

        for match in nlMatches.reversed() {
            let token = registerEntity(originalValue: match.value, entityType: "POLICYHOLDER")
            redacted.replaceSubrange(match.range, with: token)
        }

        let elapsedMs = Int(((CFAbsoluteTimeGetCurrent() - startTime) * 1000.0).rounded())

        // Encrypt PII Map into AES-256-GCM Vault
        let vault = try PIIVaultCrypto.encryptPiiMap(piiMap: piiMap, passphrase: passphrase)

        // Authentic provenance: never claim Apple Foundation Models when running regex + NLTagger
        let provenance = AiProvenance(
            platform: "ios",
            inferenceSource: .localDeterministicFallback,
            modelLabel: "Local Regex + Apple NLTagger (Fail-Closed)",
            latencyMs: max(elapsedMs, 0),
            bytesSentToCloud: 0,
            inputTokensApprox: Int(Double(rawNote.count) / 4.0)
        )

        return AirlockResult(
            redactedText: redacted,
            piiMap: piiMap,
            entities: entities,
            vault: vault,
            provenance: provenance,
            requiresManualReview: true, // Always fail-closed per Decision D-004
            confidenceScore: entities.count > 0 ? 0.85 : 0.45
        )
    }
}
