import React from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  detail: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
  onClick?: () => void;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  detail,
  tone = 'default',
  onClick,
}) => {
  const valueTone =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'warning'
        ? 'text-amber-700'
        : tone === 'danger'
          ? 'text-rose-700'
          : 'text-slate-900';

  const baseClass =
    'bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left transition-colors';
  const interactiveClass = onClick
    ? 'hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-700'
    : '';

  const content = (
    <>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl sm:text-[26px] font-semibold tracking-tight font-mono-num ${valueTone}`}>
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-500 truncate">{detail}</p>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${baseClass} ${interactiveClass} w-full`}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};
