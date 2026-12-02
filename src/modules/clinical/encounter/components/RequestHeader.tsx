import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { patientAge, patientSexLabel, type Patient } from '@shared';
import { PatientBanner } from '@/ui';
import { AllergyAlert } from '@/modules/clinical/clinical/AllergyAlert';

/**
 * The patient a Laboratory or Pharmacy request is for: the way back to the
 * queue, who they are, the sex and age that decide a result's normal range, and
 * their allergies. `children` is the request's status, shown beside the name.
 */
export const RequestHeader = ({
  patient,
  back,
  children,
}: {
  patient: Patient;
  /** The queue this request was opened from, named as it is in the menu (e.g. "Laboratory"). */
  back: { to: string; label: string };
  children?: ReactNode;
}) => {
  const age = patientAge(patient);

  return (
    <header>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-ink-muted">
        <Link to={back.to} className="hover:text-ink hover:underline">
          {back.label}
        </Link>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">{patient.fullName}</span>
      </nav>
      <PatientBanner
        nameAs="h1"
        name={patient.fullName}
        patientId={patient.patientId}
        age={age === undefined ? 'Age not recorded' : `${age} years`}
        sex={patientSexLabel(patient.sex)}
        provisional={patient.identityStatus === 'provisional'}
        alerts={<AllergyAlert patientId={patient.patientId} />}
        action={children}
      />
    </header>
  );
};
