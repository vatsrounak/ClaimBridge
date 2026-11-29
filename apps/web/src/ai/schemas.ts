/**
 * JSON schemas for Chrome Prompt API (responseConstraint) and Cloud Gemini (responseSchema).
 * Synchronized with shared/schemas/.
 */

export const DAMAGE_TICKET_SCHEMA = {
  type: 'object',
  properties: {
    perilCategory: {
      type: 'string',
      enum: [
        'wind_hail',
        'water_intrusion',
        'fire_smoke',
        'structural',
        'vandalism_theft',
        'other'
      ],
      description: 'Primary peril category identified from physical damage.'
    },
    severity: {
      type: 'string',
      enum: ['critical', 'high', 'moderate', 'low'],
      description: 'Damage severity level.'
    },
    affectedAreas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          room: { type: 'string' },
          element: { type: 'string' },
          observation: { type: 'string' }
        },
        required: ['room', 'element', 'observation']
      }
    },
    missingEvidenceNudges: {
      type: 'array',
      items: { type: 'string' },
      description: 'Recommendations for evidence to collect before leaving site.'
    },
    estimatedUrgencyHours: {
      type: 'integer',
      description: 'Hours within which mitigation should occur.'
    }
  },
  required: [
    'perilCategory',
    'severity',
    'affectedAreas',
    'missingEvidenceNudges',
    'estimatedUrgencyHours'
  ]
};

export const DESK_TRIAGE_SCHEMA = {
  type: 'object',
  properties: {
    oneLineBrief: {
      type: 'string',
      description: 'Concise 1-sentence summary of property damage and urgency.'
    },
    priorityScore: {
      type: 'integer',
      description: 'Urgency rating from 0 to 100.'
    },
    recommendedPolicyId: {
      type: 'string',
      description: 'Policy form identifier (e.g. policy-ho3-standard).'
    },
    underwriterFlags: {
      type: 'array',
      items: { type: 'string' }
    }
  },
  required: [
    'oneLineBrief',
    'priorityScore',
    'recommendedPolicyId',
    'underwriterFlags'
  ]
};

export const COVERAGE_MEMO_SCHEMA = {
  type: 'object',
  properties: {
    policyId: { type: 'string' },
    determination: {
      type: 'string',
      enum: [
        'COVERED',
        'LIKELY_COVERED_PENDING_INSPECTION',
        'INVESTIGATION_REQUIRED',
        'EXCLUDED',
        'PARTIALLY_COVERED'
      ]
    },
    summarySanitized: { type: 'string' },
    clauseCitations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          section: { type: 'string' },
          clauseTitle: { type: 'string' },
          relevance: { type: 'string' },
          status: {
            type: 'string',
            enum: ['supports_coverage', 'requires_verification', 'limits_or_excludes']
          }
        },
        required: ['section', 'clauseTitle', 'relevance', 'status']
      }
    },
    repairScopeItems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          item: { type: 'string' },
          category: {
            type: 'string',
            enum: ['Mitigation', 'Interior', 'Exterior', 'Structural', 'Contents']
          },
          estRangeUsd: { type: 'string' }
        },
        required: ['item', 'category', 'estRangeUsd']
      }
    },
    adjusterNextActions: {
      type: 'array',
      items: { type: 'string' }
    }
  },
  required: [
    'policyId',
    'determination',
    'summarySanitized',
    'clauseCitations',
    'repairScopeItems',
    'adjusterNextActions'
  ]
};
