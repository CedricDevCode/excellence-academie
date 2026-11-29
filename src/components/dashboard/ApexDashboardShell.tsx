import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  cloneElement,
  isValidElement,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import CustomizePanel from './CustomizePanel';
import MobileBottomNav from './MobileBottomNav';
import OptimizedImage from '../ui/OptimizedImage';

export type DashboardNavItem = {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string;
};

export type DashboardNavGroup = {
  category: string;
  items: DashboardNavItem[];
};

type Props = {
  title: string;
  subtitle?: string;
  brand?: string;
  section?: string;
  user: any;
  navGroups: DashboardNavGroup[];
  activeId: string;
  onSelect: (id: string) => void;
  notifications?: any[];
  unreadCount?: number;
  onMarkAllRead?: () => void;
  onMarkRead?: (id: string) => void;
  onOpenNotifications?: () => void;
  onProfile?: () => void;
  onLogout: () => void;
  primaryAction?: { label: string; onClick: () => void; icon?: ReactNode };
  extraNav?: ReactNode;
  welcome?: ReactNode;
  children: ReactNode;
};

function initialsOf(name?: string) {
  return (name || 'A')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
}

function BrandLogo({ src, className = '' }: { src: string; className?: string }) {
  return <OptimizedImage src={src} alt="Excellence Académie" className={`h-full w-full rounded-lg object-cover ${className}`} />;
}

const renderNavIcon = (icon: ReactNode, active: boolean) => {
  const base = 'h-[18px] w-[18px] shrink-0 transition-colors';
  const color = active
    ? 'text-sidebar-primary'
    : 'text-sidebar-foreground/60 group-hover:text-sidebar-foreground/80';
  if (isValidElement(icon)) {
    return cloneElement(icon as any, {
      className: `${base} ${color} ${(icon as any).props.className ?? ''}`,
    });
  }
  return <span className={`shrink-0 ${base} ${color}`}>{icon}</span>;
};

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window === 'undefined' ? true : window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const handler = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(query.matches);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, []);

  return isDesktop;
}

