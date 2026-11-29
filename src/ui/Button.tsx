import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

type Variant =
  | 'primary' // filled green — the one primary action
  | 'secondary' // light green fill
  | 'outlined' // white, green text, hairline border
  | 'ghost' // green text only
  | 'danger' // red text only (e.g. "Remove staff")
  | 'danger-outline'; // red border (e.g. "End shift now")

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-hover active:bg-brand-dark',
  secondary: 'bg-brand-tint text-brand hover:bg-brand-wash active:bg-surface-high',
  outlined:
    'border border-outline bg-surface-raised text-brand hover:bg-brand-wash active:bg-brand-tint',
  ghost: 'text-brand hover:bg-brand-wash active:bg-brand-tint',
  danger: 'text-danger hover:bg-danger-bg active:bg-danger-bg',
  'danger-outline': 'border border-danger text-danger hover:bg-danger-bg active:bg-danger-bg',
};

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  /** Full-width by default (the design's primary actions span the footer). */
  fullWidth?: boolean;
  /**
   * Show a pending spinner and disable the button while a write/mutation runs.
   * Required by the offline-first UX rule: actions never allow double-submit and
   * always show progress (docs/ENGINEERING.md · PRD §13).
   */
  loading?: boolean;
};

/**
 * The design's button set. 52px min height comes from the global control rule
 * (index.css); radius, weight and size come from the Foundations spec:
 * radius 12px, weight 700, size 16px.
 */
export const Button = ({
  variant = 'primary',
  fullWidth = true,
  loading = false,
  className = '',
  type = 'button',
  children,
  disabled,
  ...props
}: Props) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`ui-button disabled:cursor-not-allowed disabled:opacity-50 ${
        fullWidth ? 'w-full' : ''
      } ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 aria-hidden className="h-5 w-5 flex-none motion-safe:animate-spin" />
      ) : null}
      {children}
    </button>
  );
};
