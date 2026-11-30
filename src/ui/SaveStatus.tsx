import { Icon, type IconName } from './Icon';

/**
 * Where a piece of work has got to. "Saved on this device", "signed on this
 * device" and "accepted after sync" are different promises, so each is its own
 * state and none is shortened to "Saved".
 */
export type SaveState =
  'saving' | 'draft-saved' | 'saved-local' | 'signed-local' | 'accepted' | 'rejected';

const STATES: Record<SaveState, { label: string; icon: IconName; tone: string }> = {
  saving: { label: 'Saving…', icon: 'sync', tone: 'text-ink-muted' },
  'draft-saved': { label: 'Draft saved on this device', icon: 'check', tone: 'text-brand' },
  'saved-local': {
    label: 'Saved on this device · waiting to sync',
    icon: 'clock',
    tone: 'text-amber-text',
  },
  'signed-local': {
    label: 'Signed on this device · waiting to sync',
    icon: 'clock',
    tone: 'text-amber-text',
  },
  accepted: { label: 'Accepted after sync', icon: 'check', tone: 'text-brand' },
  rejected: {
    label: 'Not accepted after sync · review needed',
    icon: 'warning',
    tone: 'text-danger-strong',
  },
};

const timeLabel = (at: Date) => at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

type Props = {
  state: SaveState;
  /** When the state was reached; shown as a time after the label. */
  at?: Date;
  className?: string;
};

export const SaveStatus = ({ state, at, className = '' }: Props) => {
  const { label, icon, tone } = STATES[state];

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 text-sm font-medium ${tone} ${className}`}
    >
      <Icon name={icon} className="h-4 w-4" />
      <span>
        {label}
        {at ? ` · ${timeLabel(at)}` : ''}
      </span>
    </span>
  );
};
