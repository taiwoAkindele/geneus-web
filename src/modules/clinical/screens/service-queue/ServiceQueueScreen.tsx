import { CatalogueBrowser } from '@/modules/finance/billing';
import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthorizationContext } from '@/session';
import {
  Button,
  DataTable,
  Icon,
  PageHeader,
  SectionTabs,
  StateMessage,
  Tag,
  type TableColumn,
} from '@/ui';
import { usePatients } from '@/modules/front-desk/search';
import { useRequestQueues, type ServiceRequest, visitDate } from '@/modules/clinical/encounter';
import { PatientChartAccess } from '@/modules/front-desk/patients';
import { labRequestPath } from './LabRequestScreen';
import { dispensePath } from './DispenseScreen';
import { ModuleSettingsMenu } from '@/app/ModuleSettingsMenu';
import { LaboratoryWorklist } from './LaboratoryWorklist';

type Station = 'lab' | 'pharmacy';

const COPY = {
  lab: {
    title: 'Laboratory',
    items: 'Tests',
    search: 'Patient name, ID or test',
    open: 'Record results',
    openTab: 'Open requests',
    empty: 'No test requests',
  },
  pharmacy: {
    title: 'Pharmacy',
    items: 'Medicines',
    search: 'Patient name, ID or medicine',
    open: 'Dispense',
    openTab: 'To dispense',
    empty: 'No prescriptions',
  },
} as const;

type QueueTab = 'open' | 'completed' | 'catalogue' | 'pricing';

const queueTabFor = (requested: string | null): QueueTab => {
  if (requested === 'catalogue' || requested === 'pricing' || requested === 'completed') {
    return requested;
  }

  return 'open';
};

/** One service's requests: open until resulted or dispensed, then completed. Only a search narrows them. */
export const ServiceQueueScreen = ({ station }: { station: Station }) => (
  <PatientChartAccess>
    {station === 'lab' ? <LaboratoryWorklist /> : <ServiceQueue station={station} />}
  </PatientChartAccess>
);

