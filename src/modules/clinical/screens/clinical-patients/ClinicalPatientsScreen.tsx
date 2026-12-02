import { useCallback, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { patientSexLabel } from '@shared';
import {
  Avatar,
  Button,
  DataTable,
  Icon,
  PageHeader,
  SectionTabs,
  StateMessage,
  Tag,
  type TableColumn,
} from '@/ui';
import { currentAge, searchPatients } from '@/modules/front-desk/search';
import { useAuthorizationContext } from '@/session';
import { useLiveQuery } from '@/data';
import {
  DIRECTORY_TYPES,
  loadPatientDirectory,
  type PatientDirectoryRow,
} from '@/data/repos/patientDirectory';
import {
  PatientChartAccess,
  loadPatientClinicalSummaries,
  type PatientClinicalSummary,
  CLINICAL_PATIENTS,
  patientChartPath,
  ScanPatientCard,
} from '@/modules/front-desk/patients';

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

const Status = ({
  row,
  summary,
}: {
  row: PatientDirectoryRow;
  summary?: PatientClinicalSummary;
}) => {
  if (row.stay) {
    return (
      <>
        <Tag tone="green">Admitted</Tag>
        <p className="mt-1 text-xs text-ink-soft">
          {row.stay.ward} · {row.stay.bed}
        </p>
      </>
    );
  }

  if (summary?.status === 'in_progress') {
    return (
      <>
        <Tag tone="slate">Visit in progress</Tag>
        <p className="mt-1 text-xs text-ink-soft">Started {time(summary.openVisit!.openedOn)}</p>
      </>
    );
  }

  if (summary?.status === 'unfinished') {
    return (
      <>
        <Tag tone="amber">Unfinished visit</Tag>
        <p className="mt-1 text-xs text-ink-soft">Started {day(summary.openVisit!.openedOn)}</p>
      </>
    );
  }

  return <span className="text-ink-muted">—</span>;
};

/** The one fact on this list that must stand out: allergies, written with "!", never colour alone. */
const Allergies = ({ summary }: { summary?: PatientClinicalSummary }) =>
  summary?.allergies.length ? (
    <div className="flex flex-wrap gap-1">
      {summary.allergies.map((a) => (
        <Tag key={a.allergen} tone="danger">
          ! {a.allergen}
          {a.severity === 'unknown' ? '' : ` · ${a.severity}`}
        </Tag>
      ))}
    </div>
  ) : (
    <span className="text-ink-soft">None recorded</span>
  );

/** Clinical services' patient list: safety facts and care status, opening straight into the chart. */
export const ClinicalPatientsScreen = () => (
  <PatientChartAccess>
    <ClinicalPatientList />
  </PatientChartAccess>
);

export const ClinicalPatientList = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const context = useAuthorizationContext();

  const data = useLiveQuery(
    useCallback(async () => {
      const rows = await loadPatientDirectory(context);

      return { rows, clinical: await loadPatientClinicalSummaries(context, rows) };
    }, [context.userId, context.facilityId, context.deviceId]),
    [...DIRECTORY_TYPES, 'clinical_event', 'encounter_entry'],
  );

  const query = params.get('q') ?? '';
  const care = params.get('care') ?? 'all';
  const page = Math.max(0, Number(params.get('page')) || 0);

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

  useEffect(() => {
    document.title = 'Patient charts · Geneus Health';
  }, []);

  const rows = data.data?.rows ?? [];
  const clinical = data.data?.clinical;

  const found = useMemo(() => {
    const ids = new Set(
      searchPatients(
        rows.flatMap((row) => row.searchRecords),
        query,
        context.facilityId,
      ).map((patient) => patient.patientId),
    );

    return rows.filter(
      (row) =>
        row.ids.some((id) => ids.has(id)) &&
        (care === 'all' ||
          (care === 'inpatient' ? Boolean(row.stay) : !row.stay && Boolean(row.lastVisit))),
    );
  }, [rows, query, care, context.facilityId]);

  const chart = (row: PatientDirectoryRow) =>
    navigate(
      patientChartPath(row.patient.patientId, 'now', { from: CLINICAL_PATIENTS + '?' + params }),
    );

  const sortKey = params.get('sort');

  const sort = ['patient', 'lastVisit'].includes(sortKey ?? '')
    ? { key: sortKey!, descending: params.get('descending') === '1' }
    : { key: 'lastVisit', descending: true };

  const columns: TableColumn<PatientDirectoryRow>[] = [
    {
      key: 'patient',
      label: 'Patient',
      sortValue: (row) => row.patient.fullName,
      render: (row) => (
        <div className="flex min-w-[180px] max-w-[300px] items-start gap-3">
          <Avatar size="sm" tone="green" className="h-9 w-9 text-xs">
            {initialsOf(row.patient.fullName)}
          </Avatar>
          <div className="min-w-0">
            <button
              type="button"
              className="min-h-0 text-left text-sm font-semibold text-ink hover:underline"
              onClick={() => chart(row)}
            >
              {row.patient.fullName}
            </button>
            <p className="text-xs text-ink-soft">
              <span className="break-all font-mono">{row.patient.patientId}</span> ·{' '}
              {currentAge(row.patient) ?? 'Age not recorded'} · {patientSexLabel(row.patient.sex)}
            </p>
            <div className="mt-2 space-y-2 md:hidden">
              <Allergies summary={clinical?.get(row.patient.id)} />
              <div>
                <Status row={row} summary={clinical?.get(row.patient.id)} />
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'allergies',
      label: 'Allergies',
      className: 'hidden md:table-cell',
      render: (row) => <Allergies summary={clinical?.get(row.patient.id)} />,
    },
    {
      key: 'problems',
      label: 'Problems',
      className: 'hidden lg:table-cell',
      render: (row) => {
        const problems = clinical?.get(row.patient.id)?.problems ?? [];

        return problems.length ? (
          <span>
            {problems.slice(0, 2).join(', ')}
            {problems.length > 2 ? ` +${problems.length - 2}` : ''}
          </span>
        ) : (
          <span className="text-ink-soft">None recorded</span>
        );
      },
    },
    {
      key: 'status',
      label: 'Visit',
      className: 'hidden md:table-cell',
      render: (row) => <Status row={row} summary={clinical?.get(row.patient.id)} />,
    },
    {
      key: 'lastVisit',
      label: 'Last visit',
      className: 'hidden md:table-cell',
      sortValue: (row) => row.lastVisit?.openedOn ?? '',
      render: (row) =>
        row.lastVisit ? day(row.lastVisit.openedOn) : <span className="text-ink-soft">—</span>,
    },
  ];

  const renderPatientList = () => {
    if (data.loading && !data.data) {
      return <p role="status">Reading patients…</p>;
    }

    if (data.error) {
      return (
        <div role="alert">
          <p>Patients could not be read.</p>
          <Button fullWidth={false} onClick={data.reload}>
            Try again
          </Button>
        </div>
      );
    }

    if (found.length) {
      return (
        <DataTable
          caption="Patients"
          uniformHeaders
          rows={found}
          rowKey={(row) => row.patient.id}
          page={page}
          onPageChange={(value) => set({ page: String(value) })}
          sort={sort}
          onSortChange={(value) =>
            set({ sort: value.key, descending: value.descending ? '1' : '0', page: '' })
          }
          columns={columns}
          onRowOpen={chart}
        />
      );
    }

    if (rows.length) {
      return <StateMessage kind="no-results" title="No patients match this search" />;
    }

    return <StateMessage kind="empty" title="No patients on this device yet" />;
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-5 px-4 py-5 md:px-7 md:py-7">
      <PageHeader title="Patient charts" className="mb-0" />
      <SectionTabs
        label="Patient care type"
        value={care}
        onChange={(value) => set({ care: value === 'all' ? '' : value, page: '' })}
        options={[
          { value: 'all', label: 'All', count: rows.length },
          { value: 'inpatient', label: 'Inpatients', count: rows.filter((r) => r.stay).length },
          {
            value: 'outpatient',
            label: 'Outpatients',
            count: rows.filter((r) => !r.stay && r.lastVisit).length,
          },
        ]}
      />
      <div>
        <label htmlFor="clinical-patient-search" className="sr-only">
          Search patients
        </label>
        <div className="flex items-center gap-3 rounded-field border border-outline bg-surface-raised px-3">
          <Icon name="search" className="h-5 w-5 shrink-0 text-ink-soft" />
          <input
            id="clinical-patient-search"
            type="search"
            value={query}
            onChange={(e) => set({ q: e.target.value, page: '' })}
            placeholder="Name, phone, ID or folder number"
            className="min-w-0 flex-1 border-0 bg-transparent p-0 outline-none"
            autoComplete="off"
          />
        </div>
        <div className="mt-3">
          <ScanPatientCard onRead={(value) => set({ q: value, page: '' })} />
        </div>
      </div>
      {renderPatientList()}
    </div>
  );
};
