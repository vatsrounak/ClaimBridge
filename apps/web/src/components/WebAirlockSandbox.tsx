import { useState, useEffect } from 'react';
import type { FC } from 'react';
import {
  Shield,
  ShieldAlert,
  Unlock,
  Sparkles,
  ArrowRight,
  CheckCircle,
} from 'lucide-react';
import {
  runWebAirlock,
  checkChromeNanoAvailability,
} from '../ai/hybridEngine.ts';
import {
  encryptPiiMap,
  decryptPiiVault,
  rehydrateText,
} from '../crypto/piiVault.ts';
import { Claim, EncryptedPiiVault } from '../types.ts';

const SAMPLE_FIELD_NOTES = [
  {
    title: 'Hail Storm Roof Impact',
    rawText:
      'Met with homeowner John Doe at 1042 Maple Drive, Denver CO 80203. Policy HO3-847291. Inspected south roof slope and noted 15 square hail puncture damage. Attic inspection shows active water drip penetrating master bedroom drywall ceiling. Contact phone (303) 555-0199. Immediate emergency tarping needed.',
  },
  {
    title: 'Frozen Pipe Burst & Floor Seepage',
    rawText:
      'Inspected residence of Sarah Jenkins at 512 Birch Lane, Minneapolis MN 55401 under policy HO3-492810. Supply line in second floor master bathroom burst during polar vortex freeze. Hardwood flooring in hallway cupping severely. Reached policyholder at sjenkins@example.com.',
  },
  {
    title: 'Windstorm Exterior Collapse',
    rawText:
      'Site inspection for Robert Chen located at 893 Elm Court, Austin TX 78701. Policy identifier HO3-319024. 70 mph straight-line wind gusts fractured north boundary privacy fence and tore gutter downspout. Homeowner mobile is 512-555-0144.',
  },
];

interface WebAirlockSandboxProps {
  passphrase: string;
  onPromoteClaim: (claim: Claim) => void;
  onRecordTelemetry: (event: any) => void;
}

