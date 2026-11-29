import Foundation

public enum PolicyRoutingViolationError: Error, LocalizedError, Equatable {
    case unencryptedPayloadBlocked
    case unverifiedAirlockBlocked
    case unredactedPatternDetected(String)

    public var errorDescription: String? {
        switch self {
        case .unencryptedPayloadBlocked:
            return "Cloud escalation blocked: Missing client-side encrypted vault. Never dispatch unencrypted claims."
        case .unverifiedAirlockBlocked:
            return "Cloud escalation blocked: Manual airlock review is required before dispatching regex-sanitized text to cloud (Decision D-004)."
        case .unredactedPatternDetected(let pattern):
            return "Cloud escalation blocked: Unredacted \(pattern) detected in payload. Fail-closed privacy active."
        }
    }
}

public enum HybridPolicyRouter {
    /// Validates that an input payload is airlock-verified, paired with an encrypted vault,
    /// and contains zero unredacted PII patterns before allowing cloud dispatch.
    public static func assertSafeForCloudDispatch(
        text: String,
        vaultExists: Bool,
        airlockVerified: Bool
    ) throws {
        guard vaultExists else {
            throw PolicyRoutingViolationError.unencryptedPayloadBlocked
        }

        guard airlockVerified else {
            throw PolicyRoutingViolationError.unverifiedAirlockBlocked
        }

        let rawPiiIndicators: [(label: String, pattern: String)] = [
            ("SSN", "\\b\\d{3}-\\d{2}-\\d{4}\\b"),
            ("phone number", "(?:\\+?1[-.\\s]?)?\\(?\\d{3}\\)?[-.\\s]?\\d{3}[-.\\s]?\\d{4}\\b"),
            ("email address", "[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}"),
            ("unredacted policy ID", "\\b(?:HO3|POL|CLM)[-_]?\\d{5,8}\\b"),
            ("street address", "\\b\\d{1,5}\\s+(?:[A-Z][a-zA-Z0-9'.-]+\\s+){1,3}(?:Street|Terrace|Avenue|Road|Drive|Lane|Boulevard|Court|Way|Plaza)\\b")
        ]

        for (label, pattern) in rawPiiIndicators {
            if let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) {
                let range = NSRange(text.startIndex..<text.endIndex, in: text)
                if regex.firstMatch(in: text, options: [], range: range) != nil {
                    throw PolicyRoutingViolationError.unredactedPatternDetected(label)
                }
            }
        }
    }
}
