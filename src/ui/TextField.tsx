import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { FieldLabel, type FieldExplanation } from './FieldHelp';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  help?: FieldExplanation;
};

/**
 * Labelled text input. Forwards its ref so React Hook Form's `register()` can be
 * spread directly onto it. Single responsibility: render one input + its
 * label/hint/error.
 *
 * The field shares its theme, focus and validation states with other controls.
 */
export const TextField = forwardRef<HTMLInputElement, Props>(function TextField(
  { label, hint, error, help, id, className = '', 'aria-describedby': describedBy, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? props.name ?? generatedId;
  const helpId = `${inputId}-help`;
  const feedbackId = `${inputId}-feedback`;

  const renderHelp = () => {
    if (error) {
      return (
        <span id={feedbackId} className="mt-1.5 block text-[13px] font-medium text-danger">
          {error}
        </span>
      );
    }

    if (hint) {
      return (
        <span id={feedbackId} className="mt-1.5 block text-[13px] text-ink-muted">
          {hint}
        </span>
      );
    }

    return null;
  };

  return (
    <div className="block">
      <FieldLabel
        label={label}
        htmlFor={inputId}
        help={help}
        descriptionId={helpId}
        required={props.required}
      />
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [describedBy, help ? helpId : '', error || hint ? feedbackId : '']
            .filter(Boolean)
            .join(' ') || undefined
        }
        className={`form-control px-3 py-2.5 lg:py-2 ${className}`}
        {...props}
      />
      {renderHelp()}
    </div>
  );
});
