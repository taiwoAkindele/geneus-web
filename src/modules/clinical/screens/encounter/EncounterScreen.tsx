import {
  PatientChartAccess,
  CLINICAL_PATIENTS,
  isPatientListReturn,
  patientChartPath,
} from '@/modules/front-desk/patients';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  conflictingCorrections,
  effectiveEncounterEntries,
  outstandingResults,
  VISIT_TYPE_NAMES,
  type EncounterEntry,
} from '@shared';
import { useLiveQuery, useSyncStatus, AuthorizationError } from '@/data';
import {
  CARE_SERVICE_WATCH,
  careServiceName,
  loadCareServices,
  type CareVisitChoice,
} from '@/data/repos/careServices';
import { CareServiceVisitFields } from '@/modules/front-desk/careServices';
import { ActionMenu, Banner, Button, TextAreaField, TextField, useToast } from '@/ui';
import { VisitProgrammeDetails } from '@/modules/reports/registers';
import { useAuthorizationContext, useSession } from '@/session';
import {
  AmendSheet,
  isClosingStep,
  ReviewSaveSheet,
  STEP_DEFS,
  StepForm,
  stepsFor,
  summarize,
  useEncounter,
  type EncounterNavState,
  type StepKey,
  EntryEditorSheet,
  VisitSoFar,
  ENCOUNTER_FIELD_HELP,
} from '@/modules/clinical/encounter';
import { usePatient } from '@/modules/front-desk/search';
import { useAppointments } from '@/modules/front-desk/appointments';
import { AllergyAlert } from '@/modules/clinical/clinical';
import {
  buildLabSubmission,
  useLabSetup,
  type LabSubmission,
  PublishResultsSheet,
  isCriticalResult,
} from '@/modules/clinical/resultTemplates';

/** The Laboratory or Pharmacy queue a service task was opened from, if it was. */
const queuePath = (path: string) => /^\/(laboratory|pharmacy)(\?|$)/.test(path);

/** Only known in-app pages are honoured as a return address; otherwise go back to the chart. */
const returnPathFor = (requestedReturn: string | null, patientId: string | undefined): string => {
  const isKnownReturn =
    requestedReturn &&
    (requestedReturn.startsWith('/patients/profile?') ||
      requestedReturn.startsWith('/encounters?') ||
      isPatientListReturn(requestedReturn) ||
      queuePath(requestedReturn));

  if (requestedReturn && isKnownReturn) {
    return requestedReturn;
  }

  if (patientId) {
    return patientChartPath(patientId, 'visits');
  }

  return CLINICAL_PATIENTS;
};

const SERVICE_TASKS: readonly StepKey[] = ['lab_results', 'dispense', 'injection'];

export const EncounterScreen = () => (
  <PatientChartAccess>
    <EncounterContent />
  </PatientChartAccess>
);

const EncounterContent = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const state = (useLocation().state as EncounterNavState) ?? {};
  const patientId = params.get('patient') ?? state.patientId;
  const encounterId = params.get('visit') ?? state.encounterId;
  const appointmentId = params.get('appointment') ?? state.appointmentId;
  const requestedReturn = params.get('returnTo');
  const task = params.get('task');
  const initialTask = task && task in STEP_DEFS ? (task as StepKey) : undefined;
  const returnTo = returnPathFor(requestedReturn, patientId);

  if (!patientId) {
    return (
      <div className="p-6 text-sm">
        <p>Open a visit from the patient record.</p>
        <Button variant="ghost" onClick={() => navigate(CLINICAL_PATIENTS)}>
          Patients
        </Button>
      </div>
    );
  }

  return (
    <EncounterRecord
      key={patientId + '|' + (encounterId ?? appointmentId ?? 'new') + '|' + initialTask}
      initialTask={initialTask}
      patientId={patientId}
      encounterId={encounterId}
      appointmentId={appointmentId}
      returnTo={returnTo}
    />
  );
};

