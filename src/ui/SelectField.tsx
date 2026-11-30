import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { FieldLabel, type FieldExplanation } from './FieldHelp';
import { Icon } from './Icon';

type Option = { value: string; label: string };

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  options: readonly Option[];
  error?: string;
  help?: FieldExplanation;
};

/**
 * Labelled select. Forwards its ref so React Hook Form's `register()` can be
 * spread directly onto it. Native <select> is kept deliberately — it is the
 * lightest, most reliable picker on a low-end offline phone.
 */
export const SelectField = forwardRef<HTMLSelectElement, Props>(function SelectField(
  { label, options, error, help, id, className = '', 'aria-describedby': describedBy, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? props.name ?? generatedId;
  const helpId = `${selectId}-help`;
  const errorId = `${selectId}-error`;

  return (
    <div className="block">
      <FieldLabel
        label={label}
        htmlFor={selectId}
        help={help}
        descriptionId={helpId}
        required={props.required}
      />
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [describedBy, help ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') ||
            undefined
          }
          className={`form-control appearance-none px-3 py-2.5 pr-10 lg:py-2 ${className}`}
          {...props}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
        >
          <Icon name="chevron-down" className="h-4 w-4" />
        </span>
      </div>
      {error ? (
        <span id={errorId} className="mt-1.5 block text-[13px] font-medium text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
});
