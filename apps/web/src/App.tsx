import { useState, useEffect } from 'react';
import { Claim, TelemetryEvent } from './types.ts';
import { PRESEEDED_CLAIMS } from './data/preseededClaims.ts';
import { POLICY_HO3_FIXTURE_SUMMARY } from './data/policyHo3.ts';
import { Header } from './components/Header.tsx';
import { ClaimQueueSidebar } from './components/ClaimQueueSidebar.tsx';
import { ClaimDetailWorkspace } from './components/ClaimDetailWorkspace.tsx';
import { WebAirlockSandbox } from './components/WebAirlockSandbox.tsx';
import { HybridTelemetryDrawer } from './components/HybridTelemetryDrawer.tsx';
import { PassphraseModal } from './components/PassphraseModal.tsx';
import { decryptPiiVault } from './crypto/piiVault.ts';
import { runDeskTriage, runDeepPolicySynthesis } from './ai/hybridEngine.ts';

const INITIAL_TELEMETRY: TelemetryEvent[] = [
  {
    id: 'tel_init_001',
    timestamp: '2026-11-28T14:30:00Z',
    platform: 'ios',
    stage: 'airlock',
    requestedMode: 'ONLY_ON_DEVICE',
    actualInferenceSource: 'ON_DEVICE',
    modelLabel: 'Apple Foundation Models',
    latencyMs: 380,
    bytesSentToCloud: 0,
    piiEntitiesShielded: 3,
  },
  {
    id: 'tel_init_002',
    timestamp: '2026-11-28T14:31:15Z',
    platform: 'ios',
    stage: 'desk_triage',
    requestedMode: 'PREFER_ON_DEVICE',
    actualInferenceSource: 'ON_DEVICE',
    modelLabel: 'Apple Foundation Models',
    latencyMs: 410,
    bytesSentToCloud: 0,
    piiEntitiesShielded: 0,
  },
];

