import type { ReactNode } from 'react';
import type { Patient } from '@shared';
import { ChoiceChip, StateMessage } from '@/ui';
import { calendarDate } from '@/lib/calendarDate';
import type { PatientClinicalRecord } from '@/data/repos/clinical';
import { type BookedAppointment } from '@/modules/front-desk/appointments/types';
import { type EncounterSummary, VisitTable, type VisitAction } from '@/modules/clinical/encounter';
import { PatientDocuments } from '@/modules/clinical/documents/PatientDocuments';
import { ClinicalDocumentsAccess } from '@/modules/clinical/documents/ClinicalDocumentsAccess';
import { WardCareWorkspace } from '@/modules/clinical/inpatient';
import { PatientAppointments } from './PatientAppointments';
import { HISTORY_VIEWS, type HistoryView } from './patientRoutes';

export const HISTORY_PERIODS = { all: 'All dates', today: 'Today', '30d': 'Last 30 days' } as const;

export type HistoryPeriod = keyof typeof HISTORY_PERIODS;

/** Whether an ISO time falls in the chosen period, by the device's local calendar date. */
export const inPeriod = (at: string, period: HistoryPeriod, now = new Date()): boolean => {
  if (period === 'all') {
    return true;
  }

  const day = calendarDate(at);
  const today = calendarDate(now);

  if (period === 'today') {
    return day === today;
  }

  const from = new Date(now);
  from.setDate(from.getDate() - 29);

  return day >= calendarDate(from) && day <= today;
};

type Props = {
  view: HistoryView;
  period: HistoryPeriod;
  onView: (view: HistoryView) => void;
  onPeriod: (period: HistoryPeriod) => void;
  views: HistoryView[];
  patient: Patient;
  patientId: string;
  chart?: PatientClinicalRecord;
  chartUnavailable?: ReactNode;
  history: EncounterSummary[];
  appointments: BookedAppointment[];
  appointmentsLoading: boolean;
  appointmentsError?: Error;
  onReloadAppointments: () => void;
  canRecord: boolean;
  canBook: boolean;
  onBook: () => void;
  onStartAppointment: (appointment: BookedAppointment) => void;
  onVisit: (id: string, continueVisit?: boolean) => void;
  onVisitAction: (visit: EncounterSummary, action: VisitAction) => void;
};

/**
 * Everything that has happened to the patient: visits, hospital stays,
 * appointments and documents. The period filter narrows visits and
 * appointments; findings across visits are in Clinical record.
 */
export const PatientHistory = ({
  view,
  period,
  onView,
  onPeriod,
  views,
  patient,
  patientId,
  chart,
  chartUnavailable,
  history,
  appointments,
  appointmentsLoading,
  appointmentsError,
  onReloadAppointments,
  canRecord,
  canBook,
  onBook,
  onStartAppointment,
  onVisit,
  onVisitAction,
}: Props) => {
  const dated = view === 'visits' || view === 'appointments';
  const visits = history.filter((visit) => inPeriod(visit.openedOn, period));
  const bookings = appointments.filter((appointment) => inPeriod(appointment.at, period));

  return (
    <div>
      <h2 className="sr-only">History</h2>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {views.map((option) => (
            <ChoiceChip
              key={option}
              selected={view === option}
              aria-pressed={view === option}
              onClick={() => onView(option)}
            >
              {HISTORY_VIEWS[option]}
            </ChoiceChip>
          ))}
        </div>
        {dated ? (
          <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
            {(Object.keys(HISTORY_PERIODS) as HistoryPeriod[]).map((option) => (
              <ChoiceChip
                key={option}
                selected={period === option}
                aria-pressed={period === option}
                onClick={() => onPeriod(option)}
              >
                {HISTORY_PERIODS[option]}
              </ChoiceChip>
            ))}
          </div>
        ) : null}
      </div>
      {view === 'visits' && chart ? (
        <>
          {visits.length ? (
            <VisitTable visits={visits} canRecord={canRecord} onAction={onVisitAction} />
          ) : (
            <StateMessage
              kind={history.length ? 'no-results' : 'empty'}
              title={
                history.length
                  ? `No visits in ${HISTORY_PERIODS[period].toLowerCase()}`
                  : 'No visits recorded'
              }
            />
          )}
        </>
      ) : null}
      {view === 'visits' && !chart ? chartUnavailable : null}
      {view === 'stays' ? <WardCareWorkspace patientId={patientId} /> : null}
      {view === 'appointments' ? (
        <PatientAppointments
          appointments={bookings}
          history={history}
          loading={appointmentsLoading}
          error={appointmentsError}
          onReload={onReloadAppointments}
          canBook={canBook}
          canRecord={canRecord}
          onBook={onBook}
          onStart={onStartAppointment}
          onVisit={onVisit}
        />
      ) : null}
      {view === 'documents' ? (
        <ClinicalDocumentsAccess>
          <PatientDocuments patient={patient} encounters={chart?.encounters ?? []} />
        </ClinicalDocumentsAccess>
      ) : null}
    </div>
  );
};
