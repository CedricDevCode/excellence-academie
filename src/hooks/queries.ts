import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as api from '../utils/api';

export const qk = {
  students: ['students'] as const,
  users: ['users'] as const,
  courses: ['courses'] as const,
  categories: ['categories'] as const,
  stats: ['stats'] as const,
  notifications: ['notifications'] as const,
  payments: ['payments'] as const,
  expenses: ['expenses'] as const,
  cities: ['cities'] as const,
  siteConfig: ['siteConfig'] as const,
};

export function useStudents() {
  return useQuery({
    queryKey: qk.students,
    queryFn: () => api.fetchStudents(),
  });
}

export function useStudentsPaged(page: number, search = '') {
  return useQuery({
    queryKey: [...qk.students, 'paged', page, search] as const,
    queryFn: () => api.fetchStudentsPaged(page, 50, search),
    placeholderData: (previous) => previous,
  });
}

export function useCourses() {
  return useQuery({
    queryKey: qk.courses,
    queryFn: () => api.fetchCourses(),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: qk.categories,
    queryFn: () => api.fetchCourseCategories(),
  });
}

export function useStats() {
  return useQuery({
    queryKey: qk.stats,
    queryFn: () => api.fetchStats(),
    staleTime: 30_000,
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: qk.notifications,
    queryFn: () => api.fetchNotifications(),
    staleTime: 15_000,
  });
}

export function usePayments() {
  return useQuery({
    queryKey: qk.payments,
    queryFn: () => api.fetchPayments(),
  });
}

export function useCities() {
  return useQuery({
    queryKey: qk.cities,
    queryFn: () => api.fetchCities(),
  });
}

export function useAdvanced(module: api.AdvancedModule, params: Record<string, string | number> = {}) {
  return useQuery({
    queryKey: ['advanced', module, params] as const,
    queryFn: () => api.fetchAdvanced(module, params),
  });
}

export function useOptions() {
  return useQuery({
    queryKey: ['advanced-options'] as const,
    queryFn: () => api.fetchOptions(),
    staleTime: 10 * 60_000,
  });
}

export function useAudit() {
  return useQuery({
    queryKey: ['audit'] as const,
    queryFn: () => api.fetchAudit(),
  });
}

export function useInvalidate() {
  const client = useQueryClient();
  return {
    students: () => client.invalidateQueries({ queryKey: qk.students }),
    courses: () => client.invalidateQueries({ queryKey: qk.courses }),
    categories: () => client.invalidateQueries({ queryKey: qk.categories }),
    stats: () => client.invalidateQueries({ queryKey: qk.stats }),
    payments: () => client.invalidateQueries({ queryKey: qk.payments }),
    all: () => client.invalidateQueries(),
  };
}

export function useMarkNotificationRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => client.invalidateQueries({ queryKey: qk.notifications }),
  });
}
