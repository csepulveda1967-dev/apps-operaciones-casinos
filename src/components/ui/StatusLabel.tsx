import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Info, XCircle } from 'lucide-react';

export type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'accent';

interface StatusLabelProps {
  label: string;
  tone: Tone;
}

const TONE_MAP: Record<Tone, { classes: string; Icon: React.FC<{ className?: string }> }> = {
  success: {
    classes: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    Icon: CheckCircle2,
  },
  warning: {
    classes: 'text-amber-800 bg-amber-50 border-amber-200',
    Icon: Clock,
  },
  danger: {
    classes: 'text-rose-800 bg-rose-50 border-rose-200',
    Icon: XCircle,
  },
  accent: {
    classes: 'text-teal-800 bg-teal-50 border-teal-200',
    Icon: Info,
  },
  neutral: {
    classes: 'text-slate-700 bg-slate-100 border-slate-200',
    Icon: AlertTriangle,
  },
};

export const StatusLabel: React.FC<StatusLabelProps> = ({ label, tone }) => {
  const { classes, Icon } = TONE_MAP[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
};
