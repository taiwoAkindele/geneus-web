import { useState } from 'react';
import { ClinicalKind, unreviewedLegacyAllergies, type ClinicalEvent } from '@shared';
import type { PatientClinicalRecord } from '@/data/repos/clinical';
import { Button, DataTable, SectionTabs, Sheet, StateMessage, TextField } from '@/ui';
import {
  ClinicalRecordSheet,
  ClinicalRecordCard,
  clinicalTitle,
  CLINICAL_LABELS,
  PrescriptionHistory,
  type ClinicalEditor,
} from '@/modules/clinical/clinical';
import { visitDate } from '@/modules/clinical/encounter';
import { ObservationsAcrossVisits, ResultsAcrossVisits } from './CrossVisitRecords';

/** Signed findings across all visits, read here rather than in a separate chart. */
export const CROSS_VISIT_VIEWS = { observations: 'Observations', results: 'Results' } as const;

export type ClinicalRecordView = ClinicalKind | keyof typeof CROSS_VISIT_VIEWS;

export const isCrossVisitView = (
  view: ClinicalRecordView,
): view is keyof typeof CROSS_VISIT_VIEWS => view in CROSS_VISIT_VIEWS;

const CATEGORY_LABELS: Record<ClinicalKind, string> = {
  problem: 'Problems',
  history: 'History',
  medication: 'Medicines',
  allergy: 'Allergies',
  care_plan: 'Care plans',
  specialty: 'Specialty care',
};

const ADD_LABELS: Record<ClinicalKind, string> = {
  problem: 'problem',
  history: 'history / examination',
  medication: 'medication',
  allergy: 'allergy',
  care_plan: 'care plan',
  specialty: 'specialty assessment',
};

