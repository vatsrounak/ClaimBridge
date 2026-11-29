import Foundation

public enum FieldTriageService {

    /// Generates structured Field Damage Ticket and missing-evidence nudges locally.
    /// Runs strictly on-device with 0 B network payload.
    /// Reports authentic `.localDeterministicFallback` provenance (never claims Apple Foundation Models unless invoked via FirebaseAI / SystemLanguageModel).
    public static func triageClaim(sanitizedNote: String) -> FieldDamageTicket {
        let startTime = CFAbsoluteTimeGetCurrent()
        let lower = sanitizedNote.lowercased()

        // 1. Peril Classification
        let peril: PerilCategory
        if lower.contains("hail") || lower.contains("shingle") || lower.contains("wind") || lower.contains("roof") {
            peril = .windHail
        } else if lower.contains("pipe") || lower.contains("water") || lower.contains("leak") || lower.contains("burst") || lower.contains("drip") {
            peril = .waterIntrusion
        } else if lower.contains("fire") || lower.contains("smoke") || lower.contains("burn") {
            peril = .fireSmoke
        } else if lower.contains("stud") || lower.contains("collapse") || lower.contains("framing") {
            peril = .structural
        } else {
            peril = .other
        }

        // 2. Severity & Urgency
        let severity: ClaimSeverity
        let urgencyHours: Int
        if lower.contains("sag") || lower.contains("active drip") || lower.contains("collapse") || lower.contains("puncture") {
            severity = .critical
            urgencyHours = 24
        } else if lower.contains("burst") || lower.contains("shear") || lower.contains("fracture") || lower.contains("shattered") {
            severity = .high
            urgencyHours = 48
        } else {
            severity = .moderate
            urgencyHours = 72
        }

        // 3. Affected Areas
        var affectedAreas: [AffectedArea] = []
        if lower.contains("roof") || lower.contains("shingle") {
            affectedAreas.append(AffectedArea(
                room: "Roof Assembly",
                element: "Exterior Shingles & Decking",
                observation: "Impact damage and moisture penetration observed."
            ))
        }
        if lower.contains("bedroom") || lower.contains("ceiling") || lower.contains("drywall") {
            affectedAreas.append(AffectedArea(
                room: "Living Space / Bedroom",
                element: "Drywall Ceiling & Subfloor",
                observation: "Water intrusion damage and moisture retention observed."
            ))
        }
        if lower.contains("kitchen") || lower.contains("cabinet") || lower.contains("sink") {
            affectedAreas.append(AffectedArea(
                room: "Kitchen Area",
                element: "Hardwood & Cabinet Assembly",
                observation: "Supply line shear and hardwood cupping detected."
            ))
        }
        if lower.contains("siding") || lower.contains("wall") || lower.contains("stud") {
            affectedAreas.append(AffectedArea(
                room: "Exterior Envelope",
                element: "Wall Sheathing & Framing",
                observation: "Structural impact fracture and cladding displacement."
            ))
        }

        if affectedAreas.isEmpty {
            affectedAreas.append(AffectedArea(
                room: "Main Structure",
                element: "Building Envelope",
                observation: "Damage recorded during initial adjuster field inspection."
            ))
        }

        // 4. Missing-Evidence Nudges (Adjuster Guidance)
        var nudges: [String] = []
        if peril == .windHail {
            nudges.append("Inspect attic decking directly above impact zone for hidden puncture points.")
            nudges.append("Take moisture meter readings on drywall framing in adjacent rooms.")
        } else if peril == .waterIntrusion {
            nudges.append("Probe hardwood floor perimeter to map moisture migration boundaries.")
            nudges.append("Photograph plumbing fitting serial number to check manufacturer recalls.")
        } else {
            nudges.append("Photograph exterior elevation angles from four cardinal directions.")
            nudges.append("Verify circuit breaker status if electrical fixtures were wetted.")
        }

        let elapsedMs = Int(((CFAbsoluteTimeGetCurrent() - startTime) * 1000.0).rounded())

        let provenance = AiProvenance(
            platform: "ios",
            inferenceSource: .localDeterministicFallback,
            modelLabel: "Local Deterministic Field Triage",
            latencyMs: max(elapsedMs, 0),
            bytesSentToCloud: 0,
            inputTokensApprox: Int(Double(sanitizedNote.count) / 4.0)
        )

        return FieldDamageTicket(
            perilCategory: peril,
            severity: severity,
            affectedAreas: affectedAreas,
            missingEvidenceNudges: nudges,
            estimatedUrgencyHours: urgencyHours,
            aiProvenance: provenance
        )
    }
}
