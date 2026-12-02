import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ServiceDefinition, Staff } from '@shared';
import { moduleSettingsFor } from '@/app/moduleSettings';
import { useLiveQuery, useSyncStatus } from '@/data';
import { allOfType } from '@/data/db';
import { laboratoryDraftEncounters } from '@/data/repos/drafts';
import { pendingWorkforceIds } from '@/data/repos/workforce';
import { listOpenRejections } from '@/data/repos/syncRejections';
import { useAuthorizationContext } from '@/session';
import { Button, Icon, SelectField, StateMessage, Tag, TextField } from '@/ui';
import { usePatients } from '@/modules/front-desk/search';
import { useRequestQueues, visitDate, type ServiceRequest } from '@/modules/clinical/encounter';
import { labRequestPath } from './LabRequestScreen';

const pageSize = 25;

const waitLabel = (requestedOn: string, now: number) => {
  const minutes = Math.max(0, Math.floor((now - Date.parse(requestedOn)) / 60_000));

  if (minutes < 60) {
    return `${minutes} min waiting`;
  }

  const hours = Math.floor(minutes / 60);
  return hours >= 24
    ? `${Math.floor(hours / 24)}d ${hours % 24}h waiting`
    : `${hours}h ${minutes % 60}m waiting`;
};

const loadLabDisplayData = async () => {
  const [definitions, staff] = await Promise.all([
    allOfType<ServiceDefinition>('service_definition'),
    allOfType<Staff>('staff'),
  ]);
  return {
    departments: new Map(
      definitions.flatMap((definition) =>
        definition.investigation?.department
          ? [[definition.id, definition.investigation.department] as const]
          : [],
      ),
    ),
    staff: new Map(staff.map((member) => [member.staffId, member.fullName])),
  };
};

const progress = (request: ServiceRequest, hasDraft: boolean) => {
  if (!request.pending.length) {
    return <Tag tone="green">Resulted</Tag>;
  }

  if (hasDraft) {
    return <Tag tone="amber">Draft saved</Tag>;
  }

  return (
    <Tag>
      {request.pending.length === request.items.length
        ? 'Awaiting results'
        : `${request.items.length - request.pending.length} of ${request.items.length} resulted`}
    </Tag>
  );
};

const loadResultDelivery = async () => {
  const [pending, rejected] = await Promise.all([pendingWorkforceIds(), listOpenRejections()]);
  return {
    pending,
    rejected: new Set(
      rejected.filter((row) => row.entityType === 'encounter_entry').map((row) => row.entityId),
    ),
  };
};

