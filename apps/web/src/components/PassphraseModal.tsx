import { useState } from 'react';
import type { FC, FormEvent } from 'react';
import { KeyRound, Check, X, ShieldAlert } from 'lucide-react';

interface PassphraseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSavePassphrase: (passphrase: string) => void;
  error?: string | null;
}

export const PassphraseModal: FC<PassphraseModalProps> = ({
  isOpen,
  onClose,
  onSavePassphrase,
  error,
}) => {
  const [inputPass, setInputPass] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSavePassphrase(inputPass);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="vault-dialog-title" className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div className="flex items-center gap-2.5 text-white font-semibold">
              <KeyRound className="w-5 h-5 text-blue-400" />
              <span id="vault-dialog-title">Workspace Encryption Passphrase</span>
            </div>
            <button aria-label="Close vault dialog" onClick={onClose} className="text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              ClaimBridge client-side vaults derive a 256-bit AES key via{' '}
              <strong className="text-white">PBKDF2-HMAC-SHA256 (100,000 rounds)</strong>. The passphrase is held
              strictly in browser memory and is never transmitted to Firebase or cloud LLMs.
            </p>

            <div>
              <label htmlFor="vault-passphrase" className="block text-xs font-medium text-slate-300 mb-1">
                Workspace Passphrase
              </label>
              <input
                id="vault-passphrase"
                type="password"
                value={inputPass}
                onChange={(e) => setInputPass(e.target.value)}
                placeholder="Enter passphrase (e.g. STORM-2026-VAULT)"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                autoFocus
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Demo Workspace Key:{' '}
                <button
                  type="button"
                  onClick={() => setInputPass('STORM-2026-VAULT')}
                  className="text-blue-400 hover:underline font-mono"
                >
                  STORM-2026-VAULT
                </button>
              </p>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5 transition-colors shadow-lg shadow-blue-500/20"
              >
                <Check className="w-3.5 h-3.5" />
                Unlock Local Vault
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
