import type { ReactNode } from 'react';

type Props = {
  /** Left side: what has happened to the person's work, e.g. a SaveStatus. */
  note?: ReactNode;
  /** Right side: the actions, primary last. */
  children: ReactNode;
  className?: string;
};

/**
 * The bar at the foot of a task: the save state on the left and the decision
 * on the right. It stays in view while the page scrolls, and on phones it sits
 * above the bottom navigation (`--app-dock-h`, published by the app shell).
 */
export const ActionBar = ({ note, children, className = '' }: Props) => {
  return (
    <div
      className={`sticky bottom-[var(--app-dock-h,0px)] z-20 mt-6 flex flex-col gap-3 rounded-card border border-outline-soft bg-surface-raised p-3 shadow-card sm:flex-row sm:items-center sm:justify-between md:px-5 ${className}`}
    >
      {note ? <div className="min-w-0 text-sm text-ink-soft">{note}</div> : <span />}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">{children}</div>
    </div>
  );
};
