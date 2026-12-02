import {
  stationQueues,
  projectEncounter,
  EMPTY_ENCOUNTER_DATA,
  STEP_DEFS,
  entryRows,
  summariseEncounter,
  type EncounterSummary,
  visitDate,
  visitStatusLabel as consultationStatusLabel,
  EntryEditorSheet,
  type StepKey,
} from '@/modules/clinical/encounter';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  conflictingCorrections,
  effectiveEncounterEntries,
  type Encounter,
  type EncounterEntry,
  type Patient,
} from '@shared';
import { amendEntry } from '@/data/repos/encounters';
import { useAuthorizationContext, useSession } from '@/session';
import {
  Button,
  SelectField,
  Sheet,
  SheetCancelButton,
  StateMessage,
  Tag,
  TextAreaField,
  useToast,
} from '@/ui';
import { PublishedLabReport, effectiveLabReport } from '@/modules/clinical/resultTemplates';

const CARE_PREFIXES: Record<string, string> = {
  inpatient: 'Inpatient · ',
  past_inpatient: 'Hospital stay · ',
};

const GROUPS: Record<string, { label: string; steps?: string[] }> = {
  summary: { label: 'All' },
  vitals: { label: 'Vitals', steps: ['vitals'] },
  consultation: { label: 'Consultation', steps: ['complaint'] },
  investigations: {
    label: 'Investigations',
    steps: ['investigation_review', 'lab_order', 'lab_results', 'result_review'],
  },
  treatment: {
    label: 'Diagnosis & treatment',
    steps: ['diagnosis', 'prescription', 'injection_order', 'injection', 'dispense', 'admission'],
  },
  disposition: { label: 'Disposition & care plan', steps: ['disposition'] },
  follow_up: { label: 'Follow-up', steps: ['follow_up'] },
};

