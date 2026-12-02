import type { ReactNode } from 'react';
import { Avatar } from './Avatar';

/**
 * Allergy knowledge has three honest states. "None known" is a recorded
 * clinical finding; "not recorded" means nobody has asked yet and must never
 * look like the safe answer.
 */
export type AllergyStatus =
  | { kind: 'recorded'; allergies: readonly string[] }
  | { kind: 'none-known' }
  | { kind: 'not-recorded' };

type Props = {
  name: string;
  patientId: string;
  /** e.g. "34 years" or "About 30 years". */
  age?: string;
  sex?: string;
  phone?: string;
  /** e.g. "Self-pay" or the insurer and plan. */
  payer?: string;
  allergies?: AllergyStatus;
  /** The visit this screen is about, e.g. "Outpatient visit · 28 Nov 2026". */
  visit?: string;
  /** Formatted outstanding balance. Pass it only to roles allowed to see money. */
  balance?: string;
  /**
   * The project's own alert pieces (e.g. AllergyAlert) in place of the plain
   * allergy chip, when a screen has richer allergy or safety information.
   */
  alerts?: ReactNode;
  /** The screen's main action for this patient, beside the name. */
  action?: ReactNode;
  /** Where the patient's name is the page's title, it is the page heading. */
  nameAs?: 'h1' | 'p';
  /** A provisional identity stays explicit until it is confirmed or linked. */
  provisional?: boolean;
  className?: string;
};

const initialsOf = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';

  return `${first}${last}`.toUpperCase();
};

const AllergyChip = ({ allergies }: { allergies: AllergyStatus }) => {
  if (allergies.kind === 'recorded') {
    return (
      <span className="inline-flex items-start gap-1.5 rounded bg-danger-bg px-2 py-1 text-sm font-semibold text-danger-strong">
        <span aria-hidden="true">!</span>
        <span>Allergy: {allergies.allergies.join(', ')}</span>
      </span>
    );
  }

  if (allergies.kind === 'none-known') {
    return (
      <span className="inline-flex rounded bg-surface-container px-2 py-1 text-sm text-ink-soft">
        No known allergies
      </span>
    );
  }

  return (
    <span className="inline-flex items-start gap-1.5 rounded bg-amber-bg px-2 py-1 text-sm font-semibold text-amber-text">
      <span aria-hidden="true">!</span>
      <span>Allergies not recorded</span>
    </span>
  );
};

const Detail = ({ children }: { children: ReactNode }) => {
  return <span className="text-sm text-ink-soft">{children}</span>;
};

/**
 * Keeps the patient, their visit and the facts that change care visible on
 * every patient-specific screen ("context follows the patient").
 */
export const PatientBanner = ({
  name,
  patientId,
  age,
  sex,
  phone,
  payer,
  allergies,
  visit,
  balance,
  alerts,
  action,
  nameAs = 'p',
  provisional = false,
  className = '',
}: Props) => {
  const demographics = [age, sex].filter(Boolean).join(' · ');
  const hasFooter = Boolean(alerts || allergies || visit);
  const Name = nameAs;

  const renderAlerts = () => {
    if (alerts) {
      return <div className="min-w-0">{alerts}</div>;
    }

    if (allergies) {
      return <AllergyChip allergies={allergies} />;
    }

    return <span />;
  };

  return (
    <section
      aria-label={`Patient: ${name}`}
      className={`rounded-card border border-outline-soft bg-surface-raised p-4 md:px-5 ${className}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Avatar tone="green" size="md">
            {initialsOf(name)}
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Name className="break-words text-section-title text-ink">{name}</Name>
              {provisional ? (
                <span className="inline-flex rounded bg-amber-bg px-2 py-0.5 text-xs font-semibold text-amber-text">
                  Provisional identity
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-x-2">
              {demographics ? <Detail>{demographics}</Detail> : null}
              {demographics ? (
                <span aria-hidden="true" className="text-sm text-ink-muted">
                  /
                </span>
              ) : null}
              <Detail>{patientId}</Detail>
            </div>
            {phone || payer ? (
              <div className="mt-0.5 flex flex-wrap gap-x-6">
                {phone ? <Detail>{phone}</Detail> : null}
                {payer ? <Detail>{payer}</Detail> : null}
              </div>
            ) : null}
          </div>
        </div>

        {balance || action ? (
          <div className="flex flex-wrap items-center gap-4 sm:justify-end sm:text-right">
            {balance ? (
              <div>
                <div className="text-sm text-ink-soft">Outstanding balance</div>
                <div className="font-mono text-lg font-semibold text-ink">{balance}</div>
              </div>
            ) : null}
            {action}
          </div>
        ) : null}
      </div>

      {hasFooter ? (
        <div className="mt-3 flex flex-col gap-2 border-t border-outline-soft pt-3 sm:flex-row sm:items-center sm:justify-between">
          {renderAlerts()}
          {visit ? <span className="text-sm text-ink-soft">{visit}</span> : null}
        </div>
      ) : null}
    </section>
  );
};
