import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type Breadcrumb = {
  label: string;
  /** Omit on the last crumb: it is the current page. */
  to?: string;
};

type Props = {
  title: string;
  /** Where this page sits, outermost first. The last crumb is the current page. */
  breadcrumbs?: readonly Breadcrumb[];
  /** One line under the title: the facility, visit or time window the page is about. */
  description?: ReactNode;
  /** A written status beside the title, e.g. a Tag reading "Draft". */
  status?: ReactNode;
  /** The page's actions. Keep one primary action per decision. */
  actions?: ReactNode;
  className?: string;
};

const BreadcrumbTrail = ({ breadcrumbs }: { breadcrumbs: readonly Breadcrumb[] }) => {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="flex flex-wrap items-center gap-x-1.5 text-sm text-ink-muted">
        {breadcrumbs.map((crumb, index) => {
          const isLast = index === breadcrumbs.length - 1;

          return (
            <li key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
              {crumb.to && !isLast ? (
                <Link to={crumb.to} className="hover:text-ink hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current={isLast ? 'page' : undefined}>{crumb.label}</span>
              )}
              {isLast ? null : <span aria-hidden="true">/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

/**
 * The top of every page: where it is, what it is, its state, and what can be
 * done. Titles wrap rather than shrink; actions drop below the title on phones.
 */
export const PageHeader = ({
  title,
  breadcrumbs,
  description,
  status,
  actions,
  className = '',
}: Props) => {
  return (
    <header className={`mb-6 ${className}`}>
      {breadcrumbs?.length ? <BreadcrumbTrail breadcrumbs={breadcrumbs} /> : null}

      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="break-words text-page-title text-ink">{title}</h1>
            {status}
          </div>
          {description ? <div className="mt-1 text-sm text-ink-soft">{description}</div> : null}
        </div>

        {actions ? (
          <div className="flex flex-none flex-wrap items-center gap-2 md:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
};