export const VisitRecord = ({
  patient,
  encounter,
  entries,
  staffNames,
  canRecord,
  onBack,
  onContinue,
  onRefresh,
  onAppointments,
  summary,
}: {
  patient: Patient;
  encounter: Encounter;
  entries: EncounterEntry[];
  staffNames: Map<string, string>;
  canRecord: boolean;
  onBack: () => void;
  onContinue: () => void;
  onRefresh: () => void;
  onAppointments: () => void;
  summary?: EncounterSummary;
}) => {
  const [params, setParams] = useSearchParams();
  const context = useAuthorizationContext();
  const { user, facility } = useSession();
  const toast = useToast();
  const [targetId, setTargetId] = useState('');
  const [note, setNote] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<EncounterEntry>();
  const printContent = useRef<HTMLDivElement>(null);
  const card = summary ?? summariseEncounter(encounter, entries);

  const visitStatusLabel = (status: EncounterSummary['status']) => {
    if (!card.admissionStatus) {
      return consultationStatusLabel(status);
    }

    const carePrefix = (card.careType && CARE_PREFIXES[card.careType]) || '';

    return `${carePrefix}${card.admissionStatus}`;
  };

  const state = projectEncounter({
    patientId: encounter.patientId,
    encounter,
    entries,
    draft: EMPTY_ENCOUNTER_DATA,
    skippedNow: [],
    staffNames,
  });

  // The visit reads in the order its entries were signed, earliest first; entries signed in
  // the same moment fall back to the order of the visit's steps.
  const stepRank = (step: string) => {
    const rank = Object.keys(STEP_DEFS).indexOf(step);

    return rank < 0 ? Number.MAX_SAFE_INTEGER : rank;
  };

  const saved = effectiveEncounterEntries(entries).sort(
    (a, b) =>
      a.createdOn.localeCompare(b.createdOn) ||
      stepRank(a.step) - stepRank(b.step) ||
      a.id.localeCompare(b.id),
  );

  const target = entries.find((entry) => entry.id === targetId && entry.step !== 'amendment');
  const panel = params.get('panel');

  const selectedGroup = Object.keys(GROUPS).includes(params.get('visitSection') ?? '')
    ? params.get('visitSection')!
    : 'summary';

  const group = GROUPS[selectedGroup] ?? GROUPS.summary;
  const visible = group.steps ? saved.filter((entry) => group.steps?.includes(entry.step)) : saved;
  const author = (entry: EncounterEntry) => staffNames.get(entry.createdBy) ?? entry.createdBy;

  const showPanel = (value?: string) => {
    setError('');
    setParams((current) => {
      const next = new URLSearchParams(current);

      if (value) {
        next.set('panel', value);
      } else {
        next.delete('panel');
      }

      return next;
    });
  };

  const addAmendment = (entry: EncounterEntry) => {
    setTargetId(entry.id);
    setNote('');
    setReviewing(false);
    showPanel('amend');
  };

  const save = async () => {
    if (!target || !note.trim() || busy.current || !canRecord) {
      return;
    }

    busy.current = true;
    setSaving(true);
    setError('');

    try {
      await amendEntry(target, note, context);
      toast('Amendment signed and saved on this device');
      setNote('');
      setReviewing(false);
      showPanel();
      onRefresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not save. Your amendment is still here.',
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const print = () => {
    const popup = window.open('', '_blank', 'width=900,height=700');

    if (!popup || !printContent.current) {
      setError('Allow the print window, then try again.');

      return;
    }

    popup.opener = null;
    popup.document.title = 'Geneus visit summary';
    const style = popup.document.createElement('style');
    style.textContent =
      'body{font:14px system-ui,sans-serif;color:#111;margin:24px}h1{font-size:24px}h2{font-size:18px}section{break-inside:avoid;border-top:1px solid #ccc;padding:12px 0}dl>div{margin:6px 0}dt{font-weight:600}dd{margin:2px 0;white-space:pre-wrap}p{white-space:pre-wrap;overflow-wrap:anywhere}button{display:none}';

    popup.document.head.append(style);
    popup.document.body.append(printContent.current.cloneNode(true));
    popup.focus();
    popup.print();
  };

  const entryBody = (entry: EncounterEntry, interactive: boolean) => {
    const amendments = entries.filter(
      (candidate) => candidate.step === 'amendment' && candidate.amends === entry.id,
    );

    const original = entries.find((candidate) => candidate.id === entry.id);

    return (
      <section
        key={entry.id}
        className="break-inside-avoid rounded-card border border-outline-soft bg-surface-raised p-4 md:px-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="text-card-title">{STEP_DEFS[entry.step as StepKey]?.title}</h3>
          <p className="text-xs text-ink-muted">
            {visitDate(entry.createdOn)} · {author(entry)}
          </p>
        </div>
        {entry.step === 'lab_results' && original && effectiveLabReport(original, entries) ? (
          <div className="mt-4">
            <PublishedLabReport
              entry={original}
              entries={entries}
              heading={`Laboratory report · ${original.patientId}`}
              enteredBy={author(original)}
            />
          </div>
        ) : (
          <dl
            className={
              entry.step === 'vitals'
                ? 'mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4'
                : 'mt-4 space-y-3 text-sm'
            }
          >
            {entryRows(entry, state.data)
              .filter((row) => row.value !== '—')
              .map((row) => (
                <div
                  key={row.label}
                  className={entry.step === 'vitals' ? '' : 'grid gap-1 sm:grid-cols-[165px_1fr]'}
                >
                  <dt className="font-semibold text-ink-soft">{row.label}</dt>
                  <dd className="whitespace-pre-wrap break-words">{row.value}</dd>
                </div>
              ))}
          </dl>
        )}
        {amendments.length ? (
          <div className="mt-4 space-y-3">
            <h4 className="font-bold">Amendments · {amendments.length}</h4>
            {amendments.map((amendment) => (
              <div key={amendment.id} className="border-l-2 border-brand-tint pl-3 text-sm">
                <p className="whitespace-pre-wrap">{String(amendment.values.note ?? '')}</p>
                <p className="mt-1 text-xs text-ink-soft">
                  {author(amendment)} · {visitDate(amendment.createdOn)}
                  {amendment.values.correctedValues
                    ? ' · Structured correction reflected above'
                    : ''}
                </p>
              </div>
            ))}
            {original && amendments.some((a) => a.values.correctedValues) ? (
              <details>
                <summary className="cursor-pointer text-sm font-bold text-brand">
                  View original signed values
                </summary>
                <dl className="mt-3 text-sm">
                  {entryRows(original, state.data).map((row) => (
                    <div key={row.label}>
                      <dt className="font-bold">{row.label}</dt>
                      <dd className="whitespace-pre-wrap">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ) : null}
          </div>
        ) : null}
        {interactive && canRecord ? (
          <button
            type="button"
            className="mt-3 min-h-0 text-sm font-semibold text-brand hover:underline"
            onClick={() => addAmendment(entry)}
          >
            Add amendment
          </button>
        ) : null}
      </section>
    );
  };

  const renderVisitEntries = () => {
    if (selectedGroup === 'summary') {
      return (
        <div className="space-y-3">
          {saved.length ? (
            saved.map((entry) => entryBody(entry, true))
          ) : (
            <StateMessage kind="empty" title="No signed entries in this visit" />
          )}
          {state.audit.length ? (
            <section aria-label="Visit activity" className="px-1 pt-2 text-sm text-ink-soft">
              <span className="font-semibold text-ink">Activity</span> ·{' '}
              {state.audit
                .slice(-3)
                .map((activity) => `${activity.action} ${activity.time}`)
                .join(' · ')}{' '}
              ·{' '}
              <button
                type="button"
                className="min-h-0 font-semibold text-brand hover:underline"
                onClick={() => showPanel('activity')}
              >
                Full log
              </button>
            </section>
          ) : null}
        </div>
      );
    }

    if (visible.length) {
      return <div className="space-y-3">{visible.map((entry) => entryBody(entry, true))}</div>;
    }

    return <StateMessage kind="empty" title="Nothing signed in this section" />;
  };

  return (
    <section className="space-y-5" aria-label="Saved visit">
      <nav aria-label="Visit breadcrumb" className="text-sm text-ink-muted">
        <button type="button" className="min-h-0 hover:text-ink hover:underline" onClick={onBack}>
          Visits
        </button>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">{visitDate(encounter.openedOn)}</span>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-section-title">{card.title}</h2>
            <Tag tone={card.status === 'Open' ? 'amber' : 'green'}>
              {visitStatusLabel(card.status)}
            </Tag>
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            {visitDate(encounter.openedOn)} · {saved.length}{' '}
            {saved.length === 1 ? 'entry' : 'entries'}
            {encounter.patientId !== patient.patientId
              ? ` · Recorded under linked ID ${encounter.patientId}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(card.status === 'Open' ||
            Object.values(stationQueues(entries)).some((queue) => queue.length > 0)) &&
          canRecord ? (
            <Button fullWidth={false} onClick={onContinue}>
              {card.status === 'Open' ? 'Continue visit' : 'Record pending service work'}
            </Button>
          ) : null}
          <Button variant="outlined" fullWidth={false} onClick={() => showPanel('print')}>
            Print
          </Button>
        </div>
      </div>
      {conflictingCorrections(entries).length ? (
        <p
          role="alert"
          className="rounded-card bg-amber-bg px-4 py-3 text-sm font-semibold text-amber-text"
        >
          Two corrections disagree. Check the amendments before relying on these values.
        </p>
      ) : null}
      <nav
        aria-label="Saved visit sections"
        className="flex gap-2 overflow-x-auto border-b border-outline-soft"
      >
        {Object.entries(GROUPS).map(([key, item]) => (
          <button
            key={key}
            type="button"
            aria-current={selectedGroup === key ? 'page' : undefined}
            className={`min-h-[44px] shrink-0 border-b-2 px-2 text-sm ${selectedGroup === key ? 'border-brand font-semibold text-ink' : 'border-transparent text-ink-soft hover:text-ink'}`}
            onClick={() =>
              setParams(
                (current) => {
                  const next = new URLSearchParams(current);
                  next.set('visitSection', key);

                  return next;
                },
                { replace: true },
              )
            }
          >
            {item.label}
          </button>
        ))}
      </nav>
      {renderVisitEntries()}
      {state.data.follow_up.when ? (
        <Button variant="ghost" fullWidth={false} onClick={onAppointments}>
          View follow-up appointments
        </Button>
      ) : null}
      {panel === 'activity' ? (
        <Sheet title="Visit activity log" placement="side" onClose={() => showPanel()}>
          <ol className="space-y-4">
            {state.audit.map((activity, index) => (
              <li key={`${index}-${activity.action}`} className="border-l-2 border-brand-tint pl-3">
                <p className="font-bold">{activity.action}</p>
                <p className="mt-1 text-sm">
                  {activity.actor} · {activity.role}
                </p>
                <p className="mt-1 text-xs text-ink-soft">
                  {activity.date} · {activity.time}
                </p>
              </li>
            ))}
          </ol>
        </Sheet>
      ) : null}
      {panel === 'print' ? (
        <Sheet title="Visit summary preview" onClose={() => showPanel()}>
          <div ref={printContent}>
            <h1 className="text-xl font-bold">{facility.name} · Visit summary</h1>
            <p className="mt-3 font-bold">{patient.fullName}</p>
            <p className="break-all text-sm">Patient ID: {encounter.patientId}</p>
            <p className="mt-2 text-sm">
              Visit: {visitDate(encounter.openedOn)} · {visitStatusLabel(card.status)}
            </p>
            <p className="mt-1 text-sm">
              {card.label} · {card.title}
            </p>
            {saved.map((entry) => entryBody(entry, false))}
            <p className="mt-3 text-sm">
              Printed from records on this device. Signed originals and amendments are retained.
            </p>
          </div>
          {error ? (
            <p role="alert" className="my-3 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button onClick={print}>Print summary</Button>
        </Sheet>
      ) : null}
      {panel === 'amend' ? (
        <Sheet
          title="Add amendment"
          eyebrow={card.label}
          placement="side"
          closeDisabled={saving}
          hasUnsavedChanges={Boolean(note.trim())}
          onClose={() => {
            setNote('');
            setReviewing(false);
            showPanel();
          }}
        >
          {canRecord && saved.length ? (
            <div className="space-y-4">
              <p className="text-sm text-ink-soft">
                Choose a signed entry. Its original values and author remain in the record.
              </p>
              <SelectField
                label="Signed entry to amend"
                value={targetId}
                disabled={reviewing || saving}
                onChange={(event) => {
                  setTargetId(event.target.value);
                  setReviewing(false);
                }}
                options={[
                  { value: '', label: 'Choose a signed entry' },
                  ...saved.map((entry) => ({
                    value: entry.id,
                    label: `${STEP_DEFS[entry.step as StepKey].short} · ${visitDate(entry.createdOn)} · ${author(entry)}`,
                  })),
                ]}
              />
              {target ? (
                <>
                  <dl className="rounded-field bg-surface-muted p-3 text-sm">
                    {entryRows(
                      saved.find((entry) => entry.id === target.id) ?? target,
                      state.data,
                    ).map((row) => (
                      <div key={row.label} className="mb-2">
                        <dt className="font-bold">{row.label}</dt>
                        <dd className="whitespace-pre-wrap">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                  {[
                    'vitals',
                    'complaint',
                    'lab_results',
                    'diagnosis',
                    'prescription',
                    'injection_order',
                    'injection',
                  ].includes(target.step) && !reviewing ? (
                    <Button
                      variant="outlined"
                      onClick={() => {
                        showPanel();
                        setEditor(target);
                      }}
                    >
                      Correct recorded values
                    </Button>
                  ) : null}
                  <TextAreaField
                    label="Amendment / reason"
                    required
                    help={{
                      purpose:
                        'Explain the additional information or correction. The original signed entry is retained.',
                    }}
                    value={note}
                    disabled={reviewing || saving}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  {reviewing ? (
                    <p className="rounded-field bg-brand-wash p-3 text-sm">
                      Signing as {user.name}. Your name and the date/time are recorded with this
                      amendment.
                    </p>
                  ) : null}
                  {error ? (
                    <p role="alert" className="text-sm text-danger">
                      {error}
                    </p>
                  ) : null}
                  {reviewing ? (
                    <>
                      <Button loading={saving} onClick={() => void save()}>
                        Confirm &amp; sign amendment
                      </Button>
                      <Button
                        variant="outlined"
                        disabled={saving}
                        onClick={() => setReviewing(false)}
                      >
                        Keep editing amendment
                      </Button>
                    </>
                  ) : (
                    <Button disabled={!note.trim()} onClick={() => setReviewing(true)}>
                      Review amendment
                    </Button>
                  )}
                </>
              ) : null}
              <SheetCancelButton disabled={saving} />
            </div>
          ) : (
            <p className="text-sm text-ink-soft">
              {!canRecord
                ? 'You have view access. A clinician can add an amendment.'
                : 'There are no signed entries to amend.'}
            </p>
          )}
        </Sheet>
      ) : null}
      {editor ? (
        <EntryEditorSheet
          patientId={encounter.patientId}
          encounterId={encounter.id}
          entries={entries}
          step={editor.step as StepKey}
          target={editor}
          onClose={() => {
            setEditor(undefined);
            onRefresh();
          }}
        />
      ) : null}
    </section>
  );
};
