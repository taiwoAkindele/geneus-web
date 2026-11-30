import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';

type Variant =
  | 'primary' // filled teal — the one primary action of a decision
  | 'secondary' // light teal fill
  | 'outlined' // white, neutral border, dark text — the other choices
  | 'ghost' // dark text only — low-emphasis actions
  | 'danger' // soft red fill (e.g. "Remove staff")
  | 'danger-outline'; // red border (e.g. "End shift now")

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-white hover:bg-brand-hover active:bg-brand-dark',
  secondary: 'bg-brand-tint text-brand hover:bg-brand-wash active:bg-surface-high',
  outlined:
    'border border-outline-hair bg-surface-raised text-ink hover:bg-surface-muted active:bg-surface-container',
  ghost: 'text-ink hover:bg-surface-container active:bg-surface-high',
  danger: 'bg-danger-bg text-danger-strong hover:brightness-95 active:brightness-90',
  'danger-outline': 'border border-danger text-danger hover:bg-danger-bg active:bg-danger-bg',
};

/**
 * Disabled is written as its own grey look, not a faded variant, so it never
 * reads as active. A text-only button stays text-only, as the foundations show.
 */
const DISABLED_FILL = 'cursor-not-allowed bg-surface-container text-ink-muted';
const DISABLED_TEXT = 'cursor-not-allowed text-ink-muted';

const disabledLook = (variant: Variant) => (variant === 'ghost' ? DISABLED_TEXT : DISABLED_FILL);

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
 * The design's button set. Height comes from the global control rule
 * (index.css); radius and type from `.ui-button`. A loading button keeps its
 * variant's look so the person can see which action is running.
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
  const look = disabled && !loading ? disabledLook(variant) : VARIANTS[variant];

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`ui-button ${loading ? 'cursor-progress' : ''} ${
        fullWidth ? 'w-full' : ''
      } ${look} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 aria-hidden className="h-5 w-5 flex-none motion-safe:animate-spin" />
      ) : null}
      {children}
    </button>
  );
};
