import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import AdvancedView from '../components/admin/AdvancedView';
import * as api from '../utils/api';

vi.mock('../utils/api', () => ({
  fetchAdvanced: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, totalPages: 1 }),
  createAdvanced: vi.fn(),
  deleteAdvanced: vi.fn(),
}));

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('AdvancedView', () => {
  it('affiche le titre, la description et les colonnes après chargement', async () => {
    render(
      <AdvancedView
        module="leads"
        title="Prospects"
        description="Suivi CRM"
        columns={[{ key: 'name', label: 'Nom' }]}
        fields={[{ name: 'name', label: 'Nom' }]}
      />,
      { wrapper },
    );
    expect(screen.getByText('Prospects')).toBeInTheDocument();
    expect(screen.getByText('Suivi CRM')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ajouter/i })).toBeInTheDocument();
    await waitFor(() => expect(api.fetchAdvanced).toHaveBeenCalledWith('leads', {}));
    await waitFor(() => expect(screen.getByText('Nom')).toBeInTheDocument());
  });
});
