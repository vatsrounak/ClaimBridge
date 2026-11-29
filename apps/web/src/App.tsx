import { useState, useEffect } from 'react';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import type { Claim, TelemetryEvent } from './types.ts';
import { PRESEEDED_CLAIMS } from './data/preseededClaims.ts';
import { POLICY_HO3_FULL_TEXT } from './data/policyHo3.ts';
import { Header } from './components/Header.tsx';
import { ClaimQueueSidebar } from './components/ClaimQueueSidebar.tsx';
import { ClaimDetailWorkspace } from './components/ClaimDetailWorkspace.tsx';
import { WebAirlockSandbox } from './components/WebAirlockSandbox.tsx';
import { HybridTelemetryDrawer } from './components/HybridTelemetryDrawer.tsx';
import { PassphraseModal } from './components/PassphraseModal.tsx';
import { decryptPiiVault } from './crypto/piiVault.ts';
import { runDeskTriage, runDeepPolicySynthesis } from './ai/hybridEngine.ts';
import {
  getFirebaseDb,
  initializeAnonymousAuth,
  isFirebaseConfigured,
} from './firebase/init.ts';
import { refreshRemoteConfig } from './firebase/remoteConfig.ts';

const WORKSPACE_ID = 'demo-storm-nov2026';

export default function App() {
  const [claims, setClaims] = useState<Claim[]>(PRESEEDED_CLAIMS);
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(
    PRESEEDED_CLAIMS[0]?.claimId || null
  );
  const [activeView, setActiveView] = useState<'queue' | 'sandbox'>('queue');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [currentUid, setCurrentUid] = useState<string>('anon_chrome_adjuster');

  // Cryptographic Vault State
  const [passphrase, setPassphrase] = useState<string>('STORM-2026-VAULT');
  const [isVaultUnlocked, setIsVaultUnlocked] = useState<boolean>(false);
  const [unlockedPiiMap, setUnlockedPiiMap] = useState<Record<string, string> | null>(null);
  const [isPassphraseModalOpen, setIsPassphraseModalOpen] = useState<boolean>(false);
  const [passphraseError, setPassphraseError] = useState<string | null>(null);

  // Telemetry Observability State (strictly live session events; never pre-seeded with fake runs)
  const [isTelemetryOpen, setIsTelemetryOpen] = useState<boolean>(false);
  const [telemetryEvents, setTelemetryEvents] = useState<TelemetryEvent[]>([]);

  // Execution States
  const [isProcessingTriage, setIsProcessingTriage] = useState<boolean>(false);
  const [isProcessingSynthesis, setIsProcessingSynthesis] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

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

  // Firebase Auth, Remote Config, and Firestore Real-Time Workspace Sync (when configured)
  useEffect(() => {
    if (!isFirebaseConfigured()) {
      return;
    }

    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      const user = await initializeAnonymousAuth();
      if (cancelled) return;
      if (user) {
        setCurrentUid(user.uid);
      }

      await refreshRemoteConfig();
      if (cancelled) return;

      const db = getFirebaseDb();
      if (!db) return;

      const claimsCol = collection(db, 'workspaces', WORKSPACE_ID, 'claims');
      unsubscribe = onSnapshot(
        claimsCol,
        (snapshot) => {
          if (snapshot.empty) return;
          const syncedClaims = snapshot.docs.map((d) => d.data() as Claim);
          setClaims((prev) => {
            const byId = new Map<string, Claim>();
            for (const c of prev) byId.set(c.claimId, c);
            for (const c of syncedClaims) byId.set(c.claimId, c);
            return Array.from(byId.values()).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt)
            );
          });
        },
        (err) => {
          console.warn('Firestore workspace listener error:', err);
        }
      );
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const persistClaimToFirestore = async (claim: Claim) => {
    const db = getFirebaseDb();
    if (!db) return;
    try {
      const claimRef = doc(db, 'workspaces', claim.workspaceId, 'claims', claim.claimId);
      await setDoc(claimRef, claim, { merge: true });
    } catch (err) {
      console.warn('Firestore claim sync deferred/failed:', err);
    }
  };

  const persistTelemetryToFirestore = async (event: TelemetryEvent) => {
    const db = getFirebaseDb();
    if (!db) return;
    try {
      const telRef = doc(db, 'workspaces', WORKSPACE_ID, 'telemetry', event.id);
      await setDoc(telRef, event);
    } catch (err) {
      console.warn('Firestore telemetry sync deferred/failed:', err);
    }
  };

  const selectedClaim = claims.find((c) => c.claimId === selectedClaimId) || claims[0];

  // Try decrypting active claim's vault whenever selection or passphrase changes (if unlocked)
  useEffect(() => {
    setActionError(null);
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
  }, [selectedClaimId, isVaultUnlocked, passphrase, selectedClaim]);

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
    void persistTelemetryToFirestore(event);
  };

  const handleClearEvents = () => {
    setTelemetryEvents([]);
  };

  const handleRunDeskTriage = async (claimId: string) => {
    const claim = claims.find((c) => c.claimId === claimId);
    if (!claim) return;

    setIsProcessingTriage(true);
    setActionError(null);
    try {
      const result = await runDeskTriage(claim.sanitizedNote, {
        hasVault: Boolean(claim.encryptedPiiVault),
        airlockVerified: claim.airlockVerified,
      });

      const updatedClaim: Claim = {
        ...claim,
        deskTriage: result.data,
        status: claim.status === 'triaged_offline' ? 'synced' : claim.status,
        updatedAt: new Date().toISOString(),
      };

      setClaims((prev) =>
        prev.map((c) => (c.claimId === claimId ? updatedClaim : c))
      );
      void persistClaimToFirestore(updatedClaim);

      handleRecordTelemetry({
        id: `tel_${Date.now()}`,
        timestamp: new Date().toISOString(),
        platform: 'web',
        stage: 'desk_triage',
        requestedMode: result.requestedMode,
        actualInferenceSource: result.provenance.inferenceSource,
        modelLabel: result.provenance.modelLabel,
        latencyMs: result.provenance.latencyMs,
        bytesSentToCloud: result.provenance.bytesSentToCloud,
        piiEntitiesShielded: 0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Desk triage failed.';
      setActionError(message);
    } finally {
      setIsProcessingTriage(false);
    }
  };

  const handleRunPolicySynthesis = async (claimId: string) => {
    const claim = claims.find((c) => c.claimId === claimId);
    if (!claim) return;

    setIsProcessingSynthesis(true);
    setActionError(null);
    try {
      const result = await runDeepPolicySynthesis(
        claim.sanitizedNote,
        Boolean(claim.encryptedPiiVault),
        POLICY_HO3_FULL_TEXT,
        claim.airlockVerified
      );

      const updatedClaim: Claim = {
        ...claim,
        coverageAnalysis: result.data,
        status: 'coverage_synthesized',
        updatedAt: new Date().toISOString(),
      };

      setClaims((prev) =>
        prev.map((c) => (c.claimId === claimId ? updatedClaim : c))
      );
      void persistClaimToFirestore(updatedClaim);

      handleRecordTelemetry({
        id: `tel_${Date.now()}`,
        timestamp: new Date().toISOString(),
        platform: 'web',
        stage: 'policy_synthesis',
        requestedMode: result.requestedMode,
        actualInferenceSource: result.provenance.inferenceSource,
        modelLabel: result.provenance.modelLabel,
        latencyMs: result.provenance.latencyMs,
        bytesSentToCloud: result.provenance.bytesSentToCloud,
        piiEntitiesShielded: 0,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Policy synthesis failed.';
      setActionError(message);
    } finally {
      setIsProcessingSynthesis(false);
    }
  };

  const handlePromoteClaim = (newClaim: Claim) => {
    const claimWithUid: Claim = { ...newClaim, createdByUid: currentUid };
    setClaims((prev) => [claimWithUid, ...prev]);
    setSelectedClaimId(claimWithUid.claimId);
    setActiveView('queue');
    void persistClaimToFirestore(claimWithUid);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      <Header
        workspaceId={WORKSPACE_ID}
        isVaultUnlocked={isVaultUnlocked}
        onToggleUnlock={handleToggleUnlock}
        isTelemetryOpen={isTelemetryOpen}
        onToggleTelemetry={() => setIsTelemetryOpen((prev) => !prev)}
        activeView={activeView}
        setActiveView={setActiveView}
        isOnline={isOnline}
      />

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
                isOnline={isOnline}
                actionError={actionError}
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

      <HybridTelemetryDrawer
        isOpen={isTelemetryOpen}
        onClose={() => setIsTelemetryOpen(false)}
        events={telemetryEvents}
        onClearEvents={handleClearEvents}
      />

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
