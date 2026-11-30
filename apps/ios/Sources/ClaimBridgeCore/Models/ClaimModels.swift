import Foundation

public enum PerilCategory: String, Codable, CaseIterable {
    case windHail = "wind_hail"
    case waterIntrusion = "water_intrusion"
    case fireSmoke = "fire_smoke"
    case structural = "structural"
    case vandalismTheft = "vandalism_theft"
    case other = "other"

    public var displayName: String {
        switch self {
        case .windHail: return "Wind & Hail"
        case .waterIntrusion: return "Water Intrusion"
        case .fireSmoke: return "Fire & Smoke"
        case .structural: return "Structural Collapse"
        case .vandalismTheft: return "Vandalism & Theft"
        case .other: return "Other Peril"
        }
    }
}

public enum ClaimSeverity: String, Codable, CaseIterable {
    case critical = "critical"
    case high = "high"
    case moderate = "moderate"
    case low = "low"

    public var displayName: String {
        rawValue.uppercased()
    }
}

public enum ClaimStatus: String, Codable, CaseIterable {
    case triagedOffline = "triaged_offline"
    case synced = "synced"
    case underReview = "under_review"
    case coverageSynthesized = "coverage_synthesized"

    public var displayName: String {
        switch self {
        case .triagedOffline: return "Queued Offline"
        case .synced: return "Synced"
        case .underReview: return "Under Review"
        case .coverageSynthesized: return "Synthesized"
        }
    }
}

public enum InferenceSource: String, Codable {
    case onDevice = "ON_DEVICE"
    case inCloud = "IN_CLOUD"
    case localDeterministicFallback = "LOCAL_DETERMINISTIC_FALLBACK"
}

public struct AiProvenance: Codable, Equatable {
    public let platform: String
    public let inferenceSource: InferenceSource
    public let modelLabel: String
    public let latencyMs: Int
    public let bytesSentToCloud: Int
    public let inputTokensApprox: Int?

    public init(
        platform: String = "ios",
        inferenceSource: InferenceSource,
        modelLabel: String,
        latencyMs: Int,
        bytesSentToCloud: Int = 0,
        inputTokensApprox: Int? = nil
    ) {
        self.platform = platform
        self.inferenceSource = inferenceSource
        self.modelLabel = modelLabel
        self.latencyMs = latencyMs
        self.bytesSentToCloud = bytesSentToCloud
        self.inputTokensApprox = inputTokensApprox
    }
}

public struct AffectedArea: Codable, Equatable {
    public let room: String
    public let element: String
    public let observation: String

    public init(room: String, element: String, observation: String) {
        self.room = room
        self.element = element
        self.observation = observation
    }
}

public struct FieldDamageTicket: Codable, Equatable {
    public let perilCategory: PerilCategory
    public let severity: ClaimSeverity
    public let affectedAreas: [AffectedArea]
    public let missingEvidenceNudges: [String]
    public let estimatedUrgencyHours: Int
    public let aiProvenance: AiProvenance?

    public init(
        perilCategory: PerilCategory,
        severity: ClaimSeverity,
        affectedAreas: [AffectedArea],
        missingEvidenceNudges: [String],
        estimatedUrgencyHours: Int,
        aiProvenance: AiProvenance? = nil
    ) {
        self.perilCategory = perilCategory
        self.severity = severity
        self.affectedAreas = affectedAreas
        self.missingEvidenceNudges = missingEvidenceNudges
        self.estimatedUrgencyHours = estimatedUrgencyHours
        self.aiProvenance = aiProvenance
    }
}

public struct DeskTriageSummary: Codable, Equatable {
    public let oneLineBrief: String
    public let priorityScore: Int
    public let recommendedPolicyId: String
    public let underwriterFlags: [String]
    public let aiProvenance: AiProvenance?

    public init(
        oneLineBrief: String,
        priorityScore: Int,
        recommendedPolicyId: String,
        underwriterFlags: [String],
        aiProvenance: AiProvenance? = nil
    ) {
        self.oneLineBrief = oneLineBrief
        self.priorityScore = priorityScore
        self.recommendedPolicyId = recommendedPolicyId
        self.underwriterFlags = underwriterFlags
        self.aiProvenance = aiProvenance
    }
}

public struct ClauseCitation: Codable, Equatable {
    public let section: String
    public let clauseTitle: String
    public let relevance: String
    public let status: String // "supports_coverage" | "requires_verification" | "limits_or_excludes"
    public let verificationStatus: String? // "VERIFIED" | "UNVERIFIED_CITATION"

