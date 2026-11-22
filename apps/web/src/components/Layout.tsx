import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import type { SessionDto } from '@snackoverflow/shared';
import { api, ApiError } from '../lib/api';
import { connectLive } from '../lib/live';
import { configureBackgroundChecks, flushSharedFile, forgetDevice, requestNotificationPermission } from '../lib/native';
import { startQueueSync, syncQueue, useQueuedCount } from '../lib/offlineQueue';
import { hasServer, isNative, serverUrl } from '../lib/platform';
import { useToast } from './Toast';
import { useInbox, useRecipes, useSession, useStock } from '../lib/queries';
import { Icon, type IconName } from './Icon';
import { LogFoodProvider, useLogFood } from './LogFood';
import { SETTINGS_PATHS } from './SettingsShell';
import { Spinner } from './ui';

const SessionCtx = createContext<SessionDto | null>(null);

/** The signed-in session. Only use inside the signed-in part of the app. */
export function useMe(): SessionDto {
  const s = useContext(SessionCtx);
  if (!s) throw new Error('useMe outside the signed-in app');
  return s;
}

const tabs: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Today', icon: 'home' },
  { to: '/stock', label: 'Stock', icon: 'box' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
  { to: '/shop', label: 'Shop', icon: 'cart' },
];

interface MenuLink {
  to: string;
  label: string;
  icon: IconName;
  badge?: string;
  /** Other paths that count as this page (Settings covers products, people…). */
  also?: string[];
}

function useMenuSections(): { title: string; links: MenuLink[] }[] {
  const recipes = useRecipes().data?.length;
  const portions = (useStock().data ?? []).filter((s) => s.isMeal).length;
  return [
    {
      title: 'Food',
      links: [
        { to: '/recipes', label: 'Recipes', icon: 'recipe', badge: recipes ? String(recipes) : undefined },
        { to: '/meals', label: 'Batch cooks & leftovers', icon: 'pot', badge: portions ? String(portions) : undefined },
        { to: '/receipts', label: 'Receipts', icon: 'receipt' },
      ],
    },
    {
      title: 'Insights',
      links: [
        { to: '/dashboard', label: 'Dashboard', icon: 'chart' },
        { to: '/waste', label: 'Waste report', icon: 'trash' },
      ],
    },
    {
      title: 'Household',
      links: [{ to: '/settings', label: 'Settings', icon: 'sliders', also: SETTINGS_PATHS }],
    },
  ];
}

export async function signOut(navigate: ReturnType<typeof useNavigate>, clear: () => void) {
  await api.post('/api/auth/logout').catch(() => {});
  await forgetDevice();
  clear();
  navigate('/login');
}

/** The bell: notifications inbox, with a dot when something is unread. */
export function BellButton() {
  const unread = useInbox().data?.unread ?? 0;
  return (
    <Link
      to="/inbox"
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      className="relative inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-card lg:size-8 lg:rounded-md"
    >
      <Icon name="bell" className="size-6 lg:size-[18px]" />
      {unread > 0 && <span aria-hidden className="absolute right-3.5 top-3.5 size-2.5 rounded-full bg-accent ring-2 ring-card lg:right-1.5 lg:top-1.5 lg:size-2" />}
    </Link>
  );
}

/** Scans saved while offline, waiting to be sent. */
function OfflineBanner() {
  const count = useQueuedCount();
  const toast = useToast();
  if (count === 0) return null;
  return (
    <div role="status" className="mt-4 flex items-center gap-3 rounded-lg border border-line bg-card-muted px-4 py-2">
      <p className="flex-1 text-[0.9375rem]">
        {count === 1 ? '1 change is' : `${count} changes are`} waiting to sync. They'll go as soon as you're back online.
      </p>
      <button
        type="button"
        className="min-h-11 font-semibold text-accent-text"
        onClick={() =>
          void syncQueue().then((r) =>
            toast.show(
              (r.synced || r.unknown.length ? `Synced ${r.synced} ${r.synced === 1 ? 'change' : 'changes'}.` : 'Still offline. Will try again soon.') +
                (r.unknown.length ? ` ${r.unknown.length} ${r.unknown.length === 1 ? "barcode wasn't" : "barcodes weren't"} recognised: scan again to name ${r.unknown.length === 1 ? 'it' : 'them'}.` : ''),
            ),
          )
        }
      >
        Sync now
      </button>
    </div>
  );
}

