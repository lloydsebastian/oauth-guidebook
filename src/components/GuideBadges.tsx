import { DifficultyTier, EvidenceStatus, StepOwner } from '@/lib/types';

export function DifficultyBadge({ difficulty }: { difficulty: DifficultyTier }) {
  const styles: Record<DifficultyTier, string> = {
    easy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    moderate: 'bg-amber-50 text-amber-700 border-amber-200',
    hard: 'bg-rose-50 text-rose-700 border-rose-200',
    enterprise: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  const labels: Record<DifficultyTier, string> = {
    easy: 'Easy · Self-Serve',
    moderate: 'Moderate · Review Optional/Queued',
    hard: 'Hard · Audit / Strict Review',
    enterprise: 'Enterprise · Partner Gate',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[difficulty]}`}
    >
      {labels[difficulty]}
    </span>
  );
}

export function OwnerBadge({ owner }: { owner: StepOwner }) {
  const styles: Record<StepOwner, string> = {
    agent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    human: 'bg-slate-100 text-slate-700 border-slate-300',
    shared: 'bg-sky-50 text-sky-700 border-sky-200',
  };

  const labels: Record<StepOwner, string> = {
    agent: 'Agent Can Do',
    human: 'Human Required',
    shared: 'Agent + Human',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${styles[owner]}`}
    >
      {labels[owner]}
    </span>
  );
}

export function EvidenceStatusBadge({ status }: { status: EvidenceStatus }) {
  const styles: Record<EvidenceStatus, string> = {
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    partial: 'bg-amber-50 text-amber-700 border-amber-200',
    unverified: 'bg-slate-100 text-slate-600 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${styles[status]}`}
    >
      {status}
    </span>
  );
}
