import { useState } from 'react';
import type { FC } from 'react';
import {
  Claim,
  ClaimSeverity,
  ClaimStatus,
  PerilCategory,
} from '../types.ts';
import {
  Search,
  Smartphone,
  Globe,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Cloud,
  FileText,
} from 'lucide-react';

interface ClaimQueueSidebarProps {
  claims: Claim[];
  selectedClaimId: string | null;
  onSelectClaim: (claimId: string) => void;
}

export const ClaimQueueSidebar: FC<ClaimQueueSidebarProps> = ({
  claims,
  selectedClaimId,
  onSelectClaim,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredClaims = claims.filter((claim) => {
    // Search query filter
    const matchesSearch =
      claim.claimId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      claim.sanitizedNote.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (claim.deskTriage?.oneLineBrief || '')
        .toLowerCase()
        .includes(searchQuery.toLowerCase());

    // Severity filter
    const severity = claim.fieldTriage?.severity;
    const matchesSeverity =
      severityFilter === 'all' || severity === severityFilter;

    // Status filter
    const matchesStatus =
      statusFilter === 'all' || claim.status === statusFilter;

    return matchesSearch && matchesSeverity && matchesStatus;
  });

  const getSeverityBadge = (severity?: ClaimSeverity) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
            CRITICAL
          </span>
        );
      case 'high':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            HIGH
          </span>
        );
      case 'moderate':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
            MODERATE
          </span>
        );
      case 'low':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-500/10 text-slate-400 border border-slate-500/20">
            LOW
          </span>
        );
      default:
        return null;
    }
  };

  const getStatusBadge = (status: ClaimStatus) => {
    switch (status) {
      case 'coverage_synthesized':
        return (
          <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Synthesized
          </span>
        );
      case 'synced':
        return (
          <span className="flex items-center gap-1 text-[11px] text-blue-400 font-medium">
            <Cloud className="w-3.5 h-3.5" />
            Synced
          </span>
        );
      case 'triaged_offline':
        return (
          <span className="flex items-center gap-1 text-[11px] text-amber-400 font-medium">
            <Clock className="w-3.5 h-3.5" />
            Queued Offline
          </span>
        );
      case 'under_review':
        return (
          <span className="flex items-center gap-1 text-[11px] text-purple-400 font-medium">
            <AlertTriangle className="w-3.5 h-3.5" />
            Under Review
          </span>
        );
    }
  };

  const formatPerilName = (peril?: PerilCategory) => {
    if (!peril) return 'Property Claim';
    return peril.replace('_', ' ').toUpperCase();
  };

  return (
    <aside className="w-80 md:w-96 border-r border-slate-800 bg-slate-900/60 flex flex-col h-[calc(100vh-4rem)]">
      {/* Header and Controls */}
      <div className="p-4 border-b border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-400" />
            <h2 className="font-semibold text-white text-sm">Claims Queue</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
              {filteredClaims.length}
            </span>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search claim ID, observations..."
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>

        {/* Filter Selects */}
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="moderate">Moderate</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="flex-1">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="triaged_offline">Queued Offline</option>
              <option value="synced">Synced</option>
              <option value="coverage_synthesized">Synthesized</option>
            </select>
          </div>
        </div>
      </div>

      {/* Claims List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 p-2 space-y-1">
        {filteredClaims.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            No claims match the filter criteria.
          </div>
        ) : (
          filteredClaims.map((claim) => {
            const isSelected = claim.claimId === selectedClaimId;
            return (
              <div
                key={claim.claimId}
                onClick={() => onSelectClaim(claim.claimId)}
                className={`p-3 rounded-lg cursor-pointer transition-all border ${
                  isSelected
                    ? 'bg-blue-600/10 border-blue-500/40 shadow-sm'
                    : 'bg-slate-900/40 border-transparent hover:bg-slate-800/40 hover:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    {claim.sourcePlatform === 'ios' ? (
                      <span
                        title="Captured on iPhone 17 (Apple Intelligence on-device)"
                        className="flex items-center text-slate-400 text-xs"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-purple-400" />
                      </span>
                    ) : (
                      <span
                        title="Created via Chrome Web Command Center"
                        className="flex items-center text-slate-400 text-xs"
                      >
                        <Globe className="w-3.5 h-3.5 text-cyan-400" />
                      </span>
                    )}
                    <span className="font-mono text-xs font-semibold text-white tracking-wide">
                      {claim.claimId}
                    </span>
                  </div>
                  {getSeverityBadge(claim.fieldTriage?.severity)}
                </div>

                <div className="text-[11px] text-slate-300 font-medium line-clamp-1 mb-1">
                  {formatPerilName(claim.fieldTriage?.perilCategory)}: {' '}
                  {claim.deskTriage?.oneLineBrief || claim.sanitizedNote}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2">
                  <span>{getStatusBadge(claim.status)}</span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {new Date(claim.updatedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
