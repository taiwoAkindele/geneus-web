import type { ReactNode } from 'react';

type Tone = 'amber' | 'info' | 'success';

const TONES: Record<Tone, { box: string; text: string; icon: string }> = {
  // Amber = working offline, everything saved on this device. Reassuring, not an error.
  amber: { box: 'bg-amber-bg border-amber-border', text: 'text-amber-text', icon: 'bg-amber' },
  info: { box: 'bg-surface-muted border-outline-soft', text: 'text-ink-soft', icon: 'bg-slate' },
  success: { box: 'bg-brand-tint border-brand-tint', text: 'text-brand', icon: 'bg-brand-strong' },
};

type Props = {
  tone?: Tone;
  title: string;
  children?: ReactNode;
  /** Glyph shown in the leading square (defaults to "!"). */
  icon?: ReactNode;
  compact?: boolean;
  className?: string;
};

/**
 * Inline status banner — chiefly the offline notice ("Working offline —
 * everything is saved on this device"). Amber by default; `info`/`success` reuse
 * the same shape for other tones.
 */
export const Banner = ({
  tone = 'amber',
  title,
  children,
  icon = '!',
  compact = false,
  className = '',
}: Props) => {
  const t = TONES[tone];

  return (
    <div
      className={`flex rounded-card border ${compact ? 'items-center gap-2 px-3 py-2' : 'items-start gap-3.5 p-4'} ${t.box} ${className}`}
    >
      <div
        aria-hidden="true"
        className={`flex flex-none items-center justify-center rounded-lg font-extrabold text-white ${compact ? 'h-7 w-7 text-sm' : 'h-10 w-10 text-lg'} ${t.icon}`}
      >
        {icon}
      </div>
      <div className={t.text}>
        <div className="text-sm font-bold">{title}</div>
        {children ? <div className="text-[13px] leading-normal">{children}</div> : null}
      </div>
    </div>
  );
};
