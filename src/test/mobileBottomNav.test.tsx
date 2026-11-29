import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Bell, BookOpen, CreditCard, Home, ListChecks, MessageSquare } from 'lucide-react';
import MobileBottomNav from '../components/dashboard/MobileBottomNav';
import type { DashboardNavGroup } from '../components/dashboard/ApexDashboardShell';

const groups: DashboardNavGroup[] = [
  {
    category: 'Principal',
    items: [
      { id: 'dashboard', label: 'Tableau de bord', icon: <Home /> },
      { id: 'payments', label: 'Mes paiements', icon: <CreditCard /> },
      { id: 'courses', label: 'Mes cours', icon: <BookOpen /> },
      { id: 'evaluations', label: 'Évaluations', icon: <ListChecks /> },
      { id: 'messages', label: 'Messages', icon: <MessageSquare /> },
      { id: 'notifs', label: 'Notifications', icon: <Bell /> },
    ],
  },
];

describe('MobileBottomNav', () => {
  it('affiche quatre onglets prioritaires et un bouton Plus', () => {
    render(
      <MobileBottomNav
        navGroups={groups}
        activeId="payments"
        onSelect={vi.fn()}
        onMore={vi.fn()}
        role="STUDENT"
      />,
    );
    expect(screen.getByRole('navigation', { name: 'Navigation rapide' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mes paiements' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Paiements')).toBeInTheDocument();
    expect(screen.getByText('Messages')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir tous les menus' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('ajoute un onglet Messages pour les rôles qui ne le déclarent pas dans leur menu', () => {
    const groupsWithoutChat: DashboardNavGroup[] = [
      {
        category: 'Administration',
        items: groups[0].items.filter((item) => item.id !== 'messages'),
      },
    ];
    render(
      <MobileBottomNav
        navGroups={groupsWithoutChat}
        activeId="dashboard"
        onSelect={vi.fn()}
        onMore={vi.fn()}
        role="ADMIN"
      />,
    );
    expect(screen.getByRole('button', { name: 'Messages' })).toBeInTheDocument();
  });

  it('garde visible l’onglet actif même s’il n’est pas prioritaire', () => {
    render(
      <MobileBottomNav
        navGroups={groups}
        activeId="notifs"
        onSelect={vi.fn()}
        onMore={vi.fn()}
        role="STUDENT"
        unreadCount={3}
      />,
    );
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('3')).toBeInTheDocument();
  });
});
