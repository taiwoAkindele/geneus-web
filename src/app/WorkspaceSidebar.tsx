import { Link, useLocation } from 'react-router-dom';
import { useAuthorizationContext, useSession } from '@/session';
import { Avatar, Icon } from '@/ui';
import { useWorkspace } from './useWorkspace';
import { SidebarSyncStatus } from './SidebarSyncStatus';
import { activeWorkspaceLink, rememberWorkspace, type Workspace } from './workspaces';

const linkClass =
  'flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium leading-snug text-ink-soft hover:bg-surface hover:text-ink focus-visible:outline-offset-[-2px] aria-[current=page]:bg-brand-wash aria-[current=page]:font-semibold aria-[current=page]:text-brand';

/** The page to mark as current inside the module you are working in. */
const activePage = (workspace: Workspace | undefined, pathname: string, search: string) => {
  if (!workspace) {
    return undefined;
  }

  const active = activeWorkspaceLink(workspace, pathname, search);

  if (active || !['/patients/profile', '/encounters/record'].includes(pathname)) {
    return active;
  }

  // Patient details and consultations belong to the directory in the current workspace.
  return workspace.links.find(({ key }) => key === 'patients' || key === 'clinical-patients')?.key;
};

type ModuleSectionProps = {
  workspace: Workspace;
  /** Only set for the module you are in, so a shared page is marked once. */
  activeKey: string | undefined;
};

const ModuleSection = ({ workspace, activeKey }: ModuleSectionProps) => {
  const { facilityId, userId } = useAuthorizationContext();

  return (
    <section aria-labelledby={`sidebar-${workspace.id}`}>
      <h2
        id={`sidebar-${workspace.id}`}
        className="mb-1.5 px-2.5 text-xs font-medium text-ink-muted"
      >
        {workspace.label}
      </h2>
      <ul className="space-y-0.5">
        {workspace.links.map(({ key, label, to, icon }) => (
          <li key={key}>
            <Link
              to={to}
              aria-current={key === activeKey ? 'page' : undefined}
              onClick={() => rememberWorkspace(facilityId, userId, workspace.id)}
              className={linkClass}
            >
              <Icon name={icon} className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

type Props = {
  /** Opens the account menu: profile, facility, appearance, password, sign out. */
  onAccount: () => void;
};

/**
 * One structure for everyone: Home, then every module this person's
 * permissions allow, each named for its area of the hospital and listing its
 * pages. Nothing is folded away; the list scrolls when it is long.
 */
export const WorkspaceSidebar = ({ onAccount }: Props) => {
  const { pathname, search } = useLocation();
  const { user } = useSession();
  const { available, current } = useWorkspace();

  const currentWorkspace =
    current ?? available.find((workspace) => activeWorkspaceLink(workspace, pathname, search));

  const active = activePage(currentWorkspace, pathname, search);

  return (
    <aside className="sticky top-0 hidden h-[100dvh] w-56 flex-none flex-col border-r border-outline-soft bg-surface-raised md:flex">
      <Link
        to="/home"
        aria-label="Geneus Health home"
        className="flex min-h-[var(--app-header-h)] flex-none items-center gap-2.5 px-4 pt-[env(safe-area-inset-top)] text-ink focus-visible:outline-offset-[-4px]"
      >
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white">
          <Icon name="plus" className="h-5 w-5" />
        </span>
        <span>
          <span className="block text-lg font-semibold leading-tight tracking-tight">geneus</span>
          <span className="block text-[10px] font-medium uppercase leading-tight text-ink-muted">
            Health
          </span>
        </span>
      </Link>

      <nav
        aria-label="Modules"
        className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4 [scrollbar-width:thin]"
      >
        <Link
          to="/home"
          aria-current={pathname === '/home' ? 'page' : undefined}
          className={linkClass}
        >
          <Icon name="home" className="h-4 w-4 shrink-0" />
          <span>Home</span>
        </Link>

        {available.map((workspace) => (
          <ModuleSection
            key={workspace.id}
            workspace={workspace}
            activeKey={workspace.id === currentWorkspace?.id ? active : undefined}
          />
        ))}
      </nav>

      <div className="flex-none space-y-2 border-t border-outline-soft p-3">
        <SidebarSyncStatus />
        <button
          type="button"
          onClick={onAccount}
          aria-haspopup="dialog"
          aria-label={`${user.name}, account menu`}
          className="flex min-h-12 w-full items-center gap-2.5 rounded-lg bg-surface p-2.5 text-left text-ink hover:bg-brand-wash"
        >
          <Avatar size="sm" tone="green" className="h-8 w-8">
            {user.initials}
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-xs capitalize text-ink-muted">
              {user.role.replace(/_/g, ' ')}
            </span>
          </span>
          <Icon name="more" className="h-4 w-4 text-ink-muted" />
        </button>
      </div>
    </aside>
  );
};