function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-strong font-semibold text-strong-ink ${small ? 'size-7 text-xs' : 'size-10'}`}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function Logo() {
  return (
    <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-[0.6875rem] font-bold text-accent-ink">
      S/O
    </span>
  );
}

function MenuDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const me = useMe();
  const sections = useMenuSections();
  const main = useMainLinks();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const location = useLocation();
  useEffect(onClose, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <nav className="animate-slide-up absolute inset-y-0 left-0 flex w-[80%] max-w-sm flex-col overflow-y-auto rounded-r-3xl bg-card p-5 pt-[max(1.25rem,var(--safe-top))]">
        <div className="mb-5 flex items-center gap-3">
          <Logo />
          <span className="flex-1 font-display text-xl font-bold">Snack Overflow</span>
          <button type="button" aria-label="Close menu" onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-card-muted">
            <Icon name="close" className="size-5" />
          </button>
        </div>
        <Link to="/profile" className="mb-4 flex items-center gap-3 rounded-lg bg-card-muted p-3">
          <Avatar name={me.user.name} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{me.user.name}</span>
            <span className="block truncate text-sm text-muted">
              {me.user.role === 'admin' ? 'Admin' : 'Member'} · {me.household.name}
            </span>
          </span>
        </Link>
        {/* Like the desktop sidebar: Scan and the main pages first (the bottom bar has them too). */}
        <Link to="/scan" className="mb-2 flex min-h-12 items-center justify-center gap-2 rounded-lg bg-accent font-semibold text-accent-ink">
          <Icon name="scan" className="size-5" /> Scan items
        </Link>
        <div className="mb-3">
          {main.map((l) => (
            <Link key={l.to} to={l.to} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-[1.0625rem] hover:bg-card-muted">
              <Icon name={l.icon} className="size-5 text-muted" />
              <span className="flex-1">{l.label}</span>
              {l.badge && <span className="text-sm font-semibold text-muted">{l.badge}</span>}
            </Link>
          ))}
        </div>
        {sections.map((s) => (
          <div key={s.title} className="mb-3">
            <p className="px-2 py-2 text-xs font-semibold uppercase tracking-wider text-muted">{s.title}</p>
            {s.links.map((l) => (
              <Link key={l.to} to={l.to} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-[1.0625rem] hover:bg-card-muted">
                <Icon name={l.icon} className="size-5 text-muted" />
                <span className="flex-1">{l.label}</span>
                {l.badge && <span className="text-sm font-semibold text-muted">{l.badge}</span>}
              </Link>
            ))}
          </div>
        ))}
        <button
          type="button"
          onClick={() => void signOut(navigate, () => qc.clear())}
          className="mt-auto flex min-h-12 items-center px-2 text-left text-[1.0625rem] font-semibold text-danger"
        >
          Sign out
        </button>
      </nav>
    </div>
  );
}

const SIDEBAR_KEY = 'so-sidebar';

/** Collapsed or expanded: remembered per device; collapsed by default on narrower desktops. */
function useSidebarCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_KEY);
      if (saved) return saved === 'collapsed';
    } catch {
      // No storage: use the default.
    }
    return window.innerWidth < 1280;
  });
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'expanded');
    } catch {
      // Not remembered, still toggles.
    }
  }, [collapsed]);
  // "[" toggles it, unless someone is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '[' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      setCollapsed((c) => !c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return [collapsed, () => setCollapsed((c) => !c)];
}

/** A sidebar link: icon and label. Collapsed, just the icon, with the label as a tooltip. */
function SideLink({ to, label, icon, badge, collapsed, end, also }: MenuLink & { collapsed: boolean; end?: boolean }) {
  const { pathname } = useLocation();
  const alsoActive = also?.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ?? false;
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive: exact }) => {
        const isActive = exact || alsoActive;
        return `group relative flex h-8 shrink-0 items-center gap-2.5 rounded-md text-sm ${collapsed ? 'justify-center' : 'px-2.5'} ${
          isActive ? 'bg-accent-soft font-semibold text-accent-text' : 'text-ink hover:bg-card-muted'
        }`;
      }}
    >
      <Icon name={icon} className="size-[18px] shrink-0" />
      <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{label}</span>
      {!collapsed && badge && <span className="text-xs font-normal text-muted">{badge}</span>}
      {collapsed && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-strong px-2 py-1 text-xs font-medium text-strong-ink shadow-lg group-hover:block group-focus-visible:block"
        >
          {label}
          {badge ? ` · ${badge}` : ''}
        </span>
      )}
    </NavLink>
  );
}

/** The main pages: the top of the sidebar, and of the phone's menu (as well as the bottom bar). */
function useMainLinks(): MenuLink[] {
  const stockCount = useStock().data?.length;
  return [
    { to: '/', label: 'Today', icon: 'home' },
    { to: '/stock', label: 'Stock', icon: 'box', badge: stockCount !== undefined ? String(stockCount) : undefined },
    { to: '/calendar', label: 'Calendar', icon: 'calendar', also: ['/plan'] },
    { to: '/shop', label: 'Shopping list', icon: 'cart' },
  ];
}

/** A new page starts at the top (the window keeps its scroll otherwise). Opening a panel (?open=) doesn't count. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Sidebar() {
  const me = useMe();
  const logFood = useLogFood();
  const sections = useMenuSections();
  const [collapsed, toggle] = useSidebarCollapsed();
  const main = useMainLinks();
  return (
    <aside
      aria-label="Main"
      className={`sticky top-0 z-20 hidden h-screen shrink-0 flex-col border-r border-line bg-card transition-[width] duration-150 lg:flex ${collapsed ? 'w-14' : 'w-64'}`}
    >
      <div className={`flex h-14 shrink-0 items-center gap-2.5 ${collapsed ? 'justify-center' : 'pl-3 pr-2'}`}>
        {collapsed ? (
          <button type="button" onClick={toggle} aria-label="Expand sidebar" title="Expand sidebar ( [ )" className="group rounded-lg">
            <span className="group-hover:hidden group-focus-visible:hidden">
              <Logo />
            </span>
            <span className="hidden size-8 items-center justify-center rounded-md bg-card-muted group-hover:inline-flex group-focus-visible:inline-flex">
              <Icon name="sidebar" className="size-[18px]" />
            </span>
          </button>
        ) : (
          <>
            <Logo />
            <span className="min-w-0 flex-1 truncate font-display text-[0.9375rem] font-bold">Snack Overflow</span>
            <button
              type="button"
              onClick={toggle}
              aria-label="Collapse sidebar"
              title="Collapse sidebar ( [ )"
              className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-card-muted hover:text-ink"
            >
              <Icon name="sidebar" className="size-[18px]" />
            </button>
          </>
        )}
      </div>
      <nav aria-label="Pages" className={`flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pb-3 ${collapsed ? 'items-stretch px-2' : 'px-3'}`}>
        <div className={`mb-3 flex shrink-0 gap-1.5 ${collapsed ? 'flex-col' : ''}`}>
          <button
            type="button"
            onClick={() => logFood.openLog()}
            aria-label="Log food"
            title={collapsed ? 'Log food' : undefined}
            className="inline-flex h-8 flex-1 items-center justify-center gap-2 rounded-md bg-accent text-sm font-semibold text-accent-ink hover:brightness-110"
          >
            <Icon name="spoon" className="size-[18px]" />
            {!collapsed && 'Log food'}
          </button>
          <button
            type="button"
            onClick={() => logFood.openChooser()}
            aria-label="Add: log food, scan shopping or plan a meal"
            title="Log food, scan shopping, add by hand or plan a meal"
            className="inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-line bg-card text-ink hover:bg-card-muted"
          >
            <Icon name="plus" className="size-[18px]" />
          </button>
        </div>
        {main.map((l) => (
          <SideLink key={l.to} {...l} collapsed={collapsed} end={l.to === '/'} />
        ))}
        {sections.map((s) => (
          <div key={s.title} className="mt-3 flex flex-col gap-0.5">
            {collapsed ? (
              <hr className="mx-1 mb-2 border-line" />
            ) : (
              <p className="px-2.5 pb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted">{s.title}</p>
            )}
            {s.links.map((l) => (
              <SideLink key={l.to} {...l} badge={l.badge} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>
      <Link
        to="/profile"
        aria-label={collapsed ? `Your profile: ${me.user.name}` : undefined}
        className={`flex shrink-0 items-center gap-2.5 border-t border-line hover:bg-card-muted ${collapsed ? 'justify-center py-3' : 'px-3 py-2.5'}`}
      >
        <Avatar name={me.user.name} small />
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{me.user.name}</span>
            <span className="block truncate text-xs text-muted">
              {me.user.role === 'admin' ? 'Admin' : 'Member'} · {me.household.name}
            </span>
          </span>
        )}
      </Link>
    </aside>
  );
}

function BottomBar() {
  const logFood = useLogFood();
  const item = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.8125rem]';
  const cls = ({ isActive }: { isActive: boolean }) => `${item} ${isActive ? 'font-semibold text-ink' : 'text-muted'}`;
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card lg:hidden">
      <div className="mx-auto flex max-w-xl items-end px-2">
        {tabs.slice(0, 2).map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={cls}>
            <Icon name={t.icon} />
            {t.label}
          </NavLink>
        ))}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={() => logFood.openChooser()}
            aria-label="Add: log food, scan shopping or plan a meal"
            className="-mt-8 inline-flex size-16 items-center justify-center rounded-full bg-accent text-accent-ink shadow-[0_8px_24px_-6px_var(--accent)]"
          >
            <Icon name="plus" className="size-8" strokeWidth={2.4} />
          </button>
        </div>
        {tabs.slice(2).map((t) => (
          <NavLink key={t.to} to={t.to} className={cls}>
            <Icon name={t.icon} />
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

const MenuCtx = createContext<() => void>(() => {});
/** The menu button shown at the top left of main screens on phones. */
export function MenuButton() {
  const open = useContext(MenuCtx);
  return (
    <button
      type="button"
      aria-label="Open menu"
      onClick={open}
      className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-card lg:hidden"
    >
      <Icon name="menu" />
    </button>
  );
}

export function BackButton({ to }: { to?: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (to ? navigate(to) : navigate(-1))}
      className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-line bg-card lg:size-8 lg:rounded-md"
    >
      <Icon name="chevronLeft" className="size-6 lg:size-[18px]" />
    </button>
  );
}

/** Signed-in app: loads the session, keeps live updates connected, and lays out navigation. */
export function AppShell({ bare = false }: { bare?: boolean }) {
  const serverSet = hasServer();
  const session = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const signedIn = Boolean(session.data);
  useEffect(() => (signedIn ? connectLive(qc) : undefined), [signedIn, qc]);
  useEffect(
    () =>
      signedIn
        ? startQueueSync((r) => {
            void qc.invalidateQueries({ queryKey: ['stock'] });
            const unknown = r.unknown.length
              ? ` ${r.unknown.length === 1 ? `Barcode ${r.unknown[0]} wasn't` : `${r.unknown.length} barcodes weren't`} recognised, so ${r.unknown.length === 1 ? "it wasn't" : "they weren't"} added: scan ${r.unknown.length === 1 ? 'it' : 'them'} again to say what ${r.unknown.length === 1 ? 'it is' : 'they are'}.`
              : '';
            toast.show(`Synced ${r.synced} ${r.synced === 1 ? 'change' : 'changes'} made offline.${r.dropped ? ` ${r.dropped} couldn't be added.` : ''}${unknown}`);
          })
        : undefined,
    [signedIn, qc, toast],
  );
  const navigateTo = useNavigate();
  useEffect(() => {
    if (!signedIn || !isNative()) return;
    void requestNotificationPermission().then(configureBackgroundChecks);
    // A receipt shared into the app before signing in.
    flushSharedFile(navigateTo, (msg) => toast.show(msg, { tone: 'error' }));
  }, [signedIn, navigateTo, toast]);

  if (!serverSet) return <Navigate to="/connect" replace />;
  if (session.isPending) return <Spinner />;
  if (session.error) {
    if (session.error instanceof ApiError && session.error.status === 401) {
      if (isNative()) void forgetDevice();
      return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
    }
    if (session.error instanceof ApiError && session.error.status === 0 && isNative()) {
      return (
        <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6 text-center">
          <h1 className="text-2xl font-bold">Can't reach your server</h1>
          <p className="text-muted">
            Snack Overflow didn't answer at <span className="break-all font-semibold text-ink">{serverUrl()}</span>. Check this phone is online and on the right network, or change the address.
          </p>
          <button
            type="button"
            disabled={session.isFetching}
            onClick={() => void session.refetch()}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 font-semibold text-accent-ink disabled:opacity-60"
          >
            {session.isFetching ? 'Trying…' : 'Try again'}
          </button>
          <Link to="/connect" className="inline-flex min-h-11 items-center justify-center font-semibold text-accent-text">
            Change the server address
          </Link>
        </div>
      );
    }
    return <p className="p-6 text-center">{session.error.message}</p>;
  }
  return (
    <SessionCtx.Provider value={session.data}>
      <LogFoodProvider>
      <MenuCtx.Provider value={() => setMenuOpen(true)}>
        {bare ? (
          <Outlet />
        ) : (
          <div className="flex min-h-screen">
            <ScrollToTop />
            {/* The phone's status bar sits over the page in the Android app: keep the list from showing through it. */}
            <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-bg" />
            <Sidebar />
            <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pb-[calc(8rem+var(--safe-bottom))] pt-[var(--safe-top)] sm:px-6 lg:max-w-none lg:px-6 lg:pb-10">
              <OfflineBanner />
              <Outlet />
            </main>
            <BottomBar />
            <MenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
          </div>
        )}
      </MenuCtx.Provider>
      </LogFoodProvider>
    </SessionCtx.Provider>
  );
}
