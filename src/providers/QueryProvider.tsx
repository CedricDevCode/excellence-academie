import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

const CACHE_KEY = 'ea-query-cache';
const MAX_AGE = 30 * 60_000;

function hydrate(client: QueryClient) {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const entries = JSON.parse(raw) as Array<{ key: unknown[]; data: unknown; updatedAt: number }>;
    if (!Array.isArray(entries)) return;
    const now = Date.now();
    for (const entry of entries) {
      if (entry && Array.isArray(entry.key) && now - (entry.updatedAt || 0) < MAX_AGE) {
        client.setQueryData(entry.key, entry.data, { updatedAt: entry.updatedAt });
      }
    }
  } catch {
    /* cache illisible : on repart de zéro */
  }
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const next = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 60_000,
          gcTime: MAX_AGE,
          refetchOnWindowFocus: false,
          retry: 1,
        },
        mutations: { retry: 0 },
      },
    });
    hydrate(next);

    if (typeof window !== 'undefined') {
      let timer: ReturnType<typeof setTimeout> | undefined;
      next.getQueryCache().subscribe(() => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          try {
            const entries = next
              .getQueryCache()
              .getAll()
              .filter((q) => q.state.status === 'success' && q.state.data !== undefined)
              .map((q) => ({ key: q.queryKey, data: q.state.data, updatedAt: q.state.dataUpdatedAt }));
            window.localStorage.setItem(CACHE_KEY, JSON.stringify(entries));
          } catch {
            /* quota dépassé : on ignore */
          }
        }, 400);
      });
    }
    return next;
  });

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