export default function ApexDashboardShell({
  title,
  subtitle,
  brand = 'Excellence Académie',
  section = 'Administration',
  user,
  navGroups,
  activeId,
  onSelect,
  notifications = [],
  unreadCount = 0,
  onMarkAllRead,
  onMarkRead,
  onOpenNotifications,
  onProfile,
  onLogout,
  primaryAction,
  extraNav,
  welcome,
  children,
}: Props) {
  const prefs = usePreferences();
  const isDesktop = useIsDesktop();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<string[]>(() => navGroups.map((group) => group.category));
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const narrow = prefs.sidebarCollapsed || prefs.layout === 'sidebar-mini' || prefs.layout === 'sidebar-compact';
  const hideSidebar = prefs.layout === 'topnav' || prefs.layout === 'topnav-hybrid';
  const activeGroup = navGroups.find((group) => group.items.some((item) => item.id === activeId))?.category;

  const allItems = useMemo(() => navGroups.flatMap((group) => group.items), [navGroups]);

  const sidebarWidth = hideSidebar
    ? 0
    : narrow
    ? 68
    : 256;
  const contentOffset = isDesktop ? sidebarWidth : 0;
  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return allItems.slice(0, 8);
    return allItems.filter((item) => item.label.toLowerCase().includes(query)).slice(0, 8);
  }, [allItems, searchQuery]);

  useEffect(() => {
    const group = navGroups.find((item) => item.items.some((navItem) => navItem.id === activeId));
    if (!group) return;
    setOpenGroups((prev) => (prev.includes(group.category) ? prev : [...prev, group.category]));
  }, [activeId, navGroups]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const select = (id: string) => {
    onSelect(id);
    setMobileOpen(false);
    setSearchOpen(false);
  };

  const sidebar = (
    <aside
      data-slot="app-sidebar"
      className={`app-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-300 ease-in-out lg:flex ${
        hideSidebar ? 'lg:hidden' : ''
      } ${narrow ? 'w-[68px]' : 'w-64'}`}
    >
      <div className={`flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border ${narrow ? 'justify-center px-2' : 'px-4'}`}>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
          <BrandLogo src={prefs.siteLogo} />
        </div>
        {!narrow && (
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-bold tracking-tight text-sidebar-foreground">{brand}</span>
            <span className="truncate text-[10px] font-medium uppercase tracking-widest text-sidebar-foreground/60">{section}</span>
          </div>
        )}
      </div>

      <nav aria-label="Navigation principale" className="scrollbar-fade flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => {
          const isOpen = openGroups.includes(group.category) || narrow;
          return (
            <div key={group.category} className="space-y-0.5">
              {!narrow && (
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((prev) =>
                      prev.includes(group.category)
                        ? prev.filter((item) => item !== group.category)
                        : [...prev, group.category],
                    )
                  }
                  className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/60 transition-colors hover:text-sidebar-foreground/80"
                >
                  <span className="flex-1 text-start">{group.category}</span>
                  <span className="shrink-0 transition-transform duration-200">
                    {isOpen ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                  </span>
                </button>
              )}
              <div className={`grid transition-all duration-200 ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                  <div className="mt-1 space-y-0.5">
                    {group.items.map((item) => {
                  const isActive = activeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => select(item.id)}
                      title={narrow ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200 ${
                        narrow ? 'justify-center p-2.5' : ''
                      } ${
                        isActive
                          ? 'bg-sidebar-accent text-sidebar-primary'
                          : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                      }`}
                    >
                      {renderNavIcon(item.icon, isActive)}
                      {!narrow && <span data-slot="nav-label" className="flex-1 truncate text-start">{item.label}</span>}
                      {!narrow && item.badge && (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sidebar-primary/15 px-1.5 text-[10px] font-semibold text-sidebar-primary">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        {extraNav && <div className="border-t border-sidebar-border pt-3">{extraNav}</div>}
      </nav>

      <div className="shrink-0 border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onProfile}
            className={`flex flex-1 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-sidebar-accent/50 ${narrow ? 'justify-center' : ''}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sidebar-primary/80 to-sidebar-primary text-[11px] font-bold text-sidebar-primary-foreground">
              {initialsOf(user?.name)}
            </span>
            {!narrow && (
              <span data-slot="nav-label" className="flex min-w-0 flex-1 flex-col text-start">
                <span className="truncate text-sm font-medium text-sidebar-foreground">{user?.name || 'Administrateur'}</span>
                <span className="truncate text-[11px] text-sidebar-foreground/60">{user?.role || 'Admin'}</span>
              </span>
            )}
          </button>
          {!narrow && (
            <button
              type="button"
              onClick={onLogout}
              aria-label="Déconnexion"
              className="rounded-md p-1.5 text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {!hideSidebar && (
        <button
          type="button"
          onClick={() => prefs.setSidebarCollapsed(!prefs.sidebarCollapsed)}
          aria-label={prefs.sidebarCollapsed ? 'Agrandir le menu' : 'Réduire le menu'}
          className="absolute ltr:-right-3 rtl:-left-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-all hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {prefs.sidebarCollapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </button>
      )}
    </aside>
  );

  return (
    <div
      data-slot="app-shell"
      data-dashboard
      data-color-preset={prefs.color}
      data-theme={prefs.resolvedTheme}
      className={`min-h-screen flex bg-background text-foreground ${prefs.resolvedTheme === 'dark' ? 'dark' : ''} ${
        prefs.density === 'comfortable' ? 'density-comfortable' : prefs.density === 'compact' ? 'density-compact' : prefs.density === 'spacious' ? 'density-spacious' : ''
      } layout-${prefs.layout} container-${prefs.container} ${prefs.sidebarCollapsed ? 'sidebar-collapsed' : ''} dir-ltr`}
    >
      {sidebar}

      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} />}
      <aside
        aria-label="Navigation mobile"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
        className={`fixed ltr:left-0 rtl:right-0 top-0 z-50 flex h-screen w-[260px] flex-col bg-sidebar text-sidebar-foreground transition-transform duration-300 ease-in-out lg:hidden ${
          mobileOpen ? 'translate-x-0' : 'ltr:-translate-x-full rtl:translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <BrandLogo src={prefs.siteLogo} />
            </div>
            <div className="flex flex-col">
              <span className="truncate text-sm font-bold">{brand}</span>
              <span className="text-[10px] uppercase tracking-widest text-sidebar-foreground/60">{section}</span>
            </div>
          </div>
          <button type="button" onClick={() => setMobileOpen(false)} aria-label="Fermer le menu" className="rounded-md p-1.5 text-sidebar-foreground/60 hover:bg-sidebar-accent">
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
          {navGroups.map((group) => (
            <div key={group.category} className="space-y-0.5">
              <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/60">{group.category}</p>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => select(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                    activeId === item.id ? 'bg-sidebar-accent text-sidebar-primary' : 'text-sidebar-foreground/70'
                  }`}
                >
                  {item.icon}
                  <span className="flex-1 text-start">{item.label}</span>
                </button>
              ))}
            </div>
          ))}
          {extraNav && <div className="border-t border-sidebar-border pt-3">{extraNav}</div>}
        </nav>
      </aside>

      <div data-slot="app-content" className="flex min-w-0 flex-1 flex-col transition-[margin] duration-300" style={{ marginLeft: contentOffset ? `${contentOffset}px` : 0 }}>
        <div data-slot="app-header" className="sticky top-0 z-30">
          <header className="flex h-16 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-xl sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Ouvrir le menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div ref={searchRef} className="relative hidden sm:flex">
                <button
                  type="button"
                  onClick={() => setSearchOpen((value) => !value)}
                  className="relative flex h-9 w-72 items-center rounded-lg border border-input bg-muted/40 ps-9 pe-4 text-start text-sm text-muted-foreground transition-colors hover:bg-muted/60"
                >
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                  Rechercher...
                </button>
                <AnimatePresence>
                  {searchOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="absolute left-0 top-11 w-80 overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
                    >
                      <div className="border-b border-border p-2">
                        <input
                          autoFocus
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                          placeholder="Rechercher une page..."
                          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                      <div className="max-h-72 overflow-y-auto p-1">
                        {searchResults.length === 0 && <p className="px-3 py-6 text-center text-xs text-muted-foreground">Aucun résultat</p>}
                        {searchResults.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => select(item.id)}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm text-foreground hover:bg-accent"
                          >
                            {item.icon}
                            <span className="flex-1">{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {primaryAction && (
                <button
                  type="button"
                  onClick={primaryAction.onClick}
                  className="hidden h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:inline-flex"
                >
                  {primaryAction.icon}
                  {primaryAction.label}
                </button>
              )}
              <div className="mx-1 hidden h-6 w-px bg-border sm:block" />
              <button
                type="button"
                onClick={prefs.toggleTheme}
                aria-label="Basculer le thème"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {prefs.resolvedTheme === 'dark' ? (
                  <Sun className="hidden h-4 w-4 dark:block" />
                ) : (
                  <Moon className="h-4 w-4 dark:hidden" />
                )}
              </button>
              <button
                type="button"
                onClick={() => prefs.setCustomizeOpen(true)}
                aria-label="Personnaliser le thème"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <Settings className="h-4 w-4" />
              </button>
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((value) => !value)}
                  aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lues` : 'Notifications'}
                  className="relative flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute ltr:right-1.5 rtl:left-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </button>
                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      className="absolute right-0 mt-2 w-80 p-0 overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
                    >
                      <div className="flex items-center justify-between border-b border-border px-4 py-3">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold">Notifications</p>
                          {unreadCount > 0 && (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">{unreadCount}</span>
                          )}
                        </div>
                        {unreadCount > 0 && (
                          <button type="button" onClick={onMarkAllRead} className="text-xs text-muted-foreground hover:text-foreground">
                            Tout lire
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {notifications.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aucune notification</p>}
                        {notifications.slice(0, 5).map((notification) => (
                          <button
                            key={notification.id}
                            type="button"
                            onClick={() => {
                              if (!notification.isRead) onMarkRead?.(notification.id);
                              setNotifOpen(false);
                              onOpenNotifications?.();
                            }}
                            className={`flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-accent/50 ${
                              !notification.isRead ? 'bg-primary/5' : ''
                            }`}
                          >
                            <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${notification.isRead ? 'bg-transparent' : 'bg-primary'}`} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{notification.title || 'Notification'}</span>
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{notification.message}</span>
                              <span className="mt-1 block text-[10px] text-muted-foreground/70">
                                {notification.createdAt ? new Date(notification.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                      {onOpenNotifications && (
                        <button type="button" onClick={() => { setNotifOpen(false); onOpenNotifications(); }} className="w-full border-t border-border py-2.5 text-xs font-medium text-primary hover:underline">
                          Voir toutes les notifications
                        </button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((value) => !value)}
                  aria-label="Menu utilisateur"
                  className="ms-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                >
                  {initialsOf(user?.name)}
                </button>
                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      className="absolute right-0 mt-2 w-48 overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
                    >
                      <div className="border-b border-border p-3">
                        <p className="truncate text-sm font-medium">{user?.name || 'Administrateur'}</p>
                        <p className="truncate text-xs text-muted-foreground">{user?.email || ''}</p>
                      </div>
                      <div className="p-1.5">
                        <button type="button" onClick={() => { setProfileOpen(false); onProfile?.(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-accent">
                          <User className="h-4 w-4 text-muted-foreground" /> Profil
                        </button>
                        <button type="button" onClick={() => { setProfileOpen(false); onProfile?.(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-accent">
                          <Settings className="h-4 w-4 text-muted-foreground" /> Paramètres
                        </button>
                      </div>
                      <div className="border-t border-border p-1.5">
                        <button type="button" onClick={onLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10">
                          <LogOut className="h-4 w-4" /> Déconnexion
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </header>
          <nav data-slot="app-topnav" aria-label="Navigation secondaire" className="hidden border-b border-border bg-background/80 backdrop-blur-xl lg:block">
            <div className="flex h-11 items-center gap-1 px-6">
              {navGroups.map((group) => (
                <button
                  key={group.category}
                  type="button"
                  onClick={() => group.items[0] && select(group.items[0].id)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    activeGroup === group.category ? 'bg-sidebar-accent text-sidebar-primary' : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
                  }`}
                >
                  {group.category}
                </button>
              ))}
              <div className="flex-1" />
              <span className="truncate text-xs text-muted-foreground">{subtitle || title}</span>
            </div>
          </nav>
        </div>

        <main id="main-content" className="app-main min-w-0 flex-1 p-4 pb-28 sm:p-6 sm:pb-28 lg:pb-6">
          <div className="app-main-inner">
            {welcome}
            {children}
          </div>
        </main>
      </div>

      {!mobileOpen && (
        <MobileBottomNav
          navGroups={navGroups}
          activeId={activeId}
          onSelect={select}
          onMore={() => setMobileOpen(true)}
          role={user?.role}
          unreadCount={unreadCount}
        />
      )}

      <CustomizePanel />
    </div>
  );
}
