import { useEffect, useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Button, Icon, Tag } from '@/ui';
import { useAuth, useAuthorizationContext, useSession } from '@/session';
import { useAppointments } from '@/modules/front-desk/appointments';
import { readDeviceUnit, useIncomingHandoffs, useUnits } from '@/modules/operations/units';
import { UNIT_QUEUE_VISIBLE } from '@/app/navigation';
import { patientChartPath, visitRecordPath } from '@/modules/front-desk/patients';
import { usePatients } from '@/modules/front-desk/search';
import { useStock } from '@/modules/inventory/stock';
import { formatMoney } from '@/lib/money';
import { dashboardAccess } from './dashboardModel';
import { useDashboard } from './useDashboard';
import { WorkforceHome } from '@/modules/operations/workforce';
import { SetupProgressCard } from '@/modules/administration/setup';
import { NotificationList } from '@/app/NotificationList';

const Section = ({
  title,
  description,
  to,
  linkLabel = 'View all',
  count,
  loading,
  error,
  reload,
  children,
}: {
  title: string;
  description?: string;
  to: string;
  linkLabel?: string;
  count?: number;
  loading?: boolean;
  error?: Error;
  reload?: () => void;
  children: ReactNode;
}) => {
  const id = useId();

  const renderBody = () => {
    if (loading) {
      return (
        <div role="status" aria-label={`Loading ${title.toLowerCase()}`} className="space-y-3 p-5">
          <div className="h-4 w-2/3 animate-pulse rounded bg-surface-container" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-surface-container" />
        </div>
      );
    }

    if (error) {
      return (
        <div role="alert" className="p-4 text-sm">
          <p className="text-danger">{title} could not be read from this device.</p>
          <Button fullWidth={false} variant="ghost" onClick={reload}>
            Try again
          </Button>
        </div>
      );
    }

    return children;
  };

  return (
    <section
      aria-labelledby={id}
      className="min-w-0 overflow-hidden rounded-card border border-outline-soft bg-surface-raised"
    >
      <div className="flex items-center justify-between gap-3 border-b border-outline-soft px-4 py-3 md:px-5">
        <div>
          <h2 id={id} className="flex items-center gap-2 text-card-title">
            {title}
            {!loading && !error && count !== undefined ? (
              <span className="text-ink-muted">· {count}</span>
            ) : null}
          </h2>
          {description ? <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p> : null}
        </div>
        <Link
          to={to}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-sm font-bold text-brand hover:underline"
        >
          {linkLabel}
          <Icon name="chevron" className="h-4 w-4" />
        </Link>
      </div>
      {renderBody()}
    </section>
  );
};

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="p-5 text-sm leading-relaxed text-ink-muted">{children}</p>
);

const dateTime = (at: string) =>
  new Date(at).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

