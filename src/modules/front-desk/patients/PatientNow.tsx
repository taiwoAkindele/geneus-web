import type { ReactNode } from 'react';
import {
  currentAllergies,
  effectiveEncounterEntries,
  outstandingResults,
  type ClinicalKind,
  type EncounterEntry,
} from '@shared';
import { Button, Icon, StateMessage, Tag } from '@/ui';
import { calendarDate } from '@/lib/calendarDate';
import type { PatientClinicalRecord } from '@/data/repos/clinical';
import { type BookedAppointment } from '@/modules/front-desk/appointments/types';
import {
  type EncounterSummary,
  visitDate,
  entryRows,
  EMPTY_ENCOUNTER_DATA,
  projectEncounter,
} from '@/modules/clinical/encounter';
import { observationHistory, clinicalTitle } from '@/modules/clinical/clinical';
import {
  PublishedLabReport,
  effectiveLabReport,
  isCriticalResult,
} from '@/modules/clinical/resultTemplates';
import { WardCareWorkspace } from '@/modules/clinical/inpatient';
import { PatientIdentityPanel } from './PatientIdentityPanel';
import type { HistoryView } from './patientRoutes';

const time = (at: string) =>
  new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const Panel = ({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <section className="rounded-card border border-outline-soft bg-surface-raised p-4 md:p-5">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-card-title">{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

/** One line of the summary; the whole row opens that part of the record. */
const SummaryRow = ({
  label,
  onOpen,
  children,
}: {
  label: string;
  onOpen: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    onClick={onOpen}
    className="flex min-h-0 w-full items-start gap-4 border-t border-outline-soft px-1 py-3 text-left first:border-t-0 hover:bg-surface-muted"
  >
    <span className="w-36 flex-none text-sm text-ink-soft">{label}</span>
    <span className="min-w-0 flex-1 text-sm">{children}</span>
    <Icon name="chevron" className="mt-0.5 h-4 w-4 text-ink-muted" />
  </button>
);

type Observation = readonly [label: string, value: string | undefined, unit: string];

const TextAction = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="min-h-[44px] text-sm font-bold text-brand hover:underline"
  >
    {children}
  </button>
);

type Result = {
  entry: EncounterEntry;
  encounterId: string;
  critical: boolean;
  unreviewed: boolean;
};

/** Results recorded today, plus any earlier result still waiting for clinical review. */
export const currentResults = (chart: PatientClinicalRecord, today = calendarDate()): Result[] => {
  const byEncounter = new Map<string, EncounterEntry[]>();

  for (const entry of chart.entries) {
    byEncounter.set(entry.encounterId, [...(byEncounter.get(entry.encounterId) ?? []), entry]);
  }

  const results: Result[] = [];

  for (const [encounterId, raw] of byEncounter) {
    const effective = effectiveEncounterEntries(raw);
    const unreviewed = new Set(outstandingResults(effective).unreviewed);

    for (const entry of effective.filter((candidate) => candidate.step === 'lab_results')) {
      const pending = unreviewed.has(entry.id);

      if (pending || calendarDate(entry.createdOn) === today) {
        results.push({
          entry,
          encounterId,
          critical: isCriticalResult(entry, raw),
          unreviewed: pending,
        });
      }
    }
  }

  return results.sort(
    (a, b) =>
      Number(b.critical) - Number(a.critical) || b.entry.createdOn.localeCompare(a.entry.createdOn),
  );
};

type Props = {
  patientId: string;
  chart?: PatientClinicalRecord;
  chartUnavailable?: ReactNode;
  admission?: ReactNode;
  openVisits: EncounterSummary[];
  history: EncounterSummary[];
  appointments: BookedAppointment[];
  canRecord: boolean;
  onVisit: (id: string, continueVisit?: boolean) => void;
  onHistory: (view: HistoryView) => void;
  onClinical: (kind: ClinicalKind) => void;
};

/**
 * The patient as they are now: the current stay or visit, what has been
 * recorded today, results waiting for review and what is still outstanding,
 * then the standing summary. Older care is in History.
 */
export const PatientNow = ({
  patientId,
  chart,
  chartUnavailable,
  admission,
  openVisits,
  history,
  appointments,
  canRecord,
  onVisit,
  onHistory,
  onClinical,
}: Props) => {
  if (admission) {
    return (
      <div>
        <h2 className="sr-only">Overview</h2>
        {/* The banner names the ward and bed; `admission` only says this is a stay. */}
        <WardCareWorkspace patientId={patientId} />
        {chart ? (
          <Summary
            patientId={patientId}
            chart={chart}
            history={history}
            appointments={appointments}
            onHistory={onHistory}
            onClinical={onClinical}
            onVisit={onVisit}
          />
        ) : null}
      </div>
    );
  }

  if (!chart) {
    return <>{chartUnavailable}</>;
  }

  const today = calendarDate();

  const observations = observationHistory(chart.entries).filter(
    (reading) => calendarDate(reading.recordedOn) === today,
  );

  const latest = observations[0];
  const results = currentResults(chart, today);
  const critical = results.filter((result) => result.critical && result.unreviewed);

  const notes = effectiveEncounterEntries(chart.entries)
    .filter((entry) => entry.step === 'complaint' && calendarDate(entry.createdOn) === today)
    .reverse();

  const pending = openVisits.flatMap((visit) =>
    outstandingResults(
      effectiveEncounterEntries(chart.entries.filter((entry) => entry.encounterId === visit.id)),
    ).pending.map((test) => ({ test, visit })),
  );

  const projected = (encounterId: string) => {
    const encounter = chart.encounters.find((candidate) => candidate.id === encounterId);

    return encounter
      ? projectEncounter({
          patientId,
          encounter,
          entries: chart.entries.filter((entry) => entry.encounterId === encounterId),
          draft: EMPTY_ENCOUNTER_DATA,
          skippedNow: [],
          staffNames: chart.staffNames,
        }).data
      : EMPTY_ENCOUNTER_DATA;
  };

  const author = (entry: EncounterEntry) =>
    chart.staffNames.get(entry.createdBy) ?? entry.createdBy;

  const nothingToday = !latest && !results.length && !notes.length && !pending.length;

  return (
    <div>
      <h2 className="sr-only">Overview</h2>
      {critical.length ? (
        <section
          role="alert"
          aria-label="Critical results"
          className="mb-5 rounded-field border-2 border-danger bg-danger-bg p-4"
        >
          <p className="font-extrabold text-danger-strong">
            Critical result{critical.length === 1 ? '' : 's'} not yet reviewed
          </p>
          <p className="mt-1 text-sm text-danger-strong">
            {critical
              .map((result) =>
                (result.entry.values.results as { test: string }[])
                  .map((item) => item.test)
                  .join(', '),
              )
              .join(' · ')}
          </p>
          {canRecord ? (
            <Button
              fullWidth={false}
              className="mt-3"
              onClick={() => onVisit(critical[0].encounterId, true)}
            >
              Review in visit
            </Button>
          ) : null}
        </section>
      ) : null}

      {nothingToday && !openVisits.length ? (
        <StateMessage kind="empty" title="Nothing recorded today" className="mb-4" />
      ) : null}

      <div
        className={`grid items-start gap-4 ${openVisits.length || pending.length ? 'lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : ''}`}
      >
        <div className="min-w-0 space-y-4">
          {latest ? (
            <Panel
              title="Latest observations"
              action={
                <span className="text-xs text-ink-muted">
                  {time(latest.recordedOn)} ·{' '}
                  {chart.staffNames.get(
                    chart.entries.find((entry) => entry.id === latest.id)?.createdBy ?? '',
                  ) ?? ''}
                </span>
              }
            >
              <dl className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
                {(
                  [
                    [
                      'Temperature',
                      latest.temperatureC === undefined ? undefined : String(latest.temperatureC),
                      '°C',
                    ],
                    [
                      'Blood pressure',
                      latest.systolicMmHg || latest.diastolicMmHg
                        ? `${latest.systolicMmHg ?? '—'}/${latest.diastolicMmHg ?? '—'}`
                        : undefined,
                      'mmHg',
                    ],
                    [
                      'Pulse',
                      latest.pulseBpm === undefined ? undefined : String(latest.pulseBpm),
                      '/min',
                    ],
                    [
                      'SpO₂',
                      latest.spo2Percent === undefined ? undefined : String(latest.spo2Percent),
                      '%',
                    ],
                    [
                      'Respiratory rate',
                      latest.respiratoryRate === undefined
                        ? undefined
                        : String(latest.respiratoryRate),
                      '/min',
                    ],
                    [
                      'Weight',
                      latest.weightKg === undefined ? undefined : String(latest.weightKg),
                      'kg',
                    ],
                  ] satisfies Observation[]
                )
                  .filter(([, value]) => value !== undefined)
                  .map(([label, value, unit]) => (
                    <div key={label} className="rounded-field bg-surface-container px-3 py-2.5">
                      <dt className="text-[13px] text-ink-soft">{label}</dt>
                      <dd className="mt-1 text-xl font-semibold">
                        {value}
                        <span className="ml-1 text-sm font-normal text-ink-soft">{unit}</span>
                      </dd>
                    </div>
                  ))}
              </dl>
              {observations.length > 1 ? (
                <p className="mt-2 text-xs text-ink-muted">
                  Latest of {observations.length} sets today
                </p>
              ) : null}
            </Panel>
          ) : null}

          {results.length ? (
            <Panel title="Results">
              <div className="space-y-4">
                {results.map((result) => {
                  const report = effectiveLabReport(result.entry, chart.entries);

                  return (
                    <article
                      key={result.entry.id}
                      className={`rounded-field border p-3 ${result.critical ? 'border-danger' : 'border-outline-soft'}`}
                    >
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        {result.critical ? <Tag tone="danger">Critical</Tag> : null}
                        {result.unreviewed ? (
                          <Tag tone="amber">Not yet reviewed</Tag>
                        ) : (
                          <Tag tone="green">Reviewed</Tag>
                        )}
                        <span className="text-xs text-ink-muted">
                          {visitDate(result.entry.createdOn)} · {author(result.entry)}
                        </span>
                      </div>
                      {report ? (
                        <PublishedLabReport
                          entry={result.entry}
                          entries={chart.entries}
                          heading={`Laboratory report · ${result.entry.patientId}`}
                          enteredBy={author(result.entry)}
                        />
                      ) : (
                        <dl className="space-y-1 text-sm">
                          {entryRows(result.entry, projected(result.encounterId))
                            .filter((row) => row.value !== '—')
                            .map((row) => (
                              <div key={row.label}>
                                <dt className="font-semibold text-ink-soft">{row.label}</dt>
                                <dd className="whitespace-pre-wrap">{row.value}</dd>
                              </div>
                            ))}
                        </dl>
                      )}
                      {result.unreviewed && canRecord ? (
                        <TextAction onClick={() => onVisit(result.encounterId, true)}>
                          Review in visit
                        </TextAction>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </Panel>
          ) : null}

          {notes.length ? (
            <Panel title="Notes">
              <div className="space-y-3">
                {notes.map((entry) => (
                  <div key={entry.id} className="text-sm">
                    {entryRows(entry)
                      .filter((row) => row.value !== '—')
                      .map((row) => (
                        <p key={row.label}>
                          <b>{row.label}:</b>{' '}
                          <span className="whitespace-pre-wrap">{row.value}</span>
                        </p>
                      ))}
                    <p className="mt-1 text-xs text-ink-muted">
                      {time(entry.createdOn)} · {author(entry)}
                    </p>
                  </div>
                ))}
              </div>
            </Panel>
          ) : null}

          <Summary
            patientId={patientId}
            chart={chart}
            history={history}
            appointments={appointments}
            onHistory={onHistory}
            onClinical={onClinical}
            onVisit={onVisit}
          />
        </div>

        {openVisits.length || pending.length ? (
          <div className="min-w-0 space-y-4">
            {openVisits.length ? (
              <Panel
                title={openVisits.length > 1 ? `${openVisits.length} open visits` : "Today's visit"}
              >
                <ul className="space-y-4">
                  {openVisits.map((visit) => (
                    <li key={visit.id}>
                      <p className="font-semibold">{visit.title}</p>
                      <p className="text-sm text-ink-soft">{visitDate(visit.openedOn)}</p>
                      <div className="mt-2">
                        <Tag tone="neutral">Next: {visit.nextAction}</Tag>
                      </div>
                      {openVisits.length > 1 ? (
                        <Button
                          variant="outlined"
                          fullWidth={false}
                          className="mt-3"
                          onClick={() => onVisit(visit.id, canRecord)}
                        >
                          {canRecord ? 'Continue this visit' : 'View visit'}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}

            {pending.length ? (
              <Panel title="Waiting for the laboratory">
                <ul className="space-y-2 text-sm">
                  {pending.map(({ test, visit }) => (
                    <li key={visit.id + test} className="flex items-center justify-between gap-3">
                      <span className="font-medium">{test}</span>
                      <Tag tone="amber">Pending</Tag>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/** The standing picture: problems, medicines, allergies, last visit and next booking. */
const Summary = ({
  patientId,
  chart,
  history,
  appointments,
  onHistory,
  onClinical,
  onVisit,
}: {
  patientId: string;
  chart: PatientClinicalRecord;
  history: EncounterSummary[];
  appointments: BookedAppointment[];
  onHistory: (view: HistoryView) => void;
  onClinical: (kind: ClinicalKind) => void;
  onVisit: (id: string) => void;
}) => {
  const problems = chart.current.filter(
    (event) => event.kind === 'problem' && event.values.status !== 'resolved',
  );

  const medicines = chart.current.filter(
    (event) => event.kind === 'medication' && event.values.status === 'active',
  );

  const allergies = currentAllergies(chart.events, chart.patients);
  const last = history.find((visit) => visit.status !== 'Open');

  const next = appointments
    .filter(
      (appointment) =>
        appointment.group !== 'completed' &&
        appointment.group !== 'cancelled' &&
        appointment.at >= new Date().toISOString(),
    )
    .sort((a, b) => a.at.localeCompare(b.at))[0];

  return (
    <section aria-label="Summary" className="space-y-4">
      <Panel title="Summary">
        <div>
          <SummaryRow label="Problems" onOpen={() => onClinical('problem')}>
            {problems.length ? (
              problems.map((event) => (
                <span key={event.id} className="block">
                  <b className="font-semibold">{clinicalTitle(event)}</b>{' '}
                  <span className="text-ink-soft">· {String(event.values.status)}</span>
                </span>
              ))
            ) : (
              <span className="text-ink-soft">None recorded</span>
            )}
          </SummaryRow>
          <SummaryRow label="Current medicines" onOpen={() => onClinical('medication')}>
            {medicines.length ? (
              medicines.map((event) => (
                <span key={event.id} className="block">
                  <b className="font-semibold">{clinicalTitle(event)}</b>{' '}
                  <span className="text-ink-soft">
                    {[event.values.dose, event.values.frequency].filter(Boolean).join(' · ')}
                  </span>
                </span>
              ))
            ) : (
              <span className="text-ink-soft">None confirmed</span>
            )}
          </SummaryRow>
          <SummaryRow label="Allergies" onOpen={() => onClinical('allergy')}>
            {allergies.length ? (
              allergies.map((allergy, index) => (
                <span key={`${allergy.allergen}-${index}`} className="block">
                  <b className="font-semibold text-danger-strong">{allergy.allergen}</b>{' '}
                  <span className="text-ink-soft">
                    · {allergy.reaction} · {allergy.verification}
                  </span>
                </span>
              ))
            ) : (
              <span className="font-semibold text-amber-text">Not recorded</span>
            )}
          </SummaryRow>
          <SummaryRow
            label="Last visit"
            onOpen={() => (last ? onVisit(last.id) : onHistory('visits'))}
          >
            {last ? (
              `${visitDate(last.openedOn)} · ${last.title}`
            ) : (
              <span className="text-ink-soft">None completed</span>
            )}
          </SummaryRow>
          <SummaryRow label="Next booking" onOpen={() => onHistory('appointments')}>
            {next ? (
              `${next.when ?? visitDate(next.at)} · ${next.reason}`
            ) : (
              <span className="text-ink-soft">None booked</span>
            )}
          </SummaryRow>
        </div>
      </Panel>
      <PatientIdentityPanel patientId={patientId} />
    </section>
  );
};
