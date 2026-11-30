import type { FC } from 'react';
import {
  Activity,
  X,
  Copy,
  Trash2,
} from 'lucide-react';
import { TelemetryEvent } from '../types.ts';

interface HybridTelemetryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  events: TelemetryEvent[];
  onClearEvents: () => void;
}

export const HybridTelemetryDrawer: FC<HybridTelemetryDrawerProps> = ({
  isOpen,
  onClose,
  events,
  onClearEvents,
}) => {
  if (!isOpen) return null;

  const handleCopyLog = () => {
    navigator.clipboard.writeText(JSON.stringify(events, null, 2));
  };

  const getSourceBadge = (source: TelemetryEvent['actualInferenceSource']) => {
    switch (source) {
      case 'ON_DEVICE':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            ON_DEVICE
          </span>
        );
      case 'IN_CLOUD':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20">
            IN_CLOUD
          </span>
        );
      case 'LOCAL_DETERMINISTIC_FALLBACK':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            LOCAL RULES
          </span>
        );
    }
  };

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 border-t border-slate-800 shadow-2xl backdrop-blur max-h-96 flex flex-col">
      {/* Drawer Header */}
      <div className="h-12 border-b border-slate-800 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-white font-semibold text-xs">
            <Activity className="w-4 h-4 text-emerald-400" />
            <span>Hybrid AI Telemetry & Privacy Observability</span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
            {events.length} recorded events
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleCopyLog}
            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 flex items-center gap-1.5 transition-all"
            title="Copy Telemetry JSON to clipboard"
          >
            <Copy className="w-3.5 h-3.5 text-slate-400" />
            Copy JSON
          </button>
          <button
            onClick={onClearEvents}
            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-400 hover:text-red-400 flex items-center gap-1.5 transition-all"
            title="Clear all recorded events"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Events Log Table */}
      <div className="flex-1 overflow-y-auto p-4">
        {events.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500">
            No telemetry events recorded in this session. Execute an airlock or triage to view live metrics.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/50">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 font-mono text-[11px]">
                <tr>
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Platform</th>
                  <th className="py-2 px-3">Stage</th>
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3">Inference Source</th>
                  <th className="py-2 px-3">Model</th>
                  <th className="py-2 px-3 text-right">Latency</th>
                  <th className="py-2 px-3 text-right">AI Input to Cloud</th>
                  <th className="py-2 px-3 text-right">Shielded PII</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                {events.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-800/30">
                    <td className="py-2 px-3 text-slate-400">
                      {new Date(evt.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="py-2 px-3 text-slate-300">
                      {evt.platform.toUpperCase()}
                    </td>
                    <td className="py-2 px-3 text-slate-300">
                      <span className="capitalize">{evt.stage.replace('_', ' ')}</span>
                    </td>
                    <td className="py-2 px-3 text-slate-400">
                      {evt.requestedMode}
                    </td>
                    <td className="py-2 px-3">
                      {getSourceBadge(evt.actualInferenceSource)}
                    </td>
                    <td className="py-2 px-3 text-slate-200">
                      {evt.modelLabel}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-300">
                      {evt.latencyMs} ms
                    </td>
                    <td className="py-2 px-3 text-right">
                      {evt.bytesSentToCloud === 0 ? (
                        <span className="text-emerald-400 font-bold">0 B</span>
                      ) : (
                        <span className="text-slate-300">
                          {evt.bytesSentToCloud.toLocaleString()} B
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {evt.piiEntitiesShielded > 0 ? (
                        <span className="text-cyan-400 font-bold">
                          {evt.piiEntitiesShielded}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