const ServiceQueue = ({ station }: { station: Station }) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const copy = COPY[station];
  const context = useAuthorizationContext();
  const queues = useRequestQueues();
  const patients = usePatients();
  const tab = queueTabFor(params.get('tab'));
  const query = (params.get('q') ?? '').trim().toLowerCase();
  const page = Math.max(0, Number(params.get('page')) || 0);
  useEffect(() => {
    document.title = `${copy.title} · Geneus Health`;
  }, [copy.title]);

  const set = (changes: Record<string, string>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);

        for (const [key, value] of Object.entries(changes)) {
          if (value) {
            next.set(key, value);
          } else {
            next.delete(key);
          }
        }

        return next;
      },
      { replace: true },
    );

  const patient = useMemo(
    () => new Map((patients.data ?? []).map((p) => [p.patientId, p])),
    [patients.data],
  );

  const queue = queues.data?.[station];

  const rows = useMemo(
    () =>
      (tab === 'pricing'
        ? [...(queue?.open ?? []), ...(queue?.completed ?? [])].filter((r) => r.billingPending)
        : (queue?.[tab === 'catalogue' ? 'open' : tab] ?? [])
      ).filter(
        (request) =>
          !query ||
          [
            patient.get(request.patientId)?.fullName ?? '',
            request.patientId,
            ...request.items,
          ].some((text) => text.toLowerCase().includes(query)),
      ),
    [queue, tab, query, patient],
  );

  const openStatusText = (r: ServiceRequest) => {
    if (station === 'lab') {
      if (r.pending.length === r.items.length) {
        return 'Awaiting results';
      }

      return `${r.items.length - r.pending.length} of ${r.items.length} resulted`;
    }

    return r.partSupplied ? 'Part supplied' : 'To dispense';
  };

  const doneStatusText = (r: ServiceRequest) => {
    if (station === 'lab') {
      return 'Resulted';
    }

    return r.quantityTracked ? 'Complete' : 'Dispensed';
  };

  /** A superseded lab request opens the visit's history instead of the request itself. */
  const requestPath = (r: ServiceRequest) => {
    if (station !== 'lab') {
      return dispensePath(r.patientId, r.encounterId, r.id);
    }

    if (r.superseded) {
      return `/encounters/record?${new URLSearchParams({ patient: r.patientId, visit: r.encounterId })}`;
    }

    return labRequestPath(r.patientId, r.encounterId);
  };

  const renderStatus = (r: ServiceRequest) => {
    if (r.billingPending) {
      return <Tag tone="amber">Billing review · {r.billingPending}</Tag>;
    }

    if (r.superseded) {
      return <Tag>Revised prescription</Tag>;
    }

    if (tab === 'open') {
      return <Tag tone={r.partSupplied ? 'slate' : 'amber'}>{openStatusText(r)}</Tag>;
    }

    return (
      <>
        <Tag tone="green">{doneStatusText(r)}</Tag>
        {r.completedOn ? (
          <p className="mt-1 text-xs text-ink-soft">{visitDate(r.completedOn)}</p>
        ) : null}
      </>
    );
  };

  const columns: TableColumn<ServiceRequest>[] = [
    {
      key: 'patient',
      label: 'Patient',
      sortValue: (r) => patient.get(r.patientId)?.fullName ?? r.patientId,
      render: (r) => (
        <div className="min-w-[140px]">
          <button
            type="button"
            className="min-h-0 text-left font-semibold text-ink hover:underline"
            onClick={() => navigate(requestPath(r))}
          >
            {patient.get(r.patientId)?.fullName ?? 'Patient not on this device'}
          </button>
          <p className="break-all font-mono text-xs text-ink-soft">{r.patientId}</p>
          <p className="mt-1 text-sm md:hidden">{r.items.join(', ')}</p>
          <div className="mt-2 md:hidden">{renderStatus(r)}</div>
        </div>
      ),
    },
    {
      key: 'requested',
      label: 'Requested',
      sortValue: (r) => r.requestedOn,
      className: 'hidden md:table-cell',
      render: (r) => visitDate(r.requestedOn),
    },
    {
      key: 'items',
      label: copy.items,
      className: 'hidden md:table-cell',
      render: (r) => <p className="max-w-[360px] break-words">{r.items.join(', ')}</p>,
    },
    {
      key: 'status',
      label: 'Status',
      className: 'hidden md:table-cell',
      render: (r) => renderStatus(r),
    },
    // Financial review is separate from clinical signing; earlier lab sources open visit history.
    {
      key: 'action',
      label: 'Action',
      render: (r) => {
        const to = requestPath(r);

        return tab === 'open' ? (
          <Button fullWidth={false} onClick={() => navigate(to)}>
            {r.partSupplied ? 'Continue' : copy.open}
          </Button>
        ) : (
          <Button variant="ghost" fullWidth={false} onClick={() => navigate(to)}>
            View
          </Button>
        );
      },
    },
  ];

  const renderQueue = () => {
    if (queues.loading || patients.loading) {
      return (
        <p role="status" className="text-sm text-ink-soft">
          Reading requests…
        </p>
      );
    }

    if (queues.error) {
      return (
        <StateMessage
          kind="error"
          title="Requests could not be read"
          action={
            <Button variant="outlined" fullWidth={false} onClick={queues.reload}>
              Try again
            </Button>
          }
        />
      );
    }

    if (rows.length) {
      return (
        <DataTable
          caption={`${copy.title} ${tab} requests`}
          uniformHeaders
          rows={rows}
          rowKey={(r) => r.id}
          page={page}
          onPageChange={(value) => set({ page: String(value) })}
          columns={columns}
          onRowOpen={(r) => navigate(requestPath(r))}
        />
      );
    }

    if (query) {
      return <StateMessage kind="no-results" title="No requests match this search" />;
    }

    return (
      <StateMessage
        kind="empty"
        title={`${copy.empty} ${tab === 'open' ? 'waiting' : 'completed yet'}`}
      />
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-5 md:px-7 md:py-7">
      <PageHeader
        title={copy.title}
        className="mb-0"
        actions={station === 'lab' ? <ModuleSettingsMenu module="laboratory" /> : undefined}
      />
      <SectionTabs
        label={`${copy.title} requests`}
        value={tab}
        onChange={(value) => set({ tab: value === 'open' ? '' : value, page: '' })}
        options={[
          { value: 'open', label: copy.openTab, count: queue?.open.length ?? 0 },
          { value: 'completed', label: 'Completed', count: queue?.completed.length ?? 0 },
          ...[
            {
              value: 'pricing',
              label: 'Billing review',
              count: [...(queue?.open ?? []), ...(queue?.completed ?? [])].filter(
                (r) => r.billingPending,
              ).length,
            },
          ],
          { value: 'catalogue', label: 'Catalogue' },
        ]}
      />
      {tab === 'pricing' ? (
        <p className="text-sm text-ink-soft">
          Waiting for a price or billing decision.
          {context.permissions.some((p) =>
            ['fee_item:manage', 'payment:receive', 'payment:waive'].includes(p),
          ) ? (
            <Link className="ml-2 font-bold text-brand" to="/billing?tab=review">
              Open financial review
            </Link>
          ) : null}
        </p>
      ) : null}
      {tab === 'catalogue' ? (
        <CatalogueBrowser initialCategory={station === 'lab' ? 'laboratory' : 'pharmacy'} />
      ) : (
        <>
          <div>
            <label htmlFor="request-search" className="sr-only">
              Search
            </label>
            <div className="flex items-center gap-3 rounded-field border border-outline bg-surface-raised px-3">
              <Icon name="search" className="h-5 w-5 shrink-0 text-ink-soft" />
              <input
                id="request-search"
                type="search"
                value={params.get('q') ?? ''}
                onChange={(e) => set({ q: e.target.value, page: '' })}
                placeholder={copy.search}
                className="min-w-0 flex-1 border-0 bg-transparent p-0 outline-none"
                autoComplete="off"
              />
            </div>
          </div>
          {renderQueue()}
        </>
      )}
    </div>
  );
};