const EncounterRecord = ({
  patientId,
  encounterId,
  appointmentId,
  returnTo,
  initialTask,
}: {
  initialTask?: StepKey;
  patientId: string;
  encounterId?: string;
  appointmentId?: string;
  returnTo: string;
}) => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useSession();
  const context = useAuthorizationContext();
  const sync = useSyncStatus();
  const offline = sync.pendingKnown && !sync.connected && !sync.connecting;
  const canRecord = context.permissions.includes('encounter:record');
  const patient = usePatient(patientId);
  const [selected, setSelected] = useState<StepKey | undefined>(initialTask);
  const ctl = useEncounter(patientId, encounterId, appointmentId, selected);
  const appointments = useAppointments();
  const { enc } = ctl;
  const steps = stepsFor(enc.data);
  const chosen = steps.find((step) => step.key === selected) ?? steps[enc.activeIndex] ?? steps[0];
  useEffect(() => {
    if (chosen?.key !== 'dispense' || !enc.id) {
      return;
    }

    let active = true;
    import('@/data/pharmacySupport').then(({ pharmacySupported }) => {
      if (active && pharmacySupported(context)) {
        navigate(
          '/pharmacy/request?' + new URLSearchParams({ patient: patientId, visit: enc.id! }),
          { replace: true },
        );
      }
    });

    return () => {
      active = false;
    };
  }, [chosen?.key, enc.id, patientId, context.facilityId, context.deviceId, navigate]);

  const [reviewKey, setReviewKey] = useState<StepKey>();

  const [batch, setBatch] = useState<{
    keys: StepKey[];
    stoppedAt?: { key: StepKey; problems: string[] };
  }>();

  const [amendKey, setAmendKey] = useState<StepKey>();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const [error, setError] = useState('');
  const [collectLaterReason, setCollectLaterReason] = useState('');
  const [entryEditor, setEntryEditor] = useState<{ step: StepKey; target?: EncounterEntry }>();
  const labSetup = useLabSetup(patientId);
  const [labPreview, setLabPreview] = useState<LabSubmission>();
  const heading = useRef<HTMLHeadingElement>(null);

  const awaitingPayment =
    !enc.id &&
    appointments.appointments.find((a) => a.id === appointmentId)?.paymentStatus ===
      'Awaiting payment';

  // A visit keeps the type it started with; a new one takes its appointment's type until staff choose another.
  const booked = appointments.appointments.find(
    (a) => a.id === (ctl.encounter?.appointmentId ?? appointmentId),
  );

  const bookedType = booked?.visitType;
  // The care service: the visit's own once it exists; before that the choice, defaulting to the booking's.
  const careRecords = useLiveQuery(loadCareServices, CARE_SERVICE_WATCH).data;

  const careChoice: CareVisitChoice = ctl.chosenCare ?? {
    offeringId: booked?.offeringId,
    visitType: bookedType ?? 'general',
  };

  const bookedService = careRecords?.offerings.find((o) => o.id === booked?.offeringId);

  const careName = careServiceName(
    careRecords,
    enc.id ? ctl.encounter?.offeringId : careChoice.offeringId,
  );

  const visitType =
    ctl.encounter?.visitType ??
    (enc.id ? bookedType : (ctl.chosenVisitType ?? bookedType)) ??
    'general';

  useEffect(() => {
    document.title = 'Record visit · Geneus Health';
    heading.current?.focus({ preventScroll: true });
  }, [chosen?.key, ctl.loading]);

  useEffect(() => {
    // A closed visit opens on its record, unless arriving for work still allowed after closure (a late result, its review, dispensing).
    if (
      !ctl.loading &&
      enc.closed &&
      enc.id &&
      !(
        initialTask &&
        ['lab_results', 'result_review', 'dispense', 'injection'].includes(initialTask)
      )
    ) {
      const next = new URLSearchParams(
        returnTo.startsWith('/patients/profile?') ? returnTo.split('?')[1] : { patient: patientId },
      );

      next.set('tab', 'history');
      next.set('show', 'visits');
      next.set('visit', enc.id);
      next.delete('panel');
      next.delete('visitSection');
      navigate('/patients/profile?' + next, { replace: true });
    }
  }, [ctl.loading, enc.closed, enc.id, navigate, patientId, returnTo, initialTask]);

  if (patient.loading || (ctl.loading && !enc.id)) {
    return (
      <p role="status" className="p-6">
        Opening the visit…
      </p>
    );
  }

  if (patient.error || ctl.error) {
    return (
      <div role="alert" className="p-6">
        <p>{ctl.error?.message ?? 'The patient record could not be read.'}</p>
        <Button
          variant="ghost"
          onClick={() => {
            patient.reload();
            ctl.reload();
          }}
        >
          Try again
        </Button>
        <Button variant="outlined" onClick={() => navigate(returnTo)}>
          Back to patient / visits
        </Button>
      </div>
    );
  }

  if (!patient.data) {
    return <p className="p-6">This patient is not on this device.</p>;
  }

  const record = patient.data;
  const locked = Boolean(enc.sig[chosen.key]);
  const current = steps[enc.activeIndex]?.key;

  const serviceTask = ['lab_results', 'result_review', 'dispense', 'injection'].includes(
    chosen.key,
  );

  const editable = canRecord && (!enc.closed || serviceTask) && !locked;
  const signature = enc.sig[chosen.key];

  const choose = (key: StepKey) => {
    ctl.flushDraft();
    setError('');
    setSelected(key);
  };

  // A service task finished from its queue returns there; otherwise it stays on the task just signed.
  const afterServiceTask = (key: StepKey) => {
    if (queuePath(returnTo)) {
      navigate(returnTo);
    } else {
      setSelected(key);
    }
  };

  // Lab results are previewed as the report the doctor will see, then published.
  const previewResults = () => {
    const submission = buildLabSubmission(
      enc.data,
      { templates: labSetup.data?.templates ?? [], patient: labSetup.data?.patient },
      new Date().toISOString(),
    );

    if (submission.problems.length) {
      setError(submission.problems.join(' · '));
      heading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });

      return;
    }

    setError('');
    setLabPreview(submission);
  };

  const publishResults = async () => {
    if (!labPreview || busy.current) {
      return;
    }

    busy.current = true;
    setSaving(true);
    setError('');

    try {
      await ctl.lockStep('lab_results', collectLaterReason, labPreview);
      toast('Results published on this device. The requesting clinician is alerted once it syncs');
      setLabPreview(undefined);
      afterServiceTask('lab_results');
    } catch (cause) {
      if (!(cause instanceof AuthorizationError)) {
        console.error('Result publish failed', cause);
      }

      setError(
        cause instanceof Error ? cause.message : 'Could not publish. Your entries are still here.',
      );

      setLabPreview(undefined);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const review = () => {
    if (chosen.key === 'lab_results') {
      previewResults();

      return;
    }

    const problems = ctl.problems(chosen.key);

    if (problems.length) {
      setError(problems.join(' · '));
      heading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else {
      setError('');
      setReviewKey(chosen.key);
    }
  };

  const confirmSave = async () => {
    if (!reviewKey || busy.current) {
      return;
    }

    busy.current = true;
    setSaving(true);
    setError('');

    try {
      await ctl.lockStep(reviewKey, collectLaterReason);
      toast(
        isClosingStep(reviewKey) &&
          !(reviewKey === 'disposition' && enc.data.disposition.kind === 'observation')
          ? 'Visit completed and signed on this device'
          : STEP_DEFS[reviewKey].short + ' signed and saved on this device',
      );

      setReviewKey(undefined);

      if (SERVICE_TASKS.includes(reviewKey)) {
        afterServiceTask(reviewKey);

        return;
      }

      setSelected(undefined);
      requestAnimationFrame(() =>
        heading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
      );
    } catch (cause) {
      if (!(cause instanceof AuthorizationError)) {
        console.error('Visit save failed', cause);
      }

      setError(
        cause instanceof Error ? cause.message : 'Could not save. Your entries are still here.',
      );

      setReviewKey(undefined);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  // One review for every consultation section that is ready, in clinical order.
  const batchNow = ctl.signable();
  const together = batchNow.keys.length > 1 && batchNow.keys.includes(chosen.key);

  const isObservationPlan = (key: StepKey) =>
    key === 'disposition' && enc.data.disposition.kind === 'observation';

  const reviewButtonLabel = () => {
    if (together) {
      return 'Sign this section only';
    }

    if (isObservationPlan(chosen.key)) {
      return 'Review & sign observation plan';
    }

    if (isClosingStep(chosen.key)) {
      return 'Review & complete visit';
    }

    if (chosen.key === 'lab_results') {
      return 'Preview report';
    }

    return 'Review & sign ' + chosen.short.toLowerCase();
  };

  const confirmLabelFor = (key: StepKey) => {
    if (isObservationPlan(key)) {
      return 'Confirm & save observation plan';
    }

    if (isClosingStep(key)) {
      return 'Confirm & complete visit';
    }

    return 'Confirm & lock';
  };

  const batchCloses =
    batchNow.keys.some(isClosingStep) && enc.data.disposition.kind !== 'observation';

  const nextStep = steps
    .slice(steps.findIndex((step) => step.key === chosen.key) + 1)
    .find((step) => !enc.sig[step.key]);

  const reviewBatch = () => {
    ctl.flushDraft();
    const ready = ctl.signable();

    if (!ready.keys.length) {
      setError(
        ready.stoppedAt
          ? `${STEP_DEFS[ready.stoppedAt.key].short}: ${ready.stoppedAt.problems.join(' · ')}`
          : 'Nothing is ready to sign.',
      );

      return;
    }

    setError('');
    setBatch(ready);
  };

  const confirmBatch = async () => {
    if (!batch || busy.current) {
      return;
    }

    busy.current = true;
    setSaving(true);
    setError('');

    try {
      const signed = await ctl.lockSteps(batch.keys, collectLaterReason);
      toast(
        signed.some(isClosingStep) && enc.data.disposition.kind !== 'observation'
          ? 'Visit completed and signed on this device'
          : `${signed.length} section${signed.length === 1 ? '' : 's'} signed and saved on this device`,
      );

      setBatch(undefined);
      setSelected(undefined);
      requestAnimationFrame(() =>
        heading.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
      );
    } catch (cause) {
      if (!(cause instanceof AuthorizationError)) {
        console.error('Visit save failed', cause);
      }

      setError(
        cause instanceof Error ? cause.message : 'Could not save. Your entries are still here.',
      );

      setBatch(undefined);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  // Results the diagnosis is waiting for: tests without a result, and results not yet reviewed.
  const outstanding = outstandingResults(effectiveEncounterEntries(ctl.rawEntries));

  const resultsOutstanding =
    !enc.sig.diagnosis &&
    !enc.closed &&
    (outstanding.pending.length > 0 || outstanding.unreviewed.length > 0);

  // Results that arrived and are not yet reviewed, named by test, for the banner at the top of the visit.
  const readyEntries = ctl.rawEntries.filter((entry) => outstanding.unreviewed.includes(entry.id));

  const readyTests = readyEntries.flatMap((entry) =>
    (entry.values.results as { test: string }[]).map((result) => result.test),
  );

  const criticalReady = readyEntries.some((entry) => isCriticalResult(entry, ctl.rawEntries));

  const continueWithoutResults = () => {
    if (!enc.data.diagnosis.pendingResultsReason?.trim()) {
      setError('Record why you are continuing without the results');

      return;
    }

    ctl.skip('lab_results');
    ctl.skip('result_review');
    setError('');
    setSelected('diagnosis');
  };

  const pendingResultsPanel =
    resultsOutstanding &&
    canRecord &&
    ['lab_results', 'result_review', 'diagnosis'].includes(chosen.key) ? (
      <section
        aria-label="Outstanding results"
        className="mb-5 space-y-3 rounded-field border border-amber-border bg-amber-bg p-4 text-sm"
      >
        <h3 className="font-bold">
          {outstanding.pending.length
            ? 'Waiting for laboratory results'
            : 'Results waiting for your review'}
        </h3>
        {outstanding.pending.length ? (
          <p>
            Not yet resulted: {outstanding.pending.join(', ')}. The laboratory enters results from
            its queue.
          </p>
        ) : (
          <p>Review the results before the diagnosis.</p>
        )}
        <TextAreaField
          label="Reason for continuing without results"
          value={enc.data.diagnosis.pendingResultsReason ?? ''}
          placeholder="Example: Patient is unstable; treating on clinical grounds while culture is processed"
          onChange={(event) =>
            ctl.setField('diagnosis', 'pendingResultsReason', event.target.value)
          }
        />
        {chosen.key !== 'diagnosis' ? (
          <Button variant="outlined" fullWidth={false} onClick={continueWithoutResults}>
            Continue to diagnosis without results
          </Button>
        ) : (
          <p className="text-amber-text">
            The reason is signed with the diagnosis. Results that arrive later appear in Results
            ready for review.
          </p>
        )}
      </section>
    ) : null;

  const viewSaved = () =>
    enc.id && navigate(patientChartPath(patientId, 'visits', { visit: enc.id }));

  const renderBackLabel = () => {
    if (returnTo.startsWith('/laboratory')) {
      return 'Back to Laboratory';
    }

    if (returnTo.startsWith('/pharmacy')) {
      return 'Back to Pharmacy';
    }

    if (returnTo.startsWith('/patients/')) {
      return 'Back to patient record';
    }

    return 'Back to visits';
  };

  const renderStepActions = () => {
    if (locked) {
      return (
        <>
          <dl className="space-y-4 text-sm">
            {summarize(enc.data, chosen.key).map((row) => (
              <div key={row.label}>
                <dt className="font-bold text-ink-soft">{row.label}</dt>
                <dd className="mt-1 whitespace-pre-wrap">{row.value}</dd>
              </div>
            ))}
          </dl>
          {signature ? (
            <p className="mt-5 border-t border-outline-soft pt-4 text-sm">
              Signed by {signature.actor} · {signature.role} · {signature.date} {signature.time}
            </p>
          ) : null}
          {enc.amend[chosen.key]?.map((amendment, index) => (
            <p
              key={index}
              className="mt-3 whitespace-pre-wrap border-l-2 border-brand-tint pl-3 text-sm"
            >
              {amendment.note} · {amendment.by} · {amendment.date} {amendment.time}
            </p>
          ))}
          {canRecord ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {chosen.key === 'result_review' &&
              ctl.rawEntries.some(
                (e) =>
                  e.step === 'lab_results' &&
                  !ctl.rawEntries.some(
                    (r) =>
                      r.step === 'result_review' &&
                      (r.values.resultEntryIds as string[]).includes(e.id),
                  ),
              ) ? (
                <Button
                  variant="outlined"
                  onClick={() => setEntryEditor({ step: 'result_review' })}
                >
                  Review pending results
                </Button>
              ) : null}
              {chosen.key === 'lab_results' &&
              enc.data.lab_order.tests.some(
                (t, index) => !enc.data.lab_results[enc.data.lab_order.items?.[index]?.id ?? t],
              ) ? (
                <Button variant="outlined" onClick={() => setEntryEditor({ step: 'lab_results' })}>
                  Record pending results
                </Button>
              ) : null}
              <Button variant="outlined" fullWidth={false} onClick={() => setAmendKey(chosen.key)}>
                Add amendment
              </Button>
              {[
                'vitals',
                'complaint',
                'lab_results',
                'diagnosis',
                'prescription',
                'injection_order',
                'injection',
              ].includes(chosen.key) ? (
                <Button
                  variant="outlined"
                  fullWidth={false}
                  onClick={() =>
                    setEntryEditor({
                      step: chosen.key,
                      target: ctl.rawEntries.find(
                        (entry) => entry.id === enc.entries[chosen.key]?.id,
                      ),
                    })
                  }
                >
                  Correct recorded values
                </Button>
              ) : null}
            </div>
          ) : null}
          {current ? (
            <Button className="mt-5" onClick={() => setSelected(undefined)}>
              Continue to {STEP_DEFS[current].short}
            </Button>
          ) : null}
        </>
      );
    }

    if (editable) {
      return (
        <>
          <StepForm stepKey={chosen.key} ctl={ctl} patientId={patientId} />
          {error ? (
            <p
              role="alert"
              className="mt-5 rounded-field border border-danger bg-danger-bg p-4 text-sm text-danger-strong"
            >
              {error}
            </p>
          ) : null}
          <p className="mt-5 rounded-field bg-amber-bg p-3 text-sm text-amber-text">
            Draft on this device · not signed
          </p>
          {chosen.key === 'investigation_review' &&
          enc.data.investigation_review.decision === 'ordered' ? (
            <Button
              className="mt-4"
              disabled={saving || ctl.loading}
              onClick={() => {
                ctl.skip('investigation_review');
                setSelected('lab_order');
              }}
            >
              Choose investigations
            </Button>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {together ? (
                <Button
                  fullWidth={false}
                  className="flex-1"
                  disabled={saving || ctl.loading}
                  onClick={reviewBatch}
                >
                  {batchCloses
                    ? `Review & complete visit (${batchNow.keys.length} sections)`
                    : `Review & sign ${batchNow.keys.length} sections`}
                </Button>
              ) : null}
              <Button
                fullWidth={!together}
                variant={together ? 'outlined' : 'primary'}
                disabled={saving || ctl.loading}
                onClick={review}
              >
                {reviewButtonLabel()}
              </Button>
              {nextStep && !serviceTask ? (
                <Button
                  fullWidth={false}
                  variant="ghost"
                  disabled={saving}
                  onClick={() => choose(nextStep.key)}
                >
                  Next: {nextStep.short}
                </Button>
              ) : null}
            </div>
          )}
        </>
      );
    }

    return (
      <p className="text-sm text-ink-soft">
        {!canRecord
          ? 'You have view access. A clinician records this task.'
          : 'Continue the current task before recording this section.'}
      </p>
    );
  };

  return (
    <div className="workspace-page">
      {offline ? (
        <Banner title="Working offline" className="mb-4" compact>
          Signed entries are visible elsewhere after sync.
        </Banner>
      ) : null}
      <button
        type="button"
        className="mb-4 min-h-[44px] font-bold text-brand"
        onClick={() => navigate(returnTo)}
      >
        {renderBackLabel()}
      </button>
      <header className="rounded-card border border-outline-soft bg-surface-raised p-4 sm:p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold">{record.fullName}</h1>
            <p className="mt-1 break-words font-mono text-sm text-ink-soft">{record.patientId}</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button
              variant="outlined"
              fullWidth={false}
              className="min-w-0 flex-1 px-2 text-sm sm:flex-none sm:px-3"
              onClick={() => navigate(patientChartPath(patientId, 'history', { show: 'chart' }))}
            >
              Full medical chart
            </Button>
            {enc.id ? (
              <Button
                variant="outlined"
                fullWidth={false}
                className="min-w-0 flex-1 px-2 text-sm sm:flex-none sm:px-3"
                onClick={viewSaved}
              >
                View signed entries
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-3">
          <AllergyAlert patientId={patientId} />
        </div>
      </header>
      <div className="my-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Current visit</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {enc.id
              ? `Opened ${enc.openedDate} · ${careName ? `${careName} · ` : ''}${VISIT_TYPE_NAMES[visitType]} visit`
              : 'The visit starts when its first clinical entry is signed.'}
          </p>
        </div>
        {enc.id && canRecord && !enc.closed ? (
          <ActionMenu
            label="Additional entries"
            actions={[
              {
                label: 'Record another observation',
                onSelect: () => setEntryEditor({ step: 'vitals' }),
              },
              { label: 'Add progress note', onSelect: () => setEntryEditor({ step: 'complaint' }) },
              ...(enc.data.disposition.kind === 'observation'
                ? [
                    {
                      label: 'Record next disposition',
                      onSelect: () => setEntryEditor({ step: 'disposition' }),
                    },
                  ]
                : []),
            ]}
          />
        ) : null}
      </div>
      {!enc.id && canRecord ? (
        <div className="mb-4 max-w-sm">
          <CareServiceVisitFields
            label="Visit for"
            value={careChoice}
            onChange={ctl.setCare}
            keep={bookedService}
          />
        </div>
      ) : null}
      {enc.id ? (
        <VisitProgrammeDetails patientId={patientId} encounterId={enc.id} visitType={visitType} />
      ) : null}
      {awaitingPayment && canRecord ? (
        <section className="mb-5 space-y-2 rounded-field border border-amber-border bg-amber-bg p-4">
          <h3 className="font-bold">See now — collect later</h3>
          <p className="text-sm">
            Care can continue before payment. Record a reason; the bill remains outstanding.
          </p>
          <TextField
            label="Reason for seeing the patient before payment"
            help={ENCOUNTER_FIELD_HELP.collectLater}
            value={collectLaterReason}
            onChange={(event) => setCollectLaterReason(event.target.value)}
          />
        </section>
      ) : null}
      {conflictingCorrections(ctl.rawEntries).length ? (
        <p role="alert" className="mb-4 rounded-field bg-amber-bg p-4 text-sm text-amber-text">
          Competing corrections need reconciliation. Review signed entries and Sync &amp; device.
        </p>
      ) : null}
      {readyTests.length && canRecord && chosen.key !== 'result_review' ? (
        <section
          role={criticalReady ? 'alert' : 'status'}
          aria-label="Results ready"
          className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-field border p-4 ${criticalReady ? 'border-danger bg-danger-bg' : 'border-brand-tint bg-brand-wash'}`}
        >
          <p className={`font-bold ${criticalReady ? 'text-danger-strong' : 'text-brand'}`}>
            {criticalReady
              ? `Critical result: ${readyTests.join(', ')}`
              : `${readyTests.join(', ')} result${readyTests.length === 1 ? '' : 's'} ready`}
          </p>
          <Button fullWidth={false} onClick={() => choose('result_review')}>
            Review results
          </Button>
        </section>
      ) : null}
      {ctl.draftRestoredAt ? (
        <p role="status" className="mb-4 rounded-field bg-amber-bg p-3 text-sm text-amber-text">
          Unsaved work restored from {new Date(ctl.draftRestoredAt).toLocaleString('en-GB')}. Review
          it before signing.
        </p>
      ) : null}
      <div className="workspace-grid items-start">
        <nav
          aria-label="Visit tasks"
          className="col-span-full flex min-w-0 gap-2 overflow-x-auto rounded-card border border-outline-soft bg-surface-raised p-2 lg:col-span-3 lg:row-span-2 lg:flex-col xl:col-span-2 xl:row-span-1"
        >
          {steps.map((step) => {
            const saved = Boolean(enc.sig[step.key]);
            const skipped = enc.skipped.includes(step.key);
            const active = step.key === current;

            const renderStepStatus = () => {
              if (saved) {
                return 'Signed';
              }

              if (active) {
                return 'Current task';
              }

              if (skipped) {
                return 'Not recorded · can revisit';
              }

              return 'Upcoming';
            };

            return (
              <button
                key={step.key}
                type="button"
                disabled={
                  enc.closed &&
                  !saved &&
                  !['lab_results', 'result_review', 'dispense', 'injection'].includes(step.key)
                }
                aria-current={chosen.key === step.key ? 'step' : undefined}
                onClick={() => choose(step.key)}
                className={`min-h-[60px] shrink-0 rounded-field px-3 py-3 text-left text-sm focus-visible:outline-offset-[-2px] disabled:opacity-60 ${chosen.key === step.key ? 'bg-brand-wash font-bold text-brand' : 'text-ink-soft hover:bg-surface'}`}
              >
                <span className="block font-bold">{step.short}</span>
                <span className="mt-1 block text-xs">{renderStepStatus()}</span>
              </button>
            );
          })}
        </nav>
        <VisitSoFar
          enc={enc}
          visitSteps={steps.map((step) => step.key)}
          current={chosen.key}
          className="col-span-full min-w-0 lg:col-span-9 lg:col-start-4 xl:sticky xl:top-[calc(var(--app-header-h)+1rem)] xl:col-span-3 xl:col-start-10 xl:row-start-1 xl:max-h-[calc(100dvh-var(--app-header-h)-2rem)] xl:overflow-y-auto"
        />
        <section
          aria-label="Current task"
          className="col-span-full min-w-0 rounded-card border border-outline-soft bg-surface-raised p-4 sm:p-5 lg:col-span-9 lg:col-start-4 xl:col-span-7 xl:col-start-3 xl:row-start-1"
        >
          <h2
            ref={heading}
            tabIndex={-1}
            className="scroll-mt-20 text-2xl font-extrabold outline-none"
          >
            {chosen.title}
          </h2>
          <p className="mb-5 mt-1 text-sm text-ink-soft">{chosen.hint}</p>
          {pendingResultsPanel}
          {renderStepActions()}
        </section>
      </div>
      {batch ? (
        <ReviewSaveSheet
          title="Review this visit"
          rows={[]}
          sections={batch.keys
            .filter(
              (key) =>
                !(
                  key === 'investigation_review' &&
                  enc.data.investigation_review.decision === 'ordered'
                ),
            )
            .map((key) => ({ title: STEP_DEFS[key].title, rows: summarize(enc.data, key) }))}
          note={
            batch.stoppedAt
              ? `Not included yet: ${STEP_DEFS[batch.stoppedAt.key].short} — ${batch.stoppedAt.problems.join(' · ')}`
              : undefined
          }
          actor={{ name: user.name, role: user.role }}
          confirmLabel={
            batch.keys.some(isClosingStep) && !(enc.data.disposition.kind === 'observation')
              ? 'Confirm & complete visit'
              : `Confirm & sign ${batch.keys.length} sections`
          }
          onConfirm={() => void confirmBatch()}
          onClose={() => setBatch(undefined)}
          saving={saving}
          patientId={patientId}
        />
      ) : null}
      {reviewKey ? (
        <ReviewSaveSheet
          title={STEP_DEFS[reviewKey].title}
          rows={summarize(enc.data, reviewKey)}
          actor={{ name: user.name, role: user.role }}
          confirmLabel={confirmLabelFor(reviewKey)}
          onConfirm={() => void confirmSave()}
          onClose={() => setReviewKey(undefined)}
          saving={saving}
          patientId={patientId}
        />
      ) : null}
      {labPreview ? (
        <PublishResultsSheet
          report={labPreview.labReport}
          patientName={record.fullName}
          heading={`Laboratory report · ${record.fullName} · ${record.patientId}`}
          enteredBy={user.name}
          saving={saving}
          onPublish={() => void publishResults()}
          onClose={() => setLabPreview(undefined)}
        />
      ) : null}
      {amendKey ? (
        <AmendSheet
          patientId={patientId}
          onClose={() => setAmendKey(undefined)}
          onSave={async (note) => {
            try {
              await ctl.amendStep(amendKey, note);
              setAmendKey(undefined);
              ctl.reload();
              toast('Amendment signed and saved on this device');
            } catch (cause) {
              toast(cause instanceof Error ? cause.message : 'Could not save amendment', {
                tone: 'error',
              });
            }
          }}
        />
      ) : null}
      {entryEditor && enc.id ? (
        <EntryEditorSheet
          patientId={patientId}
          encounterId={enc.id}
          entries={ctl.rawEntries}
          {...entryEditor}
          onClose={() => {
            setEntryEditor(undefined);
            ctl.reload();
          }}
        />
      ) : null}
    </div>
  );
};