export const ClinicalRecordManager = ({
  patientId,
  data,
  view,
  onViewChange,
  onVisit,
  canRecord,
  onRefresh,
}: {
  patientId: string;
  data: PatientClinicalRecord;
  view: ClinicalRecordView;
  onViewChange: (view: ClinicalRecordView) => void;
  onVisit: (visitId: string) => void;
  canRecord: boolean;
  onRefresh: () => void;
}) => {
  // Cross-visit views list visit entries; the record kinds below only apply to clinical events.
  const kind: ClinicalKind = isCrossVisitView(view) ? 'problem' : view;
  const [editor, setEditor] = useState<ClinicalEditor>();
  const [history, setHistory] = useState<ClinicalEvent>();
  const [search, setSearch] = useState('');
  const records = data.current.filter((event) => event.kind === kind);
  const query = search.trim().toLocaleLowerCase();

  const shown = records.filter(
    (event) =>
      !query ||
      [
        clinicalTitle(event),
        ...Object.values(event.values).filter((value) => typeof value === 'string'),
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
  );

  const problems = data.current.filter((event) => event.kind === 'problem');
  const legacy = unreviewedLegacyAllergies(data.events, data.patients);

  const renderEmptyMessage = () => {
    if (records.length && query) {
      return 'No records match this search';
    }

    if (kind === 'allergy' && legacy.length) {
      return 'No structured allergy reviews recorded yet. Legacy reports above still count as recorded allergies.';
    }

    return `No ${CLINICAL_LABELS[kind].toLowerCase()} recorded`;
  };

  const openRecord = (event: ClinicalEvent) =>
    canRecord ? setEditor({ kind, previous: event }) : setHistory(event);

  return (
    <section className="space-y-5" aria-label="Manage clinical record">
      <h2 className="sr-only">Clinical record</h2>
      <SectionTabs
        label="Clinical record categories"
        value={view}
        onChange={onViewChange}
        options={[
          ...ClinicalKind.options.map((category) => ({
            value: category as ClinicalRecordView,
            label: CATEGORY_LABELS[category],
            count:
              data.current.filter((event) => event.kind === category).length +
              (category === 'allergy' ? legacy.length : 0),
          })),
          ...(Object.keys(CROSS_VISIT_VIEWS) as (keyof typeof CROSS_VISIT_VIEWS)[]).map(
            (crossVisit) => ({
              value: crossVisit as ClinicalRecordView,
              label: CROSS_VISIT_VIEWS[crossVisit],
            }),
          ),
        ]}
      />
      {view === 'observations' ? <ObservationsAcrossVisits data={data} /> : null}
      {view === 'results' ? <ResultsAcrossVisits data={data} onVisit={onVisit} /> : null}
      {isCrossVisitView(view) ? null : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              {records.length ? (
                <TextField
                  label={`Search ${CATEGORY_LABELS[kind].toLowerCase()}`}
                  placeholder="Name, status or recorded details"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              ) : null}
            </div>
            {canRecord ? (
              <Button variant="outlined" fullWidth={false} onClick={() => setEditor({ kind })}>
                Add {ADD_LABELS[kind]}
              </Button>
            ) : null}
          </div>
          {kind === 'allergy'
            ? legacy.map((allergy) => (
                <div
                  key={allergy.patientId + allergy.allergen}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-field border border-amber-border bg-amber-bg p-4 text-sm"
                >
                  <div>
                    <b>{allergy.allergen}</b>
                    <p>Legacy report · reaction and severity need review.</p>
                    {allergy.patientId !== patientId ? (
                      <p className="break-all">Recorded under linked ID {allergy.patientId}</p>
                    ) : null}
                  </div>
                  {canRecord ? (
                    <Button
                      variant="outlined"
                      fullWidth={false}
                      onClick={() =>
                        setEditor({
                          kind: 'allergy',
                          patientId: allergy.patientId,
                          initial: { allergen: allergy.allergen },
                        })
                      }
                    >
                      Review legacy allergy
                    </Button>
                  ) : null}
                </div>
              ))
            : null}
          {shown.length ? (
            <DataTable
              key={kind + query}
              caption={CLINICAL_LABELS[kind]}
              rows={shown}
              rowKey={(event) => event.id}
              onRowOpen={openRecord}
              columns={[
                {
                  key: 'record',
                  label: 'Record',
                  sortValue: clinicalTitle,
                  render: (event) => (
                    <div>
                      <button
                        type="button"
                        className="min-h-0 text-left font-semibold text-ink hover:underline"
                        onClick={() => openRecord(event)}
                      >
                        {clinicalTitle(event)}
                      </button>
                      <span className="mt-1 block text-xs text-ink-soft md:hidden">
                        {visitDate(event.createdOn)}
                      </span>
                      <button
                        type="button"
                        className="mt-1 block min-h-0 text-xs font-semibold text-brand hover:underline"
                        onClick={() => setHistory(event)}
                      >
                        Versions
                      </button>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  label: 'Status',
                  render: (event) => (
                    <div className="text-sm">
                      {String(event.values.status ?? 'Recorded')}
                      {event.values.certainty ? (
                        <p className="mt-1 text-ink-soft">{String(event.values.certainty)}</p>
                      ) : null}
                      {event.values.verification ? (
                        <p className="mt-1 text-ink-soft">{String(event.values.verification)}</p>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: 'updated',
                  label: 'Recorded',
                  className: 'hidden md:table-cell',
                  sortValue: (event) => event.createdOn,
                  render: (event) => (
                    <div>
                      {visitDate(event.createdOn)}
                      <p className="mt-1 text-xs text-ink-soft">
                        {data.staffNames.get(event.createdBy) ?? event.createdBy}
                      </p>
                    </div>
                  ),
                },
              ]}
            />
          ) : (
            <StateMessage
              kind={records.length && query ? 'no-results' : 'empty'}
              title={renderEmptyMessage()}
            />
          )}
          {kind === 'medication' || kind === 'problem' ? (
            <PrescriptionHistory
              entries={data.entries}
              current={data.current}
              canRecord={canRecord}
              onEdit={setEditor}
            />
          ) : null}
        </>
      )}
      {editor ? (
        <ClinicalRecordSheet
          key={`${editor.kind}-${editor.previous?.id ?? 'new'}-${editor.patientId ?? patientId}`}
          {...editor}
          patientId={editor.previous?.patientId ?? editor.patientId ?? patientId}
          problems={problems}
          onClose={() => {
            setEditor(undefined);
            onRefresh();
          }}
        />
      ) : null}
      {history ? (
        <Sheet
          title={clinicalTitle(history)}
          eyebrow="Signed clinical record and versions"
          placement="side"
          onClose={() => setHistory(undefined)}
        >
          <ClinicalRecordCard
            event={history}
            versions={data.events.filter((event) => event.recordId === history.recordId)}
            patientId={patientId}
            staffNames={data.staffNames}
            problems={problems}
            canRecord={false}
            onEdit={() => undefined}
          />
        </Sheet>
      ) : null}
    </section>
  );
};
