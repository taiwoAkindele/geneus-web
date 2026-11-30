import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/**
 * Each state explains something different and offers a different way forward,
 * so each has its own kind rather than one generic "nothing here".
 *
 * - empty: nothing exists yet ("No bills yet").
 * - no-results: things exist, but the search or filter matches none.
 * - offline: the answer needs a connection this device does not have.
 * - locked: the record exists but is closed to changes (e.g. signed).
 * - refused: this person is not permitted to see or do it.
 * - unknown: the outcome cannot be known yet (e.g. not synced back).
 * - error: something failed; say what, and how to retry.
 */
export type StateKind =
  'empty' | 'no-results' | 'offline' | 'locked' | 'refused' | 'unknown' | 'error';

const LOOKS: Record<StateKind, { icon: IconName; frame: string; mark: string }> = {
  empty: { icon: 'empty', frame: 'bg-surface-muted', mark: 'text-ink-muted' },
  'no-results': { icon: 'search', frame: 'bg-surface-muted', mark: 'text-ink-muted' },
  offline: { icon: 'offline', frame: 'bg-amber-bg', mark: 'text-amber-text' },
  locked: { icon: 'lock', frame: 'bg-surface-muted', mark: 'text-ink-soft' },
  refused: { icon: 'refused', frame: 'bg-slate-bg', mark: 'text-slate-text' },
  unknown: { icon: 'info', frame: 'bg-surface-muted', mark: 'text-ink-soft' },
  error: { icon: 'warning', frame: 'bg-danger-bg', mark: 'text-danger-strong' },
};

type Props = {
  kind: StateKind;
  title: string;
  /** Why this state is showing and what it means for the person's work. */
  children?: ReactNode;
  /** The way forward: a retry, a clear-filters, a link to request access. */
  action?: ReactNode;
  className?: string;
};

export const StateMessage = ({ kind, title, children, action, className = '' }: Props) => {
  const look = LOOKS[kind];

  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      className={`flex items-start gap-3 rounded-card p-4 md:p-5 ${look.frame} ${className}`}
    >
      <Icon name={look.icon} className={`mt-0.5 h-5 w-5 ${look.mark}`} />
      <div className="min-w-0 flex-1">
        <p className="text-card-title text-ink">{title}</p>
        {children ? <div className="mt-1 text-sm text-ink-soft">{children}</div> : null}
        {action ? <div className="mt-3 flex flex-wrap gap-2">{action}</div> : null}
      </div>
    </div>
  );
};
