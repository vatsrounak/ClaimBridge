import { useState, useEffect } from 'react';
import { collection, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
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
  isCloudAiConfigured,
  isFirebaseConfigured,
  usesFirebaseEmulators,
} from './firebase/init.ts';
import { refreshRemoteConfig } from './firebase/remoteConfig.ts';

const WORKSPACE_ID = 'demo-storm-nov2026';
const STARTER_CLAIM_IDS = new Set(PRESEEDED_CLAIMS.map((claim) => claim.claimId));

export default function App() {
  const [claims, setClaims] = useState<Claim[]>(PRESEEDED_CLAIMS);
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(
    PRESEEDED_CLAIMS[0]?.claimId || null
  );
  const [activeView, setActiveView] = useState<'queue' | 'sandbox'>('queue');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [currentUid, setCurrentUid] = useState<string | null>(null);
  const [workspaceStatus, setWorkspaceStatus] = useState(
    isFirebaseConfigured() ? 'Connecting to Firebase…' : 'Sample mode · Firebase unavailable'
  );
  const [syncedClaimIds, setSyncedClaimIds] = useState<Set<string>>(new Set());

  // Cryptographic Vault State
  const [unlockedVault, setUnlockedVault] = useState<{
    claimId: string;
    ciphertext: string;
    map: Record<string, string>;
  } | null>(null);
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
    let confirmedIds = new Set<string>();

    (async () => {
      const user = await initializeAnonymousAuth();
      if (cancelled) return;
      if (!user) {
        setWorkspaceStatus('Firebase sign-in failed · showing local claims');
        return;
      }
      setCurrentUid(user.uid);

      void refreshRemoteConfig();

      const db = getFirebaseDb();
      if (!db) return;

      const claimsCol = collection(db, 'workspaces', WORKSPACE_ID, 'claims');
      unsubscribe = onSnapshot(
        claimsCol,
        { includeMetadataChanges: true },
        (snapshot) => {
          const previousIds = confirmedIds;
          if (!snapshot.metadata.fromCache) {
            confirmedIds = new Set(snapshot.docs
              .filter((item) => previousIds.has(item.id) || !item.metadata.hasPendingWrites)
              .map((item) => item.id));
            setSyncedClaimIds(confirmedIds);
            setWorkspaceStatus(usesFirebaseEmulators ? 'Local Firebase emulator' : 'Firebase workspace connected');
          }
          const currentIds = confirmedIds;
          setClaims((prev) => {
            const byId = new Map(prev.map((claim) => [claim.claimId, claim]));
            for (const id of previousIds) {
              if (!currentIds.has(id) && !STARTER_CLAIM_IDS.has(id)) byId.delete(id);
            }
            for (const item of snapshot.docs) {
              const claim = item.data() as Claim;
              if (item.metadata.hasPendingWrites && byId.get(claim.claimId)?.status === 'triaged_offline') continue;
              byId.set(claim.claimId, claim);
            }
            return Array.from(byId.values()).sort((a, b) =>
              b.updatedAt.localeCompare(a.updatedAt)
            );
          });
        },
        (err) => {
          setWorkspaceStatus(`Firestore sync failed (${err.code}) · showing local claims`);
        }
      );
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const persistClaimToFirestore = async (claim: Claim, changes?: Partial<Claim>) => {
    const db = getFirebaseDb();
    if (!db || !currentUid || STARTER_CLAIM_IDS.has(claim.claimId)) return;
    try {
      const claimRef = doc(db, 'workspaces', claim.workspaceId, 'claims', claim.claimId);
      if (changes) {
        await updateDoc(claimRef, changes);
      } else {
        await setDoc(claimRef, { ...claim, status: 'synced' });
      }
    } catch (err) {
      setWorkspaceStatus('Claim sync failed · latest changes are local');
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
  const isStarterClaim = Boolean(selectedClaim && STARTER_CLAIM_IDS.has(selectedClaim.claimId));
  const unlockedPiiMap = unlockedVault && unlockedVault.claimId === selectedClaim?.claimId &&
    unlockedVault.ciphertext === selectedClaim.encryptedPiiVault.ciphertextB64 ? unlockedVault.map : null;
  const isVaultUnlocked = unlockedPiiMap !== null;

  const handleSelectClaim = (id: string) => {
    setSelectedClaimId(id);
    setActionError(null);
    setUnlockedVault(null);
  };

  const handleSavePassphrase = async (newPass: string) => {
    if (!selectedClaim) return;

    try {
      const map = await decryptPiiVault(selectedClaim.encryptedPiiVault, newPass);
      setUnlockedVault({ claimId: selectedClaim.claimId, ciphertext: selectedClaim.encryptedPiiVault.ciphertextB64, map });
      setPassphraseError(null);
      setIsPassphraseModalOpen(false);
    } catch {
      setPassphraseError('Authentication failed: Passphrase incorrect or ciphertext altered.');
    }
  };

  const handleToggleUnlock = () => {
    if (isVaultUnlocked) {
      setUnlockedVault(null);
    } else {
      setPassphraseError(null);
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

      const update: Partial<Claim> = {
        deskTriage: result.data,
        updatedAt: new Date().toISOString(),
      };

      setClaims((prev) =>
        prev.map((c) => (c.claimId === claimId ? { ...c, ...update } : c))
      );
      void persistClaimToFirestore(claim, update);

      handleRecordTelemetry({
        id: `tel_${crypto.randomUUID()}`,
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

      const update: Partial<Claim> = {
        coverageAnalysis: result.data,
        status: 'coverage_synthesized',
        updatedAt: new Date().toISOString(),
      };

      setClaims((prev) =>
        prev.map((c) => (c.claimId === claimId ? { ...c, ...update } : c))
      );
      void persistClaimToFirestore(claim, update);

      handleRecordTelemetry({
        id: `tel_${crypto.randomUUID()}`,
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
    const claimWithUid: Claim = { ...newClaim, createdByUid: currentUid ?? '' };
    setClaims((prev) => [claimWithUid, ...prev]);
    handleSelectClaim(claimWithUid.claimId);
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
      <p role="status" className="border-b border-slate-800 px-6 py-2 text-xs text-slate-400">
        {workspaceStatus}
      </p>

      <main className="flex-1 flex overflow-hidden">
        {activeView === 'queue' ? (
          <>
            <ClaimQueueSidebar
              claims={claims}
              selectedClaimId={selectedClaim?.claimId || null}
              onSelectClaim={handleSelectClaim}
            />
            {selectedClaim ? (
              <ClaimDetailWorkspace
                key={selectedClaim.claimId}
                claim={selectedClaim}
                origin={isStarterClaim ? 'starter' : syncedClaimIds.has(selectedClaim.claimId) ? 'synced' : 'local'}
                cloudAiConfigured={isCloudAiConfigured()}
                isVaultUnlocked={isVaultUnlocked}
                unlockedPiiMap={unlockedPiiMap}
                onOpenPassphraseModal={handleToggleUnlock}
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

      {isPassphraseModalOpen && <PassphraseModal
        isOpen={isPassphraseModalOpen}
        onClose={() => setIsPassphraseModalOpen(false)}
        onSavePassphrase={handleSavePassphrase}
        error={passphraseError}
      />}
    </div>
  );
}
