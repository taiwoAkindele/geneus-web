import { Link, useLocation } from 'react-router-dom';
import { indicatorFor, useSyncStatus, type IndicatorStatus, type SyncState } from '@/data';
import { Icon, type IconName } from '@/ui';

type SyncLine = {
  icon: IconName;
  tone: string;
  title: string;
  detail?: string;
};

const timeLabel = (at: Date) => at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const changes = (count: number) => (count === 1 ? '1 change' : `${count} changes`);

const lastSynced = (sync: SyncState) =>
  sync.lastSyncedAt ? `Last synced ${timeLabel(sync.lastSyncedAt)}` : 'Not synced yet';

/**
 * Says exactly where this device's work stands: saved here and waiting, on its
 * way, or accepted. "Saved on this device" never reads as "synced".
 */
const syncLineFor = (status: IndicatorStatus, sync: SyncState): SyncLine => {
  if (status === 'error') {
    return {
      icon: 'warning',
      tone: 'text-danger-strong',
      title: 'Sync needs attention',
      detail: 'Open to review what has not reached the server',
    };
  }

  if (status === 'syncing') {
    return {
      icon: 'sync',
      tone: 'text-slate-text',
      title: sync.pending > 0 ? `Syncing ${changes(sync.pending)}…` : 'Syncing…',
      detail: lastSynced(sync),
    };
  }

  if (status === 'pending') {
    return {
      icon: 'clock',
      tone: 'text-amber-text',
      title: `${changes(sync.pending)} saved on this device`,
      detail: 'Waiting to sync · offline',
    };
  }

  if (status === 'offline') {
    return {
      icon: 'offline',
      tone: 'text-amber-text',
      title: 'Offline',
      detail: `New work saves on this device · ${lastSynced(sync)}`,
    };
  }

  return {
    icon: 'check',
    tone: 'text-brand',
    title: 'All changes synced',
    detail: lastSynced(sync),
  };
};

export const SidebarSyncStatus = () => {
  const { pathname } = useLocation();
  const sync = useSyncStatus();
  const line = syncLineFor(indicatorFor(sync), sync);

  return (
    <Link
      to="/sync"
      aria-current={pathname === '/sync' ? 'page' : undefined}
      className="flex items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-surface aria-[current=page]:bg-brand-wash"
    >
      <Icon name={line.icon} className={`mt-0.5 h-4 w-4 ${line.tone}`} />
      <span className="min-w-0">
        <span className={`block text-sm font-medium ${line.tone}`}>{line.title}</span>
        {line.detail ? <span className="block text-xs text-ink-muted">{line.detail}</span> : null}
      </span>
    </Link>
  );
};
