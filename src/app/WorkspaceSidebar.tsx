import { Link, useLocation } from 'react-router-dom';
import { useAuthorizationContext, useSession } from '@/session';
import { Avatar, Icon } from '@/ui';
import { useWorkspace } from './useWorkspace';
import {
  activeWorkspaceLink,
  moduleStart,
  rememberWorkspace,
  type Workspace,
  type WorkspaceId,
  type WorkspaceLink,
} from './workspaces';

type SidebarLink = Pick<WorkspaceLink, 'key' | 'label' | 'to' | 'icon'> & {
  workspaceId?: WorkspaceId;
};

type SidebarSection = {
  title: string;
  links: readonly SidebarLink[];
};

type AdministrationSection = {
  title: string;
  shortcuts: readonly { key: string; label?: string; search?: string }[];
};

const homeLink: SidebarLink = { key: 'home', label: 'Home', to: '/home', icon: 'home' };

const administrationSections: readonly AdministrationSection[] = [
  {
    title: 'Run hospital',
    shortcuts: [
      { key: 'home' },
      { key: 'staff', label: 'People & access' },
      { key: 'settings-scheduling', label: 'Roster & coverage' },
      { key: 'settings-facility', label: 'Services & spaces', search: '?view=services' },
    ],
  },
  {
    title: 'Manage revenue',
    shortcuts: [
      { key: 'accounts' },
      { key: 'prices', label: 'Price catalogue' },
      { key: 'insurance' },
    ],
  },
  {
    title: 'Control operations',
    shortcuts: [
      { key: 'laboratory' },
      { key: 'pharmacy' },
      { key: 'admissions' },
      { key: 'stock' },
      { key: 'monthly' },
    ],
  },
  {
    title: 'Organisation',
    shortcuts: [
      { key: 'settings-organization', label: 'Facilities' },
      { key: 'devices' },
      { key: 'settings-account' },
    ],
  },
];

const workspacePages = (workspace: Workspace): SidebarLink[] =>
  workspace.links.map((link) => ({ ...link, workspaceId: workspace.id }));

const workspaceEntry = (workspace: Workspace): SidebarLink => ({
  key: `workspace-${workspace.id}`,
  label: workspace.label,
  to: moduleStart(workspace),
  icon: workspace.icon,
  workspaceId: workspace.id,
});

const administrativeNavigation = (
  available: readonly Workspace[],
  current: Workspace | undefined,
): SidebarSection[] => {
  const allowed = new Map(
    [homeLink, ...available.flatMap(workspacePages)].map((link) => [link.key, link]),
  );
  const sections = administrationSections.map(({ title, shortcuts }) => ({
    title,
    links: shortcuts.flatMap(({ key, label, search }) => {
      const link = allowed.get(key);

      return link ? [{ ...link, label: label ?? link.label, to: link.to + (search ?? '') }] : [];
    }),
  }));

  const shortcutKeys = new Set(sections.flatMap(({ links }) => links.map(({ key }) => key)));

  if (current) {
    sections.push({
      title: current.label,
      links: workspacePages(current).filter(({ key }) => !shortcutKeys.has(key)),
    });
  }

  sections.push({
    title: 'Workspaces',
    links: available
      .filter(
        (workspace) =>
          workspace.id !== current?.id && !workspace.links.some(({ key }) => shortcutKeys.has(key)),
      )
      .map(workspaceEntry),
  });

  return sections;
};

const dailyNavigation = (
  available: readonly Workspace[],
  workspace: Workspace | undefined,
): SidebarSection[] => {
  if (!workspace) {
    return [{ title: 'Workspace', links: [homeLink] }];
  }

  return [
    { title: `${workspace.label} workspace`, links: [homeLink, ...workspacePages(workspace)] },
    {
      title: 'Workspaces',
      links: available.filter(({ id }) => id !== workspace.id).map(workspaceEntry),
    },
  ];
};

const activePage = (workspace: Workspace | undefined, pathname: string, search: string) => {
  if (pathname === '/home') {
    return homeLink.key;
  }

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

export const WorkspaceSidebar = () => {
  const { pathname, search } = useLocation();
  const { user } = useSession();
  const { facilityId, userId, role } = useAuthorizationContext();
  const { available, current, resume } = useWorkspace();
  const currentWorkspace =
    current ?? available.find((workspace) => activeWorkspaceLink(workspace, pathname, search));
  const sections =
    role === 'facility_admin'
      ? administrativeNavigation(available, currentWorkspace)
      : dailyNavigation(available, currentWorkspace ?? resume ?? available[0]);
  const active = activePage(currentWorkspace, pathname, search);

  return (
    <aside className="sticky top-0 hidden h-[100dvh] w-52 flex-none flex-col border-r border-outline-soft bg-surface-raised lg:flex xl:w-56">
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
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 [scrollbar-width:thin]"
      >
        {sections
          .filter(({ links }) => links.length > 0)
          .map(({ title, links }) => (
            <section key={title} aria-label={title}>
              <h2 className="mb-1.5 px-2.5 text-xs font-medium text-ink-muted">{title}</h2>
              <ul className="space-y-0.5">
                {links.map(({ key, label, to, icon, workspaceId }) => (
                  <li key={key}>
                    <Link
                      to={to}
                      aria-current={key === active ? 'page' : undefined}
                      onClick={() => {
                        if (workspaceId) {
                          rememberWorkspace(facilityId, userId, workspaceId);
                        }
                      }}
                      className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium leading-snug text-ink-soft hover:bg-surface hover:text-ink focus-visible:outline-offset-[-2px] aria-[current=page]:bg-brand-wash aria-[current=page]:font-semibold aria-[current=page]:text-brand"
                    >
                      <Icon name={icon} className="h-4 w-4 shrink-0" />
                      <span>{label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </nav>
      <div className="flex-none border-t border-outline-soft p-3">
        <Link
          to="/profile"
          aria-current={pathname === '/profile' ? 'page' : undefined}
          className="flex min-h-12 items-center gap-2.5 rounded-lg bg-surface p-2.5 text-ink hover:bg-brand-wash aria-[current=page]:bg-brand-wash"
        >
          <Avatar size="sm" tone="green" className="h-8 w-8">
            {user.initials}
          </Avatar>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-xs capitalize text-ink-muted">
              {user.role.replaceAll('_', ' ')}
            </span>
          </span>
        </Link>
      </div>
    </aside>
  );
};