export const LaboratoryWorklist = () => {
  const context = useAuthorizationContext();
  const settings = moduleSettingsFor('laboratory', context);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const display = useLiveQuery(loadLabDisplayData, ['service_definition', 'staff']);
  const requests = useRequestQueues();
  const patients = usePatients();
  const drafts = useLiveQuery(
    useCallback(() => laboratoryDraftEncounters(context.userId), [context.userId]),
  );
  const sync = useSyncStatus();
  const delivery = useLiveQuery(loadResultDelivery, ['sync_rejection']);
  const reloadDelivery = delivery.reload;
  useEffect(() => reloadDelivery(), [reloadDelivery, sync.pending, sync.lastSyncedAt]);
  const [now, setNow] = useState(Date.now);
  const tab = params.get('tab');
  const results = tab === 'completed';
  const billing = tab === 'pricing';
  const open = requests.data?.lab.open ?? [];
  const completed = requests.data?.lab.completed ?? [];
  const query = params.get('q') ?? '';
  const filter = params.get('filter') ?? '';
  const section = params.get('section') ?? '';
  const page = Math.max(0, Math.trunc(Number(params.get('page')) || 0));
  const people = useMemo(
    () => new Map((patients.data ?? []).map((patient) => [patient.patientId, patient])),
    [patients.data],
  );
  const sections = [...new Set(display.data?.departments.values() ?? [])].sort();
  const hasDraft = (request: ServiceRequest) => drafts.data?.has(request.encounterId) ?? false;
  const hasSection = (request: ServiceRequest) =>
    request.investigations?.some(
      (item) =>
        item.serviceDefinitionId &&
        display.data?.departments.get(item.serviceDefinitionId) === section,
    );

  useEffect(() => {
    document.title = 'Laboratory · Geneus Health';
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') {
      next.delete('page');
    }
    setParams(next, { replace: true });
  };

  let source = open;
  let listHeading = 'Open requests';
  if (results) {
    source = completed;
    listHeading = 'Published results';
  } else if (billing) {
    source = [...open, ...completed].filter((request) => request.billingPending);
    listHeading = 'Billing review';
  }
  const visible = source.filter((request) => {
    const person = people.get(request.patientId);
    const matchesSearch = [person?.fullName, request.patientId, ...request.items].some((label) =>
      label?.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return (
      matchesSearch &&
      (!section || hasSection(request)) &&
      (results ||
        billing ||
        ((filter !== 'urgent' || request.urgent) && (filter !== 'draft' || hasDraft(request))))
    );
  });
  const rows = visible.slice(page * pageSize, (page + 1) * pageSize);
  const actionFor = (request: ServiceRequest) => {
    if (results || request.superseded) {
      return 'View report';
    }

    if (hasDraft(request)) {
      return 'Resume result draft';
    }

    return 'Open request';
  };

  const openRequest = (request: ServiceRequest) => {
    const route = request.superseded
      ? `/encounters/record?${new URLSearchParams({ patient: request.patientId, visit: request.encounterId })}`
      : labRequestPath(request.patientId, request.encounterId);
    navigate(route, {
      state: { laboratoryReturn: `/laboratory${params.size ? `?${params}` : ''}` },
    });
  };

  const deliveryLabel = (request: ServiceRequest) => {
    const ids = request.resultEntryIds ?? [];

    if (ids.some((id) => delivery.data?.rejected.has(id))) {
      return <Tag tone="amber">Sync needs review</Tag>;
    }

    if (ids.some((id) => delivery.data?.pending.has(id))) {
      return <Tag tone="amber">Awaiting sync</Tag>;
    }

    return ids.length && delivery.data && sync.hasSynced ? (
      <Tag tone="green">Synced</Tag>
    ) : (
      <Tag>Published</Tag>
    );
  };

  const requesterName = (request: ServiceRequest) =>
    request.requestedBy ? display.data?.staff.get(request.requestedBy) : undefined;

  const tabClass =
    'inline-flex min-h-[44px] items-center border-b-2 border-transparent px-1 text-ink-soft hover:text-ink aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-ink';

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-5 md:px-7 md:py-7">
      <header>
        <h1 className="text-page-title">Laboratory</h1>
        <nav
          aria-label="Laboratory navigation"
          className="mt-3 flex flex-wrap gap-x-6 border-b border-outline-soft text-sm"
        >
          <Link
            to="/laboratory"
            aria-current={!results && !billing ? 'page' : undefined}
            className={tabClass}
          >
            Worklist
          </Link>
          <Link
            to="/laboratory?tab=completed"
            aria-current={results ? 'page' : undefined}
            className={tabClass}
          >
            Results
          </Link>
          {settings.pages.some(({ key }) => key === 'tests') ? (
            <Link className={tabClass} to="/laboratory/settings/tests">
              Test catalogue
            </Link>
          ) : null}
          {context.permissions.includes('result_template:manage') ? (
            <Link className={tabClass} to="/laboratory/settings/templates">
              Result templates
            </Link>
          ) : null}
        </nav>
      </header>
      {!results && !billing ? (
        <div className="grid grid-cols-3 gap-2 md:gap-4">
          {[
            { key: '', label: 'Open requests', count: open.length },
            {
              key: 'urgent',
              label: 'Urgent',
              count: open.filter((request) => request.urgent).length,
            },
            { key: 'draft', label: 'Drafts to resume', count: open.filter(hasDraft).length },
          ].map(({ key, label, count }) => (
            <button
              key={label}
              type="button"
              aria-pressed={filter === key}
              onClick={() => update('filter', key)}
              className="rounded-card border border-outline-soft bg-surface-raised p-3 text-left hover:border-outline-hair aria-pressed:border-brand aria-pressed:bg-brand-wash md:p-5"
            >
              <span className="block text-sm text-ink-soft">{label}</span>
              <strong className="mt-1 block text-figure">{count}</strong>
            </button>
          ))}
        </div>
      ) : null}
      <section
        className="min-w-0 overflow-hidden rounded-card border border-outline-soft bg-surface-raised"
        aria-label={results ? 'Published results' : 'Laboratory requests'}
      >
        <div className="grid items-end gap-2 p-4 md:grid-cols-[1fr_220px]">
          <TextField
            label={`Search ${listHeading.toLowerCase()}`}
            type="search"
            placeholder="Patient name, ID or test"
            value={query}
            onChange={(event) => update('q', event.target.value)}
          />
          <SelectField
            label="Lab section"
            value={section}
            options={[
              { value: '', label: 'All sections' },
              ...sections.map((name) => ({ value: name, label: name })),
            ]}
            onChange={(event) => update('section', event.target.value)}
          />
        </div>
        {requests.loading || patients.loading ? (
          <p className="px-4 pb-4 text-sm text-ink-soft" role="status">
            Reading requests…
          </p>
        ) : null}
        {requests.error || patients.error ? (
          <div className="px-4 pb-4">
            <StateMessage
              kind="error"
              title="Requests could not be read"
              action={
                <Button
                  variant="outlined"
                  fullWidth={false}
                  onClick={() => {
                    requests.reload();
                    patients.reload();
                  }}
                >
                  Try again
                </Button>
              }
            />
          </div>
        ) : null}
        {!requests.loading && !requests.error && !rows.length ? (
          <div className="px-4 pb-4">
            <StateMessage
              kind={query || section || filter ? 'no-results' : 'empty'}
              title={query || section || filter ? 'No requests match' : 'No requests waiting'}
            />
          </div>
        ) : null}
        <ul className="divide-y divide-outline-soft border-t border-outline-soft">
          {rows.map((request) => {
            const requester = requesterName(request);

            return (
              <li key={request.id}>
                <button
                  type="button"
                  className="grid w-full items-center gap-2 px-4 py-3.5 text-left hover:bg-surface focus-visible:outline-offset-[-2px] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_auto_1rem] md:gap-4"
                  onClick={() => openRequest(request)}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">
                      {people.get(request.patientId)?.fullName ?? 'Patient not on this device'}
                    </span>
                    <span className="break-all font-mono text-xs text-ink-soft">
                      {request.patientId}
                    </span>
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block break-words">{request.items.join(', ')}</span>
                    <span className="text-xs text-ink-soft">
                      {visitDate(request.completedOn ?? request.requestedOn)}
                      {!results && !billing ? ` · ${waitLabel(request.requestedOn, now)}` : ''}
                      {requester ? ` · ${requester}` : ''}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    {request.urgent && !results ? <Tag tone="amber">! Urgent</Tag> : null}
                    {results ? deliveryLabel(request) : progress(request, hasDraft(request))}
                    {request.billingPending ? <Tag>Billing review</Tag> : null}
                  </span>
                  <Icon name="chevron" className="hidden h-4 w-4 text-ink-muted md:block" />
                  <span className="sr-only">{actionFor(request)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {visible.length > pageSize ? (
          <div className="flex justify-between border-t border-outline-soft p-3">
            <Button
              variant="outlined"
              fullWidth={false}
              disabled={page === 0}
              onClick={() => update('page', String(page - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outlined"
              fullWidth={false}
              disabled={(page + 1) * pageSize >= visible.length}
              onClick={() => update('page', String(page + 1))}
            >
              Next
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
};
