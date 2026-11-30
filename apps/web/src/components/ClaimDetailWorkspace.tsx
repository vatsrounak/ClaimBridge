import { useState } from 'react';
import type { Claim } from '../types.ts';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  AlertTriangle,
  Lightbulb,
  Cpu,
  Clock,
  Sparkles,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle,
} from 'lucide-react';
import { PolicySynthesisPanel } from './PolicySynthesisPanel.tsx';
import { rehydrateText } from '../crypto/piiVault.ts';

interface ClaimDetailWorkspaceProps {
  claim: Claim;
  origin: 'starter' | 'synced' | 'local';
  cloudAiConfigured: boolean;
  isVaultUnlocked: boolean;
  unlockedPiiMap: Record<string, string> | null;
  onOpenPassphraseModal: () => void;
  onRunDeskTriage: (claimId: string) => Promise<void>;
  onRunPolicySynthesis: (claimId: string) => Promise<void>;
  isProcessingTriage: boolean;
  isProcessingSynthesis: boolean;
  isOnline: boolean;
  actionError?: string | null;
}

export const ClaimDetailWorkspace: React.FC<ClaimDetailWorkspaceProps> = ({
  claim,
  origin,
  cloudAiConfigured,
  isVaultUnlocked,
  unlockedPiiMap,
  onOpenPassphraseModal,
  onRunDeskTriage,
  onRunPolicySynthesis,
  isProcessingTriage,
  isProcessingSynthesis,
  isOnline,
  actionError,
}) => {
  const [viewMode, setViewMode] = useState<'sanitized' | 'rehydrated'>(
    'sanitized'
  );

  const rehydratedContent =
    isVaultUnlocked && unlockedPiiMap
      ? rehydrateText(claim.sanitizedNote, unlockedPiiMap)
      : null;

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2.5">
          <ShieldAlert className="w-4 h-4 text-red-400 flex-shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-white font-mono tracking-tight">
                {claim.claimId}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Workspace: {claim.workspaceId}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300">
                {claim.sourcePlatform === 'ios' ? 'iOS Field App' : 'Chrome Web'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300">
                {origin === 'starter' ? 'Starter sample' : origin === 'synced' ? 'Received from Firestore' : 'Local claim'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Field inspection recorded on {new Date(claim.createdAt).toLocaleString()} • Last updated{' '}
              {new Date(claim.updatedAt).toLocaleTimeString()}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(!claim.deskTriage || origin === 'starter') && (
              <button
                onClick={() => onRunDeskTriage(claim.claimId)}
                disabled={isProcessingTriage || !claim.airlockVerified}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium border border-slate-700 flex items-center gap-2 transition-all disabled:opacity-50"
              >
                <Cpu className="w-4 h-4 text-cyan-400" />
                {isProcessingTriage ? 'Triaging...' : 'Run Desk Triage'}
              </button>
            )}

            {cloudAiConfigured && (!claim.coverageAnalysis || origin === 'starter') && (
              <button
                onClick={() => onRunPolicySynthesis(claim.claimId)}
                disabled={isProcessingSynthesis || !claim.airlockVerified || !isOnline}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-500/20 flex items-center gap-2 transition-all disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-white" />
                {isProcessingSynthesis ? 'Synthesizing HO-3...' : 'Run Policy Synthesis'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300">
            {claim.airlockVerified ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>PII Airlock:</span>
                <strong className="text-emerald-400">Airlock Verified (Local Vault)</strong>
              </>
            ) : (
              <>
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>PII Airlock:</span>
                <strong className="text-amber-400">Manual Review Required (Cloud Blocked)</strong>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300">
            <Lock className="w-3.5 h-3.5 text-blue-400" />
            <span>Vault:</span>
            <strong className="text-slate-200">
              {claim.encryptedPiiVault.algorithm} ({claim.encryptedPiiVault.entityCount} entities)
            </strong>
          </div>
          {claim.fieldTriage?.aiProvenance && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-purple-400" />
              <span>Field triage:</span>
              <strong className="text-purple-300">
                {claim.fieldTriage.aiProvenance.inferenceSource} ({claim.fieldTriage.aiProvenance.modelLabel})
              </strong>
            </div>
          )}
          {claim.deskTriage?.aiProvenance && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Desk triage:</span>
              <strong className="text-cyan-300">
                {claim.deskTriage.aiProvenance.modelLabel} · {claim.deskTriage.aiProvenance.latencyMs} ms · {claim.deskTriage.aiProvenance.bytesSentToCloud} B AI input to cloud
              </strong>
            </div>
          )}
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Adjuster Field Observation</h2>
            {viewMode === 'sanitized' ? (
              <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-blue-500/10 text-blue-400 border border-blue-500/20">
                SANITIZED CLOUD-SAFE VIEW
              </span>
            ) : (
              <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                REHYDRATED LOCAL MEMORY VIEW
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isVaultUnlocked ? (
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-1">
                <button
                  onClick={() => setViewMode('sanitized')}
                  className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-all ${
                    viewMode === 'sanitized'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Sanitized
                </button>
                <button
                  onClick={() => setViewMode('rehydrated')}
                  className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-all ${
                    viewMode === 'rehydrated'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Rehydrated
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenPassphraseModal}
                className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 text-amber-300 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                Unlock PII Vault
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          {viewMode === 'sanitized' || !rehydratedContent ? (
            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800/80 text-sm text-slate-300 leading-relaxed font-sans">
              {claim.sanitizedNote}
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-sm text-emerald-100 leading-relaxed font-sans">
              {rehydratedContent}
            </div>
          )}
        </div>

        {isVaultUnlocked && unlockedPiiMap && (
          <div className="mt-4 pt-4 border-t border-slate-800">
            <h4 className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
              <Unlock className="w-3.5 h-3.5 text-emerald-400" />
              Decrypted Vault Tokens (In-Memory Only):
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {Object.entries(unlockedPiiMap).map(([token, val]) => (
                <div
                  key={token}
                  className="p-2 rounded bg-slate-950 border border-slate-800 text-xs"
                >
                  <span className="font-mono text-cyan-400 font-semibold block">
                    {token}
                  </span>
                  <span className="text-slate-200">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {claim.fieldTriage && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Field Damage Ticket
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                Est. Urgency:
              </span>
              <span className="text-xs font-semibold text-white px-2 py-0.5 rounded bg-slate-800 font-mono">
                {claim.fieldTriage.estimatedUrgencyHours} Hours
              </span>
            </div>
          </div>

          {claim.fieldTriage.missingEvidenceNudges &&
            claim.fieldTriage.missingEvidenceNudges.length > 0 && (
              <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>On-Device Adjuster Nudges (Missing Evidence Detected):</span>
                </div>
                <ul className="space-y-1 text-xs text-amber-200/90 pl-6 list-disc">
                  {claim.fieldTriage.missingEvidenceNudges.map((nudge, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {nudge}
                    </li>
                  ))}
                </ul>
              </div>
            )}

          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
              Affected Structures & Assemblies
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {claim.fieldTriage.affectedAreas.map((area, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-white">
                      {area.room}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                      {area.element}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {area.observation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {claim.deskTriage && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400" />
              Desk Triage Synthesis
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Priority Score:</span>
              <span className="text-xs font-bold text-cyan-400 px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/20 font-mono">
                {claim.deskTriage.priorityScore}/100
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed italic bg-slate-950 p-3 rounded-lg border border-slate-800">
            "{claim.deskTriage.oneLineBrief}"
          </p>

          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
              Underwriter Attention Flags
            </h3>
            <div className="flex flex-wrap gap-2">
              {claim.deskTriage.underwriterFlags.map((flag, idx) => (
                <span
                  key={idx}
                  className="text-xs px-2.5 py-1 rounded-md bg-slate-950 border border-slate-800 text-slate-300 flex items-center gap-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5 text-blue-400" />
                  {flag}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {claim.coverageAnalysis ? (
        <PolicySynthesisPanel memo={claim.coverageAnalysis} />
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg text-center space-y-3">
          <Sparkles className="w-8 h-8 text-blue-400 mx-auto" />
          <h3 className="text-sm font-semibold text-white">
            Cloud Policy Synthesis Pending
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {cloudAiConfigured
              ? 'Analyze the reviewed note against the sample HO-3 policy and check the returned citations.'
              : 'Live Cloud Gemini requires Firebase AI Logic and App Check. Open a starter sample to see an example coverage memo.'}
          </p>
          {cloudAiConfigured && (
          <button
            onClick={() => onRunPolicySynthesis(claim.claimId)}
            disabled={isProcessingSynthesis || !claim.airlockVerified || !isOnline}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-500/20 inline-flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4 text-white" />
            {isProcessingSynthesis ? 'Synthesizing HO-3 Policy...' : 'Run Deep Policy Synthesis'}
          </button>
          )}
        </div>
      )}
    </div>
  );
};
