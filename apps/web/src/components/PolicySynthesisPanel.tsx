import type { FC } from 'react';
import type { CloudCoverageMemo } from '../types.ts';
import { findPolicyExcerpt } from '../ai/citationValidator.ts';
import { POLICY_HO3_FULL_TEXT } from '../data/policyHo3.ts';
import {
  FileCheck,
  CheckCircle2,
  AlertCircle,
  XCircle,
  HelpCircle,
  Wrench,
  ClipboardList,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

interface PolicySynthesisPanelProps {
  memo: CloudCoverageMemo;
}

export const PolicySynthesisPanel: FC<PolicySynthesisPanelProps> = ({
  memo,
}) => {
  const getDeterminationBadge = (determination: CloudCoverageMemo['determination']) => {
    switch (determination) {
      case 'COVERED':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            COVERED
          </span>
        );
      case 'LIKELY_COVERED_PENDING_INSPECTION':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 flex items-center gap-1.5">
            <FileCheck className="w-4 h-4 text-blue-400" />
            LIKELY COVERED PENDING INSPECTION
          </span>
        );
      case 'INVESTIGATION_REQUIRED':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-amber-400" />
            INVESTIGATION REQUIRED
          </span>
        );
      case 'PARTIALLY_COVERED':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/10 text-purple-400 border border-purple-500/20 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-purple-400" />
            PARTIALLY COVERED
          </span>
        );
      case 'EXCLUDED':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20 flex items-center gap-1.5">
            <XCircle className="w-4 h-4 text-red-400" />
            EXCLUDED
          </span>
        );
    }
  };

  const getCitationStatusBadge = (
    status: CloudCoverageMemo['clauseCitations'][0]['status']
  ) => {
    switch (status) {
      case 'supports_coverage':
        return (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            SUPPORTS COVERAGE
          </span>
        );
      case 'requires_verification':
        return (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
            REQUIRES VERIFICATION
          </span>
        );
      case 'limits_or_excludes':
        return (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
            EXCLUSION / LIMIT
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Cloud Policy Synthesis & Coverage Memo
            </h2>
            <p className="text-xs text-slate-400 font-mono">
              Policy Form: {memo.policyId}
            </p>
          </div>
        </div>

        <div>{getDeterminationBadge(memo.determination)}</div>
      </div>

      <div className="p-4 rounded-lg bg-blue-950/20 border border-blue-500/30 text-xs text-blue-200 leading-relaxed space-y-1">
        <span className="text-[10px] font-semibold tracking-wider text-blue-400 uppercase block">
          Executive Coverage Finding
        </span>
        <p className="font-sans">{memo.summarySanitized}</p>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-300 mb-3 uppercase tracking-wider flex items-center gap-1.5">
          <FileCheck className="w-3.5 h-3.5 text-blue-400" />
          HO-3 Policy Clause Citations
        </h3>
        <div className="space-y-2.5">
          {memo.clauseCitations.map((citation, idx) => {
            const excerpt = findPolicyExcerpt(citation.section, POLICY_HO3_FULL_TEXT);
            return (
            <div
              key={idx}
              className={`p-3.5 rounded-lg bg-slate-950 border space-y-2 ${
                !excerpt
                  ? 'border-red-500/40'
                  : 'border-slate-800/80'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono font-semibold text-cyan-300 block">
                    {citation.section}
                  </span>
                  <span className="text-xs font-medium text-slate-200">
                    {citation.clauseTitle}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {!excerpt && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/15 text-red-400 border border-red-500/30 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      UNVERIFIED_CITATION
                    </span>
                  )}
                  {excerpt && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                      FIXTURE VERIFIED
                    </span>
                  )}
                  {getCitationStatusBadge(citation.status)}
                </div>
              </div>
              {excerpt && (
                <blockquote className="border-l-2 border-cyan-800 pl-3 text-xs leading-relaxed text-slate-300">
                  <p className="mb-1 font-semibold">{excerpt.heading}</p>
                  <p>{excerpt.text}</p>
                </blockquote>
              )}
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                {citation.relevance}
              </p>
            </div>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-300 mb-3 uppercase tracking-wider flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5 text-amber-400" />
          Itemized Repair Scope & Cost Estimation
        </h3>
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/80 border-b border-slate-800 text-slate-400 font-mono text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Scope Item Description</th>
                <th className="py-2.5 px-3 text-right">Est. Range (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-300">
              {memo.repairScopeItems.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-900/40">
                  <td className="py-2 px-3 font-mono text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                      {item.category}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-medium text-slate-200">
                    {item.item}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-cyan-400">
                    {item.estRangeUsd}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold text-slate-300 mb-2 uppercase tracking-wider flex items-center gap-1.5">
          <ClipboardList className="w-3.5 h-3.5 text-emerald-400" />
          Required Adjuster Field Next Actions
        </h3>
        <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800/80">
          <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-5">
            {memo.adjusterNextActions.map((action, idx) => (
              <li key={idx} className="leading-relaxed">
                {action}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
