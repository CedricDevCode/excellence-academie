import { cloneElement, isValidElement, type ReactNode } from 'react';
import { LayoutGrid, MessageSquare } from 'lucide-react';
import type { DashboardNavGroup, DashboardNavItem } from './ApexDashboardShell';

type Props = {
  navGroups: DashboardNavGroup[];
  activeId: string;
  onSelect: (id: string) => void;
  onMore: () => void;
  role?: string;
  unreadCount?: number;
};

const PRIORITY_IDS: Record<string, string[]> = {
  ADMIN: ['dashboard', 'students', 'courses', 'messages'],
  ACCOUNTANT: ['dashboard', 'revenues', 'expenses', 'messages'],
  SECRETARY: ['sessions', 'shop_products', 'shop_orders', 'messages'],
  TEACHER: ['dashboard', 'sessions', 'students', 'messages'],
  PARENT: ['dashboard', 'children', 'payments', 'messages'],
  STUDENT: ['dashboard', 'payments', 'courses', 'messages'],
};

const SHORT_LABELS: Record<string, string> = {
  dashboard: 'Accueil',
  students: 'Étudiants',
  courses: 'Cours',
  payments: 'Paiements',
  revenues: 'Revenus',
  expenses: 'Dépenses',
  receipts: 'Reçus',
  sessions: 'Séances',
  notifs: 'Alertes',
  shop_products: 'Produits',
  shop_orders: 'Commandes',
  planning: 'Planning',
  children: 'Enfants',
  evaluations: 'Évaluations',
  messages: 'Messages',
};

export default function MobileBottomNav({ navGroups, activeId, onSelect, onMore, role, unreadCount = 0 }: Props) {
  const allItems: DashboardNavItem[] = navGroups.flatMap((group) => group.items);
  const preferred = PRIORITY_IDS[(role || '').toUpperCase()] || PRIORITY_IDS.STUDENT || [];

  const tabs: DashboardNavItem[] = [];
  for (const id of preferred) {
    const item = allItems.find((candidate) => candidate.id === id);
    if (item && !tabs.includes(item)) tabs.push(item);
  }
  for (const item of allItems) {
    if (tabs.length >= 4) break;
    if (!tabs.includes(item)) tabs.push(item);
  }
  const messagesTab: DashboardNavItem =
    allItems.find((item) => item.id === 'messages') || {
      id: 'messages',
      label: 'Messages',
      icon: <MessageSquare />,
    };
  if (!tabs.some((item) => item.id === 'messages')) {
    if (tabs.length >= 4) tabs[3] = messagesTab;
    else tabs.push(messagesTab);
  }

  const activeItem = allItems.find((item) => item.id === activeId);
  if (activeItem && !tabs.some((item) => item.id === activeId)) {
    const replaceIndex = tabs.findIndex((item) => item.id !== 'messages' && item.id !== tabs[0]?.id);
    if (replaceIndex >= 0) tabs[replaceIndex] = activeItem;
  }

  return (
    <nav
      data-dashboard-bottom-nav
      aria-label="Navigation rapide"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background/95 px-1 pt-1 shadow-[0_-10px_30px_-18px_rgba(0,0,0,0.55)] backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      {tabs.map((item) => {
        const active = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={active ? 'page' : undefined}
            aria-label={item.label}
            className={`relative flex min-h-[60px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
            }`}
          >
            {active && <span className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary" />}
            <span className="relative">
              {isValidElement(item.icon)
                ? cloneElement(item.icon as any, {
                    className: 'h-[22px] w-[22px] shrink-0',
                  })
                : (item.icon as ReactNode)}
              {item.id === 'notifs' && unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </span>
            <span className="w-full truncate text-center text-[10px] font-semibold leading-tight">
              {SHORT_LABELS[item.id] || item.label}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onMore}
        aria-label="Ouvrir tous les menus"
        className="relative flex min-h-[60px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-muted-foreground transition-colors duration-200 hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LayoutGrid className="h-[22px] w-[22px] shrink-0" />
        <span className="w-full truncate text-center text-[10px] font-semibold leading-tight">Plus</span>
      </button>
    </nav>
  );
}