/** A greeting by the time of day on this device. */
const greetingFor = (date: Date) => {
  const hour = date.getHours();

  if (hour < 12) {
    return 'Good morning';
  }

  if (hour < 17) {
    return 'Good afternoon';
  }

  return 'Good evening';
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

const StockAttention = () => {
  const query = useStock();
  const low = query.data?.items.filter((item) => item.balance <= (item.reorderLevel ?? 0)) ?? [];

  if (!query.loading && !query.error && !low.length) {
    return null;
  }

  return (
    <Section
      title="Low stock"
      to="/stock?level=low"
      linkLabel="Open stock"
      count={low.length}
      loading={query.loading}
      error={query.error}
      reload={query.reload}
    >
      <ul className="divide-y divide-outline-soft">
        {low.slice(0, 3).map((item) => (
          <li key={item.id}>
            <Link
              to={`/stock?item=${encodeURIComponent(item.id)}`}
              className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 text-sm md:px-5"
            >
              <span className="font-bold">{item.name}</span>
              <span className="text-right font-mono text-amber-text">
                {item.balance} {item.unitOfMeasure ?? 'units'}
                {item.balance < 0 ? (
                  <span className="block font-sans text-xs">Check physical count</span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
};

const UnitWork = () => {
  const units = useUnits();
  const patients = usePatients();
  const unitId = readDeviceUnit();
  const incoming = useIncomingHandoffs(unitId);
  const unit = units.data?.find((candidate) => candidate.id === unitId && candidate.active);
  const names = new Map(patients.data?.map((patient) => [patient.patientId, patient.fullName]));

  const renderIncomingPatients = () => {
    if (!unit) {
      return (
        <Empty>Select a unit to see incoming work. You can change units whenever you move.</Empty>
      );
    }

    if (!incoming.data?.length) {
      return <Empty>No unfinished handoffs to {unit.name} on this device.</Empty>;
    }

    return (
      <ul className="divide-y divide-outline-soft">
        {incoming.data.slice(0, 3).map((handoff) => (
          <li key={handoff.id} className="p-4 md:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">{names.get(handoff.patientId) ?? handoff.patientId}</span>
              <Tag tone={handoff.status === 'received' ? 'slate' : 'amber'}>
                {handoff.status === 'received' ? 'Arrived' : 'On the way'}
              </Tag>
            </div>
            <p className="mt-2 text-sm text-ink-soft">{handoff.instruction}</p>
            <p className="mt-2 text-xs text-ink-muted">Sent {dateTime(handoff.createdOn)}</p>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <Section
      title="Unit work"
      description={
        unit
          ? `${unit.name} · instructions sent here`
          : 'Choose the unit this device is working in.'
      }
      to="/units"
      linkLabel={unit ? 'Open queue' : 'Choose unit'}
      count={unit ? incoming.data?.length : undefined}
      loading={units.loading || incoming.loading || patients.loading}
      error={units.error ?? incoming.error ?? patients.error}
      reload={() => {
        units.reload();
        incoming.reload();
        patients.reload();
      }}
    >
      {renderIncomingPatients()}
    </Section>
  );
};

const FacilityWork = () => {
  const { roster, loading, error, reload } = useAuth();
  const context = useAuthorizationContext();
  const units = useUnits();

  const canStaff =
    context.permissions.some((permission) =>
      ['staff:manage', 'staff:permission', 'staff:deactivate', 'roster:assign'].includes(
        permission,
      ),
    ) ||
    context.roles?.includes('facility_admin') ||
    context.role === 'facility_admin';

  const actions = [
    ...(canStaff
      ? [
          {
            label: 'Staff',
            detail: `${roster.length} active staff`,
            to: '/admin/staff',
            icon: 'patients' as const,
          },
        ]
      : []),
    ...(context.permissions.includes('unit:manage')
      ? [
          {
            label: 'Units & rooms',
            detail: `${units.data?.filter((unit) => unit.active).length ?? 0} active units`,
            to: '/admin/units',
            icon: 'referrals' as const,
          },
        ]
      : []),
    ...(context.permissions.includes('fee_item:manage')
      ? [
          {
            label: 'Prices',
            detail: 'The hospital price list',
            to: '/billing/prices',
            icon: 'registers' as const,
          },
        ]
      : []),
    ...(context.permissions.includes('device:enroll') ||
    context.permissions.includes('device:revoke')
      ? [
          {
            label: 'Facility devices',
            detail: 'Enrollment and device access',
            to: '/settings/devices',
            icon: 'lock' as const,
          },
        ]
      : []),
  ];

  return (
    <Section
      title="Facility management"
      to="/settings"
      linkLabel="Settings"
      loading={loading || units.loading}
      error={error ?? units.error}
      reload={() => {
        reload();
        units.reload();
      }}
    >
      {actions.length ? (
        <ul className="divide-y divide-outline-soft">
          {actions.map((action) => (
            <li key={action.to}>
              <Link
                to={action.to}
                className="flex min-h-[76px] items-center gap-3 px-4 py-3 hover:bg-brand-wash md:px-5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-wash text-brand">
                  <Icon name={action.icon} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{action.label}</span>
                  <span className="mt-0.5 block text-xs text-ink-muted">{action.detail}</span>
                </span>
                <Icon name="chevron" className="h-4 w-4 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Open Settings to manage the facility.</Empty>
      )}
      {!units.loading &&
      !units.error &&
      units.data?.every((unit) => !unit.active) &&
      context.permissions.includes('unit:manage') ? (
        <div className="m-4 rounded-field border border-amber-border bg-amber-bg p-3 text-sm">
          <p className="font-bold text-amber-text">Finish unit setup</p>
          <p className="mt-1 text-ink-soft">Add the rooms or services patients can be sent to.</p>
          <Link
            className="mt-2 inline-flex min-h-[44px] items-center font-bold text-brand"
            to="/admin/units"
          >
            Add units
            <Icon name="chevron" className="ml-1 h-4 w-4" />
          </Link>
        </div>
      ) : null}
    </Section>
  );
};

export const Dashboard = () => {
  const { user, shift, notifications, notificationsLoading, notificationsError } = useSession();
  const context = useAuthorizationContext();
  const access = dashboardAccess(context);
  const careFirst = access.care && context.role !== 'cashier' && context.role !== 'records_officer';
  const billingFirst = access.billing && context.role === 'cashier';
  const { care, billing, today } = useDashboard(access);
  const appointments = useAppointments();

  const todayAppointments = appointments.appointments.filter(
    (appointment) => appointment.group === 'today',
  );

  const earlier = appointments.appointments.filter(
    (appointment) => appointment.group === 'overdue',
  ).length;

  const review = notifications.filter((notification) => notification.kind === 'conflict').length;
  useEffect(() => {
    document.title = 'Home · Geneus Health';
  }, []);

  const carePanel = access.care ? (
    <Section
      title="Your work now"
      to="/encounters?queue=all&visitStatus=Open"
      count={care.data?.open.length}
      loading={care.loading}
      error={care.error}
      reload={care.reload}
    >
      {!care.data?.open.length ? (
        <Empty>No visits in progress.</Empty>
      ) : (
        <ul className="divide-y divide-outline-soft">
          {care.data.open.slice(0, 4).map((visit) => (
            <li
              key={visit.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-5"
            >
              <Avatar size="sm" tone="green" className="h-9 w-9 text-xs">
                {initialsOf(visit.patientName)}
              </Avatar>
              <div className="min-w-0 flex-1 basis-[150px]">
                <h3 className="font-semibold">{visit.patientName}</h3>
                <p className="break-all font-mono text-xs text-ink-muted">{visit.patientId}</p>
              </div>
              <div className="min-w-0 basis-[140px] text-sm">
                <p>{visit.nextAction}</p>
                <p className="text-xs text-ink-muted">Started {dateTime(visit.openedOn)}</p>
              </div>
              <Link
                to={
                  context.permissions.includes('encounter:record')
                    ? visitRecordPath(visit.patientId, visit.id, '/home')
                    : patientChartPath(visit.patientId, 'visits', { visit: visit.id })
                }
                className="ui-button bg-brand text-white hover:bg-brand-hover"
              >
                {context.permissions.includes('encounter:record') ? 'Continue' : 'View'}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  ) : null;

  const appointmentsPanel = access.appointments ? (
    <Section
      title="Booked for today"
      to="/appointments?group=today"
      count={todayAppointments.length}
      loading={appointments.loading}
      error={appointments.error}
      reload={appointments.reload}
    >
      {!todayAppointments.length ? (
        <Empty>No bookings for today.</Empty>
      ) : (
        <ul className="divide-y divide-outline-soft">
          {todayAppointments.slice(0, 3).map((appointment) => (
            <li key={appointment.id}>
              <Link
                to={patientChartPath(appointment.patient.id, 'appointments')}
                className="flex min-h-[80px] items-start gap-3 px-4 py-4 hover:bg-brand-wash md:px-5"
              >
                <span className="pt-0.5 font-mono text-sm font-semibold text-brand">
                  {appointment.when}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{appointment.patient.name}</span>
                  <span className="mt-1 block text-sm text-ink-soft">{appointment.reason}</span>
                </span>
                <Tag tone={appointment.encounterId ? 'slate' : 'neutral'}>
                  {appointment.encounterId ? 'Visit started' : 'Booked'}
                </Tag>
                <Icon name="chevron" className="mt-1 h-4 w-4 text-ink-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  ) : null;

  const billingPanel = access.billing ? (
    <Section
      title="Outstanding bills"
      to="/billing?tab=collections"
      linkLabel="Open billing"
      count={
        billing.data
          ? new Set(billing.data.accounts.map((account) => account.patientId)).size
          : undefined
      }
      loading={billing.loading}
      error={billing.error}
      reload={billing.reload}
    >
      {billing.data?.collected.length ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-outline-soft bg-brand-wash px-4 py-3 text-sm md:px-5">
          <span className="text-ink-soft">Collected today</span>
          {billing.data.collected.map(([currency, amount]) => (
            <strong key={currency} className="font-mono text-brand">
              {formatMoney(amount, currency)}
            </strong>
          ))}
        </div>
      ) : null}
      {!billing.data?.accounts.length ? (
        <Empty>No outstanding bills.</Empty>
      ) : (
        <ul className="divide-y divide-outline-soft">
          {billing.data.accounts.slice(0, 3).map((account) => (
            <li key={account.patientId + account.currency}>
              <Link
                to={`/billing?${new URLSearchParams({ tab: 'collections', patient: account.patientId })}`}
                className="flex min-h-[80px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 hover:bg-brand-wash md:px-5"
              >
                <span className="min-w-0 flex-1 basis-[140px]">
                  <span className="block font-bold">{account.name}</span>
                  <span className="mt-1 block break-all font-mono text-[11px] text-ink-muted">
                    {account.patientId}
                  </span>
                </span>
                <span className="font-mono text-sm font-bold">
                  {formatMoney(account.outstanding, account.currency)}
                </span>
                <Icon name="chevron" className="h-4 w-4 text-brand" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  ) : null;

  const renderNotificationNotice = () => {
    if (notificationsError) {
      return (
        <div
          role="alert"
          className="rounded-field border border-amber-border bg-amber-bg p-4 text-sm"
        >
          Review alerts could not be read.{' '}
          <Link to="/sync" className="font-bold text-brand underline">
            Check sync & review
          </Link>
        </div>
      );
    }

    if (!notificationsLoading && review > 0) {
      return (
        <section
          aria-label="Needs attention"
          className="flex flex-wrap items-center gap-3 rounded-card border border-amber-border bg-amber-bg px-4 py-3"
        >
          <Icon name="warning" className="h-5 w-5 text-amber-text" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-amber-text">
              {review} {review === 1 ? 'record needs' : 'records need'} review
            </h2>
          </div>
          <Link
            to="/sync"
            className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"
          >
            Review records
            <Icon name="chevron" className="h-4 w-4" />
          </Link>
        </section>
      );
    }

    return null;
  };

  const renderFirstPanel = () => {
    if (careFirst) {
      return carePanel;
    }

    if (billingFirst) {
      return billingPanel;
    }

    return appointmentsPanel;
  };

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 px-4 py-5 md:gap-6 md:px-7 md:py-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold text-ink-muted">
            {new Date(today + 'T12:00:00').toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
          <h1 className="mt-1 text-page-title">
            {greetingFor(new Date())}, {user.name}
          </h1>
        </div>
        {shift && !shift.ended ? <Tag>Shift ends {shift.endsAtLabel}</Tag> : null}
      </header>
      <SetupProgressCard />
      <WorkforceHome />
      {notifications.some((notification) => notification.kind !== 'conflict') ? (
        <section
          aria-labelledby="home-attention"
          className="overflow-hidden rounded-card border border-outline-soft bg-white"
        >
          <h2
            id="home-attention"
            className="border-b border-outline-soft px-4 py-3 text-[17px] font-extrabold md:px-5"
          >
            Needs your attention
          </h2>
          <NotificationList
            notifications={notifications
              .filter((notification) => notification.kind !== 'conflict')
              .slice(0, 4)}
            loading={notificationsLoading}
            error={notificationsError}
            onDone={() => undefined}
          />
        </section>
      ) : null}
      {renderNotificationNotice()}
      <div className="order-1 grid items-start gap-5 xl:order-none xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          {renderFirstPanel()}
          {careFirst || billingFirst ? appointmentsPanel : null}
          {!access.care && !access.billing ? (
            <section className="rounded-card border border-outline-soft bg-white p-5">
              <h2 className="text-card-title">Daily registers</h2>
              <Link
                to="/registers"
                className="mt-3 inline-flex min-h-[44px] items-center gap-1 font-bold text-brand"
              >
                Open registers
                <Icon name="chevron" className="h-4 w-4" />
              </Link>
            </section>
          ) : null}
        </div>
        <div className="min-w-0 space-y-5">
          {!careFirst ? carePanel : null}
          {access.care && UNIT_QUEUE_VISIBLE ? <UnitWork /> : null}
          {!billingFirst ? billingPanel : null}
          {access.facility ? <FacilityWork /> : null}
          {access.stock ? <StockAttention /> : null}
          {access.appointments && !appointments.loading && !appointments.error && earlier > 0 ? (
            <section className="rounded-card border border-outline-soft bg-white p-4">
              <h2 className="text-sm font-bold">Earlier bookings to review</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {earlier} {earlier === 1 ? 'booking has' : 'bookings have'} a past date and no
                completed linked visit. Check what happened before taking action.
              </p>
              <Link
                to="/appointments?group=overdue"
                className="mt-2 inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"
              >
                Review bookings
                <Icon name="chevron" className="h-4 w-4" />
              </Link>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
};
