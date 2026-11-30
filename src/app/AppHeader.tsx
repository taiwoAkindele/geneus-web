import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Button, Icon, useToast } from '@/ui';
import {
  useAuth,
  useAuthorizationContext,
  formatCountdown,
  useSession,
  useShiftCountdown,
  type Shift,
} from '@/session';
import { accessLabel } from '@/session/accessPolicy';
import { SyncPill } from './SyncPill';
import { NotificationList } from './NotificationList';
import { FacilitySwitcher } from './FacilitySwitcher';

/**
 * One facility identity, sync indicator and alert entry point across screen sizes.
 * The phone dock remains available for primary work, More and Account. Screen
 * AppBars stick below this header using the shared `--app-header-h` offset.
 */
const NotificationCenter = ({ onClose }: { onClose: () => void }) => {
  const { notifications, notificationsLoading, notificationsError } = useSession();
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', close);

    return () => document.removeEventListener('keydown', close);
  }, [onClose]);

  return (
    <>
      {/* Backdrop — tap anywhere to dismiss. */}
      <button
        type="button"
        aria-label="Close notifications"
        onClick={onClose}
        className="fixed inset-0 z-40 min-h-0 cursor-default bg-transparent"
      />
      <div className="absolute right-3 top-[52px] z-50 w-[min(92vw,360px)] overflow-hidden rounded-card border border-outline-soft bg-white shadow-sheet">
        <div className="flex items-center justify-between border-b border-outline-soft px-4 py-3">
          <span className="text-sm font-bold text-ink">Notifications</span>
          <span className="text-xs text-ink-muted">{notifications.length}</span>
        </div>
        <div className="max-h-[60vh] overflow-auto">
          <NotificationList
            notifications={notifications}
            loading={notificationsLoading}
            error={notificationsError}
            onDone={onClose}
          />
        </div>
      </div>
    </>
  );
};

type AppHeaderProps = {
  onProfile?: () => void;
  withSidebar?: boolean;
};

export const AppHeader = ({ onProfile, withSidebar = false }: AppHeaderProps) => {
  const navigate = useNavigate();
  const { user, shift, access, unreadCount, markAllRead } = useSession();
  const [open, setOpen] = useState(false);

  const toggle = () => {
    setOpen((o) => {
      if (!o) {
        markAllRead();
      }

      return !o;
    });
  };

  return (
    <header className="sticky top-0 z-30 flex min-h-[var(--app-header-h,64px)] items-center gap-2 border-b border-outline-soft bg-surface-raised px-3 pt-[env(safe-area-inset-top)] sm:gap-3 lg:px-[var(--workspace-gutter,24px)]">
      {/* Facility identity */}
      <button
        type="button"
        onClick={() => navigate('/home')}
        className={`min-h-12 min-w-12 shrink-0 items-center gap-2 ${withSidebar ? 'hidden sm:flex md:hidden' : 'flex'}`}
        aria-label="Geneus Health home"
      >
        <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-brand text-white">
          <Icon name="plus" className="h-5 w-5" />
        </span>
        <span className="hidden text-base font-extrabold text-brand sm:inline">Geneus Health</span>
      </button>
      <FacilitySwitcher />

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* With the sidebar, its sync line says this in full; the pill is for phones. */}
        <Link
          to="/sync"
          title="Sync & review"
          className={`min-h-12 shrink-0 items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${withSidebar ? 'inline-flex md:hidden' : 'inline-flex'}`}
        >
          <SyncPill className="max-w-28 leading-tight sm:max-w-none" />
        </Link>

        {/* Notification bell */}
        <div className="relative">
          <button
            type="button"
            onClick={toggle}
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
            aria-expanded={open}
            className="relative flex h-12 w-12 min-h-0 items-center justify-center rounded-full text-ink-soft hover:bg-surface active:bg-surface-container"
          >
            <Icon name="bell" className="h-[22px] w-[22px]" />
            {unreadCount > 0 ? (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-[10px] font-bold leading-none text-white">
                {unreadCount}
              </span>
            ) : null}
          </button>
          {open ? <NotificationCenter onClose={() => setOpen(false)} /> : null}
        </div>
        {onProfile ? (
          <button
            type="button"
            onClick={onProfile}
            title={
              shift
                ? `Shift ${shift.ended ? 'ended' : 'ends'} at ${shift.endsAtLabel}`
                : accessLabel(access)
            }
            aria-label="Your profile and sign out"
            aria-haspopup="dialog"
            className={`min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-full px-1 text-sm font-semibold text-ink hover:bg-brand-wash ${withSidebar ? 'flex md:hidden' : 'flex'}`}
          >
            <Avatar tone="mint" size="sm">
              {user.initials}
            </Avatar>
          </button>
        ) : null}
      </div>
    </header>
  );
};

/** Colour ramp shared by the desktop banner and the mobile strip. */
/** Roster reminders are informational. Shift end never closes the session. */
const ShiftNotice = ({ shift, compact }: { shift: Shift; compact: boolean }) => {
  const [dismissed, setDismissed] = useState(false);
  const seconds = useShiftCountdown(shift.minutesLeft, shift.endsOn);
  const { signOut } = useAuth();

  if (dismissed || shift.minutesLeft > 30) {
    return null;
  }

  return (
    <div
      role="status"
      className={`items-center gap-2 border-amber-border bg-amber-bg px-4 py-2 text-amber-text ${compact ? 'flex border-t sm:hidden' : 'hidden border-b sm:flex'}`}
    >
      <Icon name="clock" className="h-[18px] w-[18px] flex-none" />
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold">
          {seconds === 0 ? (
            'Shift ended'
          ) : (
            <>
              Shift ends in <span className="font-mono">{formatCountdown(seconds)}</span>
            </>
          )}
        </div>
        <p className="text-xs">You stay signed in. Sign out when finished.</p>
      </div>
      <ExtendShiftAction />
      <Button
        variant="ghost"
        fullWidth={false}
        className="min-h-[44px] flex-none bg-white/70 px-2 py-2 text-[12px]"
        onClick={signOut}
      >
        Sign out
      </Button>
      {!compact ? (
        <button
          type="button"
          aria-label="Dismiss shift reminder"
          onClick={() => setDismissed(true)}
          className="flex h-9 w-9 min-h-0 flex-none items-center justify-center"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
};

export const ShiftBanner = () => {
  const { shift } = useSession();

  return shift ? <ShiftNotice key={shift.endsOn} shift={shift} compact={false} /> : null;
};

export const ShiftCountdownStrip = () => {
  const { shift } = useSession();

  return shift ? <ShiftNotice key={shift.endsOn} shift={shift} compact /> : null;
};

const ExtendShiftAction = () => {
  const { extendShift } = useSession();
  const context = useAuthorizationContext();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const allowed = context.permissions.includes('roster:extend');

  const extend = async () => {
    if (busy || !allowed) {
      return;
    }

    setBusy(true);

    try {
      await extendShift();
      toast('Shift extended');
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : 'Could not extend the shift', {
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return allowed ? (
    <Button
      variant="ghost"
      fullWidth={false}
      className="min-h-[44px] flex-none bg-white/70 px-2 py-2 text-[12px]"
      loading={busy}
      onClick={() => void extend()}
    >
      Extend
    </Button>
  ) : null;
};