export const WebAirlockSandbox: FC<WebAirlockSandboxProps> = ({
  passphrase,
  onPromoteClaim,
  onRecordTelemetry,
}) => {
  const [inputText, setInputText] = useState(SAMPLE_FIELD_NOTES[0].rawText);
  const [isNanoAvailable, setIsNanoAvailable] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Results
  const [redactedText, setRedactedText] = useState<string | null>(null);
  const [extractedMap, setExtractedMap] = useState<Record<string, string> | null>(null);
  const [vault, setVault] = useState<EncryptedPiiVault | null>(null);
  const [rehydratedOutput, setRehydratedOutput] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'redacted' | 'map' | 'vault' | 'rehydrate'>('redacted');
  const [testPassphrase, setTestPassphrase] = useState<string>(passphrase);
  const [decryptError, setDecryptError] = useState<string | null>(null);

  useEffect(() => {
    checkChromeNanoAvailability().then(setIsNanoAvailable);
  }, []);

  const handleRunAirlock = async () => {
    setIsRunning(true);
    setRedactedText(null);
    setExtractedMap(null);
    setVault(null);
    setRehydratedOutput(null);
    setDecryptError(null);

    try {
      // 1. Run On-Device Privacy Airlock
      const airlockResult = await runWebAirlock(inputText);
      setRedactedText(airlockResult.redactedText);
      setExtractedMap(airlockResult.piiMap);

      // 2. Encrypt PII Vault using PBKDF2 + AES-GCM
      const encryptedVault = await encryptPiiMap(
        airlockResult.piiMap,
        passphrase || 'STORM-2026-VAULT'
      );
      setVault(encryptedVault);

      // 3. Record Telemetry Event
      onRecordTelemetry({
        id: `tel_${Date.now()}`,
        timestamp: new Date().toISOString(),
        platform: 'web',
        stage: 'airlock',
        requestedMode: 'ONLY_ON_DEVICE',
        actualInferenceSource: airlockResult.provenance.inferenceSource,
        modelLabel: airlockResult.provenance.modelLabel,
        latencyMs: airlockResult.provenance.latencyMs,
        bytesSentToCloud: 0,
        piiEntitiesShielded: Object.keys(airlockResult.piiMap).length,
      });
    } catch (err: any) {
      console.error('Airlock failed:', err);
    } finally {
      setIsRunning(false);
    }
  };

  const handleTestDecrypt = async () => {
    if (!vault) return;
    setDecryptError(null);
    try {
      const decrypted = await decryptPiiVault(vault, testPassphrase);
      if (redactedText) {
        const rehydrated = rehydrateText(redactedText, decrypted);
        setRehydratedOutput(rehydrated);
      }
    } catch {
      setDecryptError('Authentication failed: Passphrase incorrect or ciphertext tampered.');
      setRehydratedOutput(null);
    }
  };

  const handlePromoteToQueue = () => {
    if (!redactedText || !vault) return;
    const newClaimId = `clm_web_${Date.now().toString().slice(-6)}`;
    const newClaim: Claim = {
      claimId: newClaimId,
      workspaceId: 'demo-storm-nov2026',
      createdByUid: 'anon_chrome_adjuster',
      sourcePlatform: 'web',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'triaged_offline',
      sanitizedNote: redactedText,
      encryptedPiiVault: vault,
      fieldTriage: {
        perilCategory: 'wind_hail',
        severity: 'high',
        affectedAreas: [
          {
            room: 'Exterior Structure',
            element: 'Roof & Siding Assembly',
            observation: 'Storm-related impact observed during on-device inspection.',
          },
        ],
        missingEvidenceNudges: [
          'Verify attic moisture penetration with calibrated probe',
          'Document boundary perimeter fence line damage',
        ],
        estimatedUrgencyHours: 24,
        aiProvenance: {
          platform: 'web',
          inferenceSource: isNanoAvailable ? 'ON_DEVICE' : 'LOCAL_DETERMINISTIC_FALLBACK',
          modelLabel: isNanoAvailable ? 'Chrome Gemini Nano' : 'Deterministic Local Sanitizer',
          latencyMs: 120,
          bytesSentToCloud: 0,
        },
      },
    };

    onPromoteClaim(newClaim);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6 max-w-5xl mx-auto">
      {/* Overview Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">
                Interactive On-Device Privacy Airlock Sandbox
              </h1>
              <p className="text-xs text-slate-400">
                Execute client-side PII token substitution and PBKDF2/AES-GCM vault encryption in Chrome
              </p>
            </div>
          </div>

          <div>
            {isNanoAvailable ? (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Chrome Gemini Nano Active
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-cyan-400" />
                Deterministic Local Sanitizer (Fail-Closed)
              </span>
            )}
          </div>
        </div>

        {/* Preset Sample Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 font-medium">Load Synthetic Sample:</span>
          {SAMPLE_FIELD_NOTES.map((sample, idx) => (
            <button
              key={idx}
              onClick={() => setInputText(sample.rawText)}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-all"
            >
              {sample.title}
            </button>
          ))}
        </div>
      </div>

      {/* Editor & Execution Panel */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Raw Adjuster Field Observation (Contains Homeowner PII)
          </label>
          <span className="text-[11px] text-amber-400 font-mono flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            NEVER transmitted to cloud
          </span>
        </div>

        <textarea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          rows={4}
          className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-white font-mono leading-relaxed focus:outline-none focus:border-cyan-500 transition-colors"
          placeholder="Enter raw field observation notes containing homeowner names, addresses, phones..."
        />

        <div className="flex items-center justify-between pt-2">
          <div className="text-xs text-slate-400">
            Passphrase for Vault: <code className="text-cyan-300 font-mono">{passphrase || 'STORM-2026-VAULT'}</code>
          </div>
          <button
            onClick={handleRunAirlock}
            disabled={isRunning || !inputText.trim()}
            className="px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-lg shadow-cyan-500/20 flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <Shield className="w-4 h-4 text-white" />
            {isRunning ? 'Processing On-Device...' : 'Execute On-Device Airlock'}
          </button>
        </div>
      </div>

      {/* Results Workspace */}
      {vault && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">
                Airlock Execution Output & Cryptographic Vault
              </h2>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-1">
              <button
                onClick={() => setActiveTab('redacted')}
                className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                  activeTab === 'redacted'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Sanitized Text
              </button>
              <button
                onClick={() => setActiveTab('map')}
                className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                  activeTab === 'map'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                PII Token Map ({Object.keys(extractedMap || {}).length})
              </button>
              <button
                onClick={() => setActiveTab('vault')}
                className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                  activeTab === 'vault'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                AES-GCM Wire Vault
              </button>
              <button
                onClick={() => setActiveTab('rehydrate')}
                className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                  activeTab === 'rehydrate'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Test In-Memory Decrypt
              </button>
            </div>
          </div>

          {/* Tab 1: Sanitized Text */}
          {activeTab === 'redacted' && (
            <div className="space-y-3">
              <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 leading-relaxed font-sans">
                {redactedText}
              </div>
              <p className="text-[11px] text-slate-400">
                All PII has been replaced with non-invertible tokens. This text is safe for cloud storage or model synthesis.
              </p>
            </div>
          )}

          {/* Tab 2: PII Map */}
          {activeTab === 'map' && extractedMap && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.entries(extractedMap).map(([token, val]) => (
                  <div
                    key={token}
                    className="p-2.5 rounded bg-slate-950 border border-slate-800 text-xs flex items-center justify-between"
                  >
                    <span className="font-mono text-cyan-400 font-semibold">{token}</span>
                    <span className="text-slate-200">{val}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 3: Encrypted Vault Wire Representation */}
          {activeTab === 'vault' && (
            <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 space-y-2 font-mono text-[11px]">
              <div>
                <span className="text-slate-400">Algorithm: </span>
                <span className="text-cyan-400">{vault.algorithm}</span> (KDF: {vault.kdf}, {vault.iterations.toLocaleString()} rounds)
              </div>
              <div>
                <span className="text-slate-400">Salt (Base64): </span>
                <span className="text-slate-300 break-all">{vault.saltB64}</span>
              </div>
              <div>
                <span className="text-slate-400">IV / Nonce (Base64): </span>
                <span className="text-slate-300 break-all">{vault.ivB64}</span>
              </div>
              <div>
                <span className="text-slate-400">Ciphertext + Tag (Base64): </span>
                <span className="text-emerald-400 break-all">{vault.ciphertextB64}</span>
              </div>
            </div>
          )}

          {/* Tab 4: In-Memory Rehydration Test */}
          {activeTab === 'rehydrate' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={testPassphrase}
                  onChange={(e) => setTestPassphrase(e.target.value)}
                  placeholder="Enter workspace passphrase"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                />
                <button
                  onClick={handleTestDecrypt}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Decrypt & Rehydrate
                </button>
              </div>

              {decryptError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {decryptError}
                </div>
              )}

              {rehydratedOutput && (
                <div className="p-4 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-xs text-emerald-100 leading-relaxed font-sans">
                  {rehydratedOutput}
                </div>
              )}
            </div>
          )}

          {/* Promote to Queue Button */}
          <div className="pt-3 border-t border-slate-800 flex justify-end">
            <button
              onClick={handlePromoteToQueue}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-blue-500/20 flex items-center gap-2"
            >
              <span>Promote to Active Claims Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
