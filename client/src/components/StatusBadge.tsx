import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  new: 'bg-amber-100 text-amber-800 border-amber-200',
  accepted: 'bg-sky-100 text-sky-800 border-sky-200',
  packed: 'bg-[#F9E4EC] text-[#83274F] border-[#E9D3DD]',
  out_for_delivery: 'bg-purple-100 text-purple-800 border-purple-200',
  ready_for_pickup: 'bg-teal-100 text-teal-800 border-teal-200',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-800 border-rose-200',
  cancelled: 'bg-stone-200 text-stone-700 border-stone-300',
  available: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  partial: 'bg-amber-100 text-amber-800 border-amber-200',
  unavailable: 'bg-rose-100 text-rose-800 border-rose-200',
  substituted: 'bg-[#F9E4EC] text-[#83274F] border-[#E9D3DD]',
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  suspended: 'bg-rose-100 text-rose-800 border-rose-200',
  paid: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cod_pending: 'bg-sky-100 text-sky-800 border-sky-200',
};

export const StatusBadge: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const cls = STATUS_STYLES[status] || 'bg-stone-100 text-stone-700 border-stone-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {label || status.replace(/_/g, ' ').toUpperCase()}
    </span>
  );
};
