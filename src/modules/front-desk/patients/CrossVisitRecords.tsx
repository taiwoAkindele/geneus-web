import { effectiveEncounterEntries } from '@shared';
import type { PatientClinicalRecord } from '@/data/repos/clinical';
import { observationHistory, ObservationTable } from '@/modules/clinical/clinical';
import { entryRows, visitDate } from '@/modules/clinical/encounter';
import { StateMessage } from '@/ui';

type Props = {
  data: PatientClinicalRecord;
  onVisit: (visitId: string) => void;
};

/** Every signed set of observations, newest first, across all of the patient's visits. */
export const ObservationsAcrossVisits = ({ data }: Pick<Props, 'data'>) => {
  const observations = observationHistory(data.entries);

  if (!observations.length) {
    return <StateMessage kind="empty" title="No observations recorded" />;
  }

  return (
    <div className="overflow-x-auto rounded-card border border-outline-soft bg-surface-raised p-4">
      <ObservationTable observations={observations} />
    </div>
  );
};

/** Tests ordered and results recorded, newest first, each linked to its visit. */
export const ResultsAcrossVisits = ({ data, onVisit }: Props) => {
  const investigations = effectiveEncounterEntries(data.entries)
    .filter((entry) => ['lab_order', 'lab_results'].includes(entry.step))
    .reverse();

  if (!investigations.length) {
    return <StateMessage kind="empty" title="No tests or results recorded" />;
  }

  return (
    <ul className="space-y-3">
      {investigations.map((entry) => (
        <li
          key={entry.id}
          className="rounded-card border border-outline-soft bg-surface-raised p-4 text-sm md:px-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-card-title">
              {entry.step === 'lab_order' ? 'Tests ordered' : 'Results recorded'}
            </h3>
            <p className="text-xs text-ink-muted">
              {visitDate(entry.createdOn)} ·{' '}
              {data.staffNames.get(entry.createdBy) ?? entry.createdBy}
            </p>
          </div>
          <dl className="mt-2 space-y-1">
            {entryRows(entry)
              .filter((row) => row.value !== '—')
              .map((row) => (
                <div key={row.label} className="grid gap-1 sm:grid-cols-[165px_1fr]">
                  <dt className="text-ink-soft">{row.label}</dt>
                  <dd className="whitespace-pre-wrap break-words">{row.value}</dd>
                </div>
              ))}
          </dl>
          <button
            type="button"
            className="mt-2 min-h-0 font-semibold text-brand hover:underline"
            onClick={() => onVisit(entry.encounterId)}
          >
            Open visit
          </button>
        </li>
      ))}
    </ul>
  );
};