    public init(
        section: String,
        clauseTitle: String,
        relevance: String,
        status: String,
        verificationStatus: String? = nil
    ) {
        self.section = section
        self.clauseTitle = clauseTitle
        self.relevance = relevance
        self.status = status
        self.verificationStatus = verificationStatus
    }
}

public struct RepairScopeItem: Codable, Equatable {
    public let item: String
    public let category: String
    public let estRangeUsd: String

    public init(item: String, category: String, estRangeUsd: String) {
        self.item = item
        self.category = category
        self.estRangeUsd = estRangeUsd
    }
}

public struct CloudCoverageMemo: Codable, Equatable {
    public let policyId: String
    public let determination: String
    public let summarySanitized: String
    public let clauseCitations: [ClauseCitation]
    public let repairScopeItems: [RepairScopeItem]
    public let adjusterNextActions: [String]
    public let aiProvenance: AiProvenance?

    public init(
        policyId: String,
        determination: String,
        summarySanitized: String,
        clauseCitations: [ClauseCitation],
        repairScopeItems: [RepairScopeItem],
        adjusterNextActions: [String],
        aiProvenance: AiProvenance? = nil
    ) {
        self.policyId = policyId
        self.determination = determination
        self.summarySanitized = summarySanitized
        self.clauseCitations = clauseCitations
        self.repairScopeItems = repairScopeItems
        self.adjusterNextActions = adjusterNextActions
        self.aiProvenance = aiProvenance
    }
}

public struct Claim: Identifiable, Codable, Equatable {
    public var id: String { claimId }
    public let claimId: String
    public let workspaceId: String
    public internal(set) var createdByUid: String
    public let sourcePlatform: String
    public let createdAt: String
    public var updatedAt: String
    public var status: ClaimStatus
    public var sanitizedNote: String
    public var airlockVerified: Bool
    public var requiresManualReview: Bool?
    public var encryptedPiiVault: EncryptedPiiVault
    public var fieldTriage: FieldDamageTicket?
    public var deskTriage: DeskTriageSummary?
    public var coverageAnalysis: CloudCoverageMemo?

    public init(
        claimId: String,
        workspaceId: String,
        createdByUid: String,
        sourcePlatform: String = "ios",
        createdAt: String,
        updatedAt: String,
        status: ClaimStatus,
        sanitizedNote: String,
        airlockVerified: Bool = true,
        requiresManualReview: Bool? = false,
        encryptedPiiVault: EncryptedPiiVault,
        fieldTriage: FieldDamageTicket? = nil,
        deskTriage: DeskTriageSummary? = nil,
        coverageAnalysis: CloudCoverageMemo? = nil
    ) {
        self.claimId = claimId
        self.workspaceId = workspaceId
        self.createdByUid = createdByUid
        self.sourcePlatform = sourcePlatform
        self.createdAt = createdAt
        self.updatedAt = updatedAt
        self.status = status
        self.sanitizedNote = sanitizedNote
        self.airlockVerified = airlockVerified
        self.requiresManualReview = requiresManualReview
        self.encryptedPiiVault = encryptedPiiVault
        self.fieldTriage = fieldTriage
        self.deskTriage = deskTriage
        self.coverageAnalysis = coverageAnalysis
    }
}

public struct TelemetryEvent: Identifiable, Codable, Equatable {
    public let id: String
    public let timestamp: String
    public let platform: String
    public let stage: String
    public let requestedMode: String
    public let actualInferenceSource: InferenceSource
    public let modelLabel: String
    public let latencyMs: Int
    public let bytesSentToCloud: Int
    public let piiEntitiesShielded: Int

    public init(
        id: String = "tel_\(UUID().uuidString.prefix(8))",
        timestamp: String = ISO8601DateFormatter().string(from: Date()),
        platform: String = "ios",
        stage: String,
        requestedMode: String,
        actualInferenceSource: InferenceSource,
        modelLabel: String,
        latencyMs: Int,
        bytesSentToCloud: Int = 0,
        piiEntitiesShielded: Int = 0
    ) {
        self.id = id
        self.timestamp = timestamp
        self.platform = platform
        self.stage = stage
        self.requestedMode = requestedMode
        self.actualInferenceSource = actualInferenceSource
        self.modelLabel = modelLabel
        self.latencyMs = latencyMs
        self.bytesSentToCloud = bytesSentToCloud
        self.piiEntitiesShielded = piiEntitiesShielded
    }
}
