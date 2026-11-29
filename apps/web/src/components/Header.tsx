import type { FC } from 'react';
import { Shield, Lock, Unlock, Activity, Box, Cpu } from 'lucide-react';

interface HeaderProps {
  workspaceId: string;
  isVaultUnlocked: boolean;
  onToggleUnlock: () => void;
  isTelemetryOpen: boolean;
  onToggleTelemetry: () => void;
  activeView: 'queue' | 'sandbox';
  setActiveView: (view: 'queue' | 'sandbox') => void;
  isOnline: boolean;
}

export const Header: FC<HeaderProps> = ({
  workspaceId,
  isVaultUnlocked,
  onToggleUnlock,
  isTelemetryOpen,
  onToggleTelemetry,
  activeView,
  setActiveView,
  isOnline,
}) => {
  return (
    <header className="h-16 border-b border-slate-800 bg-slate-950/80 backdrop-blur px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg text-white tracking-tight">ClaimBridge</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-medium">
                Hybrid AI
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Offline-to-Online Claims Intelligence</p>
          </div>
        </div>

        <nav className="flex items-center bg-slate-900 border border-slate-800 rounded-lg p-1">
          <button
            onClick={() => setActiveView('queue')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeView === 'queue'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            Claims Command Center
          </button>
          <button
            onClick={() => setActiveView('sandbox')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
              activeView === 'sandbox'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Interactive Web Airlock Sandbox
          </button>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        {/* Workspace pill */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-xs text-slate-300 font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
          {workspaceId}
        </div>

        {/* E2EE Lock / Unlock toggle */}
        <button
          onClick={onToggleUnlock}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
            isVaultUnlocked
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
              : 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'
          }`}
          title={isVaultUnlocked ? 'PII Vault Unlocked Locally' : 'PII Vault Locked (Passphrase Required)'}
        >
          {isVaultUnlocked ? (
            <>
              <Unlock className="w-3.5 h-3.5 text-emerald-400" />
              <span>E2EE Vault: Unlocked</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>E2EE Vault: Locked</span>
            </>
          )}
        </button>

        {/* Telemetry HUD Button */}
        <button
          onClick={onToggleTelemetry}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
            isTelemetryOpen
              ? 'bg-blue-600 text-white border-blue-500'
              : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
          }`}
        >
          <Activity className="w-3.5 h-3.5 text-blue-400" />
          <span>Telemetry HUD</span>
        </button>

        {/* Connectivity indicator */}
        <div
          className={`w-2.5 h-2.5 rounded-full ${
            isOnline ? 'bg-emerald-500 shadow-sm shadow-emerald-500/50' : 'bg-red-500'
          }`}
          title={isOnline ? 'Connected' : 'Offline'}
        />
      </div>
    </header>
  );
};