export default function App() {
  const [claims, setClaims] = useState<Claim[]>(PRESEEDED_CLAIMS);
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(
    PRESEEDED_CLAIMS[0]?.claimId || null
  );
  const [activeView, setActiveView] = useState<'queue' | 'sandbox'>('queue');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  // Cryptographic Vault State
  const [passphrase, setPassphrase] = useState<string>('STORM-2026-VAULT');
  const [isVaultUnlocked, setIsVaultUnlocked] = useState<boolean>(false);
  const [unlockedPiiMap, setUnlockedPiiMap] = useState<Record<string, string> | null>(null);
  const [isPassphraseModalOpen, setIsPassphraseModalOpen] = useState<boolean>(false);
  const [passphraseError, setPassphraseError] = useState<string | null>(null);

  // Telemetry Observability State
  const [isTelemetryOpen, setIsTelemetryOpen] = useState<boolean>(false);
  const [telemetryEvents, setTelemetryEvents] = useState<TelemetryEvent[]>(INITIAL_TELEMETRY);

  // Execution States
  const [isProcessingTriage, setIsProcessingTriage] = useState<boolean>(false);
  const [isProcessingSynthesis, setIsProcessingSynthesis] = useState<boolean>(false);

  // Network status listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const selectedClaim = claims.find((c) => c.claimId === selectedClaimId) || claims[0];

  // Try decrypting active claim's vault whenever selection or passphrase changes (if unlocked)
  useEffect(() => {
    if (isVaultUnlocked && selectedClaim?.encryptedPiiVault && passphrase) {
      decryptPiiVault(selectedClaim.encryptedPiiVault, passphrase)
        .then((map) => {
          setUnlockedPiiMap(map);
          setPassphraseError(null);
        })
        .catch(() => {
          setUnlockedPiiMap(null);
          setPassphraseError('Decryption failed for selected claim. Passphrase may not match.');
        });
    }
  }, [selectedClaimId, isVaultUnlocked, passphrase]);

  const handleSavePassphrase = async (newPass: string) => {
    setPassphrase(newPass);
    if (!selectedClaim?.encryptedPiiVault) {
      setIsVaultUnlocked(true);
      setIsPassphraseModalOpen(false);
      return;
    }

    try {
      const map = await decryptPiiVault(selectedClaim.encryptedPiiVault, newPass);
      setUnlockedPiiMap(map);
      setIsVaultUnlocked(true);
      setPassphraseError(null);
      setIsPassphraseModalOpen(false);
    } catch {
      setPassphraseError('Authentication failed: Passphrase incorrect or ciphertext altered.');
    }
  };

  const handleToggleUnlock = () => {
    if (isVaultUnlocked) {
      setIsVaultUnlocked(false);
      setUnlockedPiiMap(null);
    } else {
      setIsPassphraseModalOpen(true);
    }
  };

  const handleRecordTelemetry = (event: TelemetryEvent) => {
    setTelemetryEvents((prev) => [event, ...prev]);
  };

  const handleClearEvents = () => {
    setTelemetryEvents([]);
  };

  const handleRunDeskTriage = async (claimId: string) => {
    const claim = claims.find((c) => c.claimId === claimId);
    if (!claim) return;

    setIsProcessingTriage(true);
    try {
      const result = await runDeskTriage(claim.sanitizedNote);
      setClaims((prev) =>
        prev.map((c) =>
          c.claimId === claimId
            ? {
                ...c,
                deskTriage: result.data,
                status: c.status === 'triaged_offline' ? 'synced' : c.status,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );

      handleRecordTelemetry({
        id: `tel_${Date.now()}`,
        timestamp: new Date().toISOString(),
        platform: 'web',
        stage: 'desk_triage',
        requestedMode: 'PREFER_ON_DEVICE',
        actualInferenceSource: result.provenance.inferenceSource,
        modelLabel: result.provenance.modelLabel,
        latencyMs: result.provenance.latencyMs,
        bytesSentToCloud: result.provenance.bytesSentToCloud,
        piiEntitiesShielded: 0,
      });
    } catch (err) {
      console.error('Desk triage error:', err);
    } finally {
      setIsProcessingTriage(false);
    }
  };

  const handleRunPolicySynthesis = async (claimId: string) => {
    const claim = claims.find((c) => c.claimId === claimId);
    if (!claim) return;

    setIsProcessingSynthesis(true);
    try {
      const result = await runDeepPolicySynthesis(
        claim.sanitizedNote,
        !!claim.encryptedPiiVault,
        POLICY_HO3_FIXTURE_SUMMARY
      );

      setClaims((prev) =>
        prev.map((c) =>
          c.claimId === claimId
            ? {
                ...c,
                coverageAnalysis: result.data,
                status: 'coverage_synthesized',
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );

      handleRecordTelemetry({
        id: `tel_${Date.now()}`,
        timestamp: new Date().toISOString(),
        platform: 'web',
        stage: 'policy_synthesis',
        requestedMode: 'ONLY_IN_CLOUD',
        actualInferenceSource: result.provenance.inferenceSource,
        modelLabel: result.provenance.modelLabel,
        latencyMs: result.provenance.latencyMs,
        bytesSentToCloud: result.provenance.bytesSentToCloud,
        piiEntitiesShielded: 0,
      });
    } catch (err) {
      console.error('Policy synthesis error:', err);
    } finally {
      setIsProcessingSynthesis(false);
    }
  };

  const handlePromoteClaim = (newClaim: Claim) => {
    setClaims((prev) => [newClaim, ...prev]);
    setSelectedClaimId(newClaim.claimId);
    setActiveView('queue');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Header */}
      <Header
        workspaceId="demo-storm-nov2026"
        isVaultUnlocked={isVaultUnlocked}
        onToggleUnlock={handleToggleUnlock}
        isTelemetryOpen={isTelemetryOpen}
        onToggleTelemetry={() => setIsTelemetryOpen((prev) => !prev)}
        activeView={activeView}
        setActiveView={setActiveView}
        isOnline={isOnline}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex overflow-hidden">
        {activeView === 'queue' ? (
          <>
            <ClaimQueueSidebar
              claims={claims}
              selectedClaimId={selectedClaim?.claimId || null}
              onSelectClaim={(id) => setSelectedClaimId(id)}
            />
            {selectedClaim ? (
              <ClaimDetailWorkspace
                claim={selectedClaim}
                isVaultUnlocked={isVaultUnlocked}
                unlockedPiiMap={unlockedPiiMap}
                onOpenPassphraseModal={() => setIsPassphraseModalOpen(true)}
                onRunDeskTriage={handleRunDeskTriage}
                onRunPolicySynthesis={handleRunPolicySynthesis}
                isProcessingTriage={isProcessingTriage}
                isProcessingSynthesis={isProcessingSynthesis}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-xs">
                Select a claim to view details
              </div>
            )}
          </>
        ) : (
          <WebAirlockSandbox
            passphrase={passphrase}
            onPromoteClaim={handlePromoteClaim}
            onRecordTelemetry={handleRecordTelemetry}
          />
        )}
      </main>

      {/* Collapsible Hybrid AI Telemetry Drawer */}
      <HybridTelemetryDrawer
        isOpen={isTelemetryOpen}
        onClose={() => setIsTelemetryOpen(false)}
        events={telemetryEvents}
        onClearEvents={handleClearEvents}
      />

      {/* Passphrase Modal */}
      <PassphraseModal
        isOpen={isPassphraseModalOpen}
        onClose={() => setIsPassphraseModalOpen(false)}
        currentPassphrase={passphrase}
        onSavePassphrase={handleSavePassphrase}
        error={passphraseError}
      />
    </div>
  );
}
