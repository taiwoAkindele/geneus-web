import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

type NoteTone = 'muted' | 'amber' | 'danger';

const NOTE_TONES: Record<NoteTone, string> = {
  muted: 'text-ink-muted',
  amber: 'text-amber-text',
  danger: 'text-danger-strong',
};

type Props = {
  label: string;
  value: ReactNode;
  /** What the figure means or is compared with, e.g. "116 at this time yesterday". */
  note?: ReactNode;
  noteTone?: NoteTone;
  /** Money and identifiers read better with every digit the same width. */
  monospace?: boolean;
  /** Where to go to act on this figure. */
  to?: string;
  className?: string;
};

/**
 * One figure in a bordered tile, as on the queue and overview pages. A figure
 * always carries its label; colour on the note never carries meaning alone.
 */
export const StatTile = ({
  label,
  value,
  note,
  noteTone = 'muted',
  monospace = false,
  to,
  className = '',
}: Props) => {
  const body = (
    <>
      <div className="text-sm text-ink-soft">{label}</div>
      <div
        className={`mt-2 text-ink ${monospace ? 'font-mono text-xl font-semibold leading-9' : 'text-figure'}`}
      >
        {value}
      </div>
      {note ? <div className={`mt-1 text-[13px] ${NOTE_TONES[noteTone]}`}>{note}</div> : null}
    </>
  );

  const frame = `block rounded-card border border-outline-soft bg-surface-raised p-4 md:p-5 ${className}`;

  if (to) {
    return (
      <Link to={to} className={`${frame} hover:border-outline-hair hover:bg-surface-muted`}>
        {body}
      </Link>
    );
  }

  return <div className={frame}>{body}</div>;
};
