export const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  name?: string;
  telephone?: string;
  pays?: string;
  ville?: string;
  role: string;
  isActive: boolean;
  matricule?: string;
  image?: string;
  hourlyRate?: number;
  createdAt?: string;
}

export interface Course {
  id: string;
  title: string;
  category?: string;
  description?: string;
  price: number;
  registrationFee?: number;
  registrationFeeInterieur?: number;
  registrationFeeDiaspora?: number;
  monthlyFee?: number;
  monthlyFeeInterieur?: number;
  monthlyFeeOnline?: number;
  monthlyFeeBoth?: number;
  monthlyFeeDiaspora?: number;
  hasPresentiel?: boolean;
  hasOnline?: boolean;
}

export interface Payment {
  id: string;
  amount: number;
  userId: string;
  courseId?: string;
  status: string;
  geniusPayReference?: string;
  receiptNumber?: string;
  createdAt: string;
  user?: User;
  course?: Course;
}

export interface Subscription {
  id: string;
  userId: string;
  courseId: string;
  amount: number;
  status: string;
  nextPayment: string;
  formule?: string;
  coursParticuliers?: boolean;
  course?: Course;
}

export interface CreateUserData {
  email: string;
  password?: string;
  name?: string;
  prenom?: string;
  nom?: string;
  telephone?: string;
  pays?: string;
  ville?: string;
  role?: string;
  hourlyRate?: number;
  studentIds?: string[];
}

export interface UpdateUserData {
  name?: string;
  prenom?: string;
  nom?: string;
  telephone?: string;
  pays?: string;
  ville?: string;
  role?: string;
  isActive?: boolean;
  hourlyRate?: number;
  image?: string;
  [key: string]: unknown;
}

export const authFetch = (url: string, options: RequestInit = {}) => {
  return fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
};

// Le backend répond 503 pendant son initialisation : on réessaie automatiquement
// pour éviter les fausses erreurs « Impossible de charger les messages ».
export const authFetchWithRetry = (url: string, options: RequestInit = {}, attempts = 4): Promise<Response> => {
  return (async () => {
    let last: Response | undefined;
    for (let i = 0; i < attempts; i++) {
      last = await authFetch(url, options);
      if (last.status !== 503) return last;
      if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 900));
    }
    return last!;
  })();
};

const apiError = async (res: Response, fallback: string) => {
  try {
    const body = await res.json();
    if (body?.error) return new Error(String(body.error));
  } catch { /* réponse vide ou non-JSON */ }
  return new Error(fallback);
};

// Auth
export const getMe = async () => {
  // Le backend répond 503 pendant son initialisation (quelques secondes à chaud).
  // On réessaie pour que la session se rétablisse sans intervention de l'utilisateur.
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await authFetch(`${API_BASE_URL}/auth/me`);
    if (res.status === 503 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1200));
      continue;
    }
    if (!res.ok) throw new Error('Not authenticated');
    return res.json();
  }
  throw new Error('Not authenticated');
};

export const logout = async () => {
  const res = await authFetch(`${API_BASE_URL}/auth/logout`, { method: 'POST' });
  return res.json();
};

export const forgotPassword = async (email: string) => {
  const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Erreur lors de la demande');
  }
  return res.json();
};

export const resetPassword = async (token: string, newPassword: string) => {
  const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Erreur lors de la réinitialisation');
  }
  return res.json();
};

// Stats
export const fetchStats = async () => {
  const res = await authFetch(`${API_BASE_URL}/stats`);
  if (!res.ok) throw new Error('Failed to fetch stats');
  return res.json();
};

export const fetchCityBreakdown = async () => {
  const res = await authFetch(`${API_BASE_URL}/stats/city-breakdown`);
  if (!res.ok) throw new Error('Failed to fetch city breakdown');
  return res.json();
};

// Users
export const fetchUsers = async (): Promise<User[]> => {
  const res = await authFetch(`${API_BASE_URL}/users?limit=500`);
  if (!res.ok) throw new Error('Failed to fetch users');
  const data = await res.json();
  return Array.isArray(data) ? data : data.users || [];
};

export const fetchStudents = async (): Promise<User[]> => {
  const res = await authFetch(`${API_BASE_URL}/users?role=STUDENT&limit=500`);
  if (!res.ok) throw new Error('Failed to fetch students');
  const data = await res.json();
  return Array.isArray(data) ? data : data.users || [];
};

export type PagedResult<T> = { items: T[]; total: number; page: number; totalPages: number };

export const fetchStudentsPaged = async (page = 1, limit = 50, search = ''): Promise<PagedResult<User>> => {
  const params = new URLSearchParams({ role: 'STUDENT', page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  const res = await authFetch(`${API_BASE_URL}/users?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch students');
  const data = await res.json();
  return {
    items: Array.isArray(data) ? data : data.users || [],
    total: data?.pagination?.total ?? (Array.isArray(data) ? data.length : 0),
    page: data?.pagination?.page ?? page,
    totalPages: data?.pagination?.totalPages ?? 1,
  };
};

export const fetchOnlineUsers = async (): Promise<string[]> => {
  const res = await authFetch(`${API_BASE_URL}/presence/online`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.online || [];
};

export const sendHeartbeat = async (): Promise<void> => {
  const res = await authFetch(`${API_BASE_URL}/presence/heartbeat`, { method: 'POST', body: '{}' });
  if (!res.ok) { /* non-blocking */ }
};

export const createUser = async (data: CreateUserData) => {
  const res = await authFetch(`${API_BASE_URL}/users`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to create user');
  }
  return res.json();
};

export const updateMyProfile = async (data: Partial<UpdateUserData>) => {
  const res = await authFetch(`${API_BASE_URL}/users/me`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to update profile');
  }
  return res.json();
};

export const uploadProfileImage = async (file: File): Promise<{ url: string }> => {
  const formData = new FormData();
  formData.append('image', file);
  const res = await authFetch(`${API_BASE_URL}/users/me/image`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error("Erreur lors de l'upload de l'image");
  return res.json();
};

export const updateUser = async (id: string, data: UpdateUserData) => {
  const res = await authFetch(`${API_BASE_URL}/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to update user');
  }
  return res.json();
};

export const initStudentEditOtp = async (id: string, changes: any) => {
  const res = await authFetch(`${API_BASE_URL}/users/${id}/edit-otp/init`, {
    method: 'POST', body: JSON.stringify(changes),
  });
  if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.error || 'Impossible d’envoyer le code OTP'); }
  return res.json();
};

export const resendStudentEditOtp = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/users/${id}/edit-otp/resend`, { method: 'POST' });
  if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.error || 'Impossible de renvoyer le code'); }
  return res.json();
};

export const confirmStudentEditOtp = async (id: string, otp: string) => {
  const res = await authFetch(`${API_BASE_URL}/users/${id}/edit-otp/confirm`, {
    method: 'POST', body: JSON.stringify({ otp }),
  });
  if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.error || 'Impossible d’appliquer les modifications'); }
  return res.json();
};

export const deleteUser = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/users/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to delete user');
  }
  return res.json();
};

// Payments
export const fetchPayments = async (): Promise<Payment[]> => {
  const res = await authFetch(`${API_BASE_URL}/payments`);
  if (!res.ok) throw new Error('Failed to fetch payments');
  return res.json();
};

export const fetchPaymentsByUser = async (userId: string): Promise<Payment[]> => {
  const res = await authFetch(`${API_BASE_URL}/payments?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error('Failed to fetch payments');
  return res.json();
};

export const fetchSubscriptionsByUser = async (userId: string): Promise<Subscription[]> => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/by-user?userId=${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error('Failed to fetch subscriptions');
  return res.json();
};

// Encaissements espèces (admin) — OTP exigé
export const initCashPayment = async (data: { subscriptionId: string; months: number; paidAt?: string; remiseAmount?: number; remiseNote?: string; remiseDate?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/cash/init`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Erreur lors de l'initialisation de l'encaissement");
  return body;
};

export const resendCashPaymentOtp = async (data: { subscriptionId: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/cash/resend`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Erreur lors du renvoi du code');
  return body;
};

export const confirmCashPayment = async (data: { subscriptionId: string; otp: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/cash/confirm`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Erreur lors de la confirmation');
  return body;
};

export const resendCashRegistrationOtp = async (data: { email: string }) => {
  const res = await authFetch(`${API_BASE_URL}/auth/resend-cash-registration-otp`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Erreur lors du renvoi du code');
  return body;
};

// Finaliser l'inscription d'un étudiant (paiement rattrapable, OTP requis)
export const initRegistrationCompletion = async (data: { userId: string; courseIds: string[]; mode?: string; paidAt?: string; remiseAmount?: number; remiseNote?: string; remiseDate?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/complete-registration/init`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || "Erreur lors de l'initialisation");
  return body;
};

export const resendRegistrationCompletionOtp = async (data: { userId: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/complete-registration/resend`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Erreur lors du renvoi du code');
  return body;
};

export const confirmRegistrationCompletion = async (data: { userId: string; otp: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/complete-registration/confirm`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error || 'Erreur lors de la confirmation');
  return body;
};

export const fetchMyPayments = async () => {
  const res = await authFetch(`${API_BASE_URL}/payments/my-payments`);
  if (!res.ok) throw new Error('Failed to fetch payments');
  return res.json();
};

// Expenses
export const fetchExpenses = async () => {
  const res = await authFetch(`${API_BASE_URL}/expenses`);
  if (!res.ok) throw new Error('Failed to fetch expenses');
  return res.json();
};

export const createExpense = async (data: { amount: string; description: string; category?: string; ville?: string; teacherId?: string; paymentMethod: string; attachmentUrl?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/expenses`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create expense');
  return res.json();
};

export const uploadExpenseAttachment = async (file: File): Promise<{ url: string; filename: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE_URL}/expenses/upload`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  if (!res.ok) throw new Error("Erreur lors de l'upload du fichier");
  return res.json();
};

export const deleteExpense = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/expenses/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete expense');
  return res.json();
};

// Receipts
export const fetchReceipts = async () => {
  const res = await authFetch(`${API_BASE_URL}/receipts`);
  if (!res.ok) throw new Error('Failed to fetch receipts');
  return res.json();
};

export const generateReceipt = async (paymentId: string) => {
  const res = await authFetch(`${API_BASE_URL}/receipts/${paymentId}`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to generate receipt');
  return res.json();
};

export const sendPaymentReceipt = async (paymentId: string, email?: string) => {
  const res = await authFetch(`${API_BASE_URL}/receipts/${paymentId}/send`, {
    method: 'POST',
    body: email ? JSON.stringify({ email }) : undefined,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || "Échec de l'envoi du reçu");
  }
  return res.json();
};

// Notifications
export const fetchNotifications = async () => {
  const res = await authFetch(`${API_BASE_URL}/notifications`);
  if (!res.ok) throw new Error('Failed to fetch notifications');
  return res.json();
};

export const markNotificationRead = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/notifications/${id}/read`, {
    method: 'PUT',
  });
  if (!res.ok) throw new Error('Failed to mark notification as read');
  return res.json();
};

export const markAllNotificationsRead = async () => {
  const res = await authFetch(`${API_BASE_URL}/notifications/read-all`, {
    method: 'PUT',
  });
  if (!res.ok) throw new Error('Failed to mark all notifications as read');
  return res.json();
};

// Testimonials
export const fetchTestimonials = async () => {
  const res = await fetch(`${API_BASE_URL}/testimonials`);
  if (!res.ok) throw new Error('Failed to fetch testimonials');
  return res.json();
};

export const createTestimonial = async (data: { name: string; course: string; message: string; rating: number; images?: string[]; _hp?: string; _ts?: number }) => {
  const res = await fetch(`${API_BASE_URL}/testimonials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to create testimonial');
  }
  return res.json();
};

export const uploadTestimonialImages = async (files: File[]): Promise<string[]> => {
  const formData = new FormData();
  files.forEach(f => formData.append('images', f));
  const res = await fetch(`${API_BASE_URL}/testimonials/upload`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to upload images');
  }
  const data = await res.json();
  return data.urls;
};

export const fetchAllTestimonials = async () => {
  const res = await authFetch(`${API_BASE_URL}/testimonials/admin/all`);
  if (!res.ok) throw new Error('Failed to fetch all testimonials');
  return res.json();
};

export const createTestimonialAdmin = async (data: { name: string; course: string; message: string; rating?: number; images?: string[]; isActive?: boolean }) => {
  const res = await authFetch(`${API_BASE_URL}/testimonials/admin`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de la création de l\'admis / avis');
  }
  return res.json();
};

export const updateTestimonial = async (id: string, data: { name?: string; course?: string; message?: string; rating?: number; images?: string[]; isActive?: boolean }) => {
  const res = await authFetch(`${API_BASE_URL}/testimonials/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update testimonial');
  return res.json();
};

export const deleteTestimonial = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/testimonials/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete testimonial');
  return res.json();
};

export const fetchProductById = async (id: string) => {
  const res = await fetch(`${API_BASE_URL}/shop/products/${id}`);
  if (!res.ok) throw new Error('Failed to fetch product');
  return res.json();
};

// Shop Products
export const fetchAdminProducts = async () => {
  const res = await authFetch(`${API_BASE_URL}/shop/admin/products`);
  if (!res.ok) throw new Error('Failed to fetch products');
  return res.json();
};

export const createProduct = async (data: any) => {
  const res = await authFetch(`${API_BASE_URL}/shop/admin/products`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de la création du produit');
  }
  return res.json();
};

export const updateProduct = async (id: string, data: any) => {
  const res = await authFetch(`${API_BASE_URL}/shop/admin/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de la mise à jour du produit');
  }
  return res.json();
};

export const deleteProduct = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/shop/admin/products/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete product');
  return res.json();
};

export const uploadProductImage = async (file: File) => {
  const formData = new FormData();
  formData.append('image', file);
  const res = await fetch(`${API_BASE_URL}/shop/admin/products/upload`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors du téléchargement de l\'image');
  }
  return res.json();
};

export const uploadBannerImage = async (file: File) => {
  const formData = new FormData();
  formData.append('image', file);
  const res = await fetch(`${API_BASE_URL}/banners/upload`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors du téléchargement de l\'image');
  }
  return res.json();
};

// Shop Orders
export const fetchShopOrders = async () => {
  const res = await authFetch(`${API_BASE_URL}/shop/admin/orders`);
  if (!res.ok) throw new Error('Failed to fetch shop orders');
  return res.json();
};

export const updateShopOrderStatus = async (id: string, status: string) => {
  const res = await authFetch(`${API_BASE_URL}/shop/admin/orders/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error('Failed to update order status');
  return res.json();
};

// Courses
export const fetchPublicCourses = async () => {
  const res = await fetch(`${API_BASE_URL}/courses`);
  if (!res.ok) throw new Error('Failed to fetch courses');
  return res.json();
};

export const fetchCourses = async () => {
  const res = await authFetch(`${API_BASE_URL}/courses`);
  if (!res.ok) throw new Error('Failed to fetch courses');
  return res.json();
};

export const fetchCourseById = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/courses/${id}`);
  if (!res.ok) throw new Error('Failed to fetch course');
  return res.json();
};

export const fetchPublicBanners = async () => {
  const res = await fetch(`${API_BASE_URL}/banners/public`);
  if (!res.ok) throw new Error('Failed to fetch banners');
  return res.json();
};

// Site config (homepage)
export const fetchSiteConfig = async () => {
  const res = await fetch(`${API_BASE_URL}/siteconfig/public`);
  if (!res.ok) throw new Error('Failed to fetch site config');
  return res.json();
};

export const fetchSiteConfigAdmin = async () => {
  const res = await authFetch(`${API_BASE_URL}/siteconfig`);
  if (!res.ok) throw new Error('Failed to fetch site config');
  return res.json();
};

export const updateSiteConfig = async (content: unknown) => {
  const res = await authFetch(`${API_BASE_URL}/siteconfig`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message || 'Failed to update site config');
  }
  return res.json();
};

export type AdvancedModule =
  | 'attendance'
  | 'report-cards'
  | 'exams'
  | 'attempts'
  | 'leads'
  | 'invoices';

export const fetchAdvanced = async (module: AdvancedModule, params: Record<string, string | number> = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => query.set(k, String(v)));
  const res = await authFetch(`${API_BASE_URL}/advanced/${module}?${query.toString()}`);
  if (!res.ok) throw new Error(`Erreur lors du chargement de ${module}`);
  return res.json();
};

export const createAdvanced = async (module: AdvancedModule, data: unknown) => {
  const res = await authFetch(`${API_BASE_URL}/advanced/${module}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de la création');
  }
  return res.json();
};

export const updateAdvanced = async (module: AdvancedModule, id: string, data: unknown) => {
  const res = await authFetch(`${API_BASE_URL}/advanced/${module}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Erreur lors de la mise à jour');
  return res.json();
};

export const deleteAdvanced = async (module: AdvancedModule, id: string) => {
  const res = await authFetch(`${API_BASE_URL}/advanced/${module}/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Erreur lors de la suppression');
};

// ─── Quiz / Évaluation ────────────────────────────────────────────────────────

export const fetchQuizzes = async () => {
  const res = await authFetch(`${API_BASE_URL}/quiz`);
  if (!res.ok) throw new Error('Erreur lors du chargement des évaluations');
  return res.json();
};

export const fetchQuiz = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/${id}`);
  if (!res.ok) throw new Error('Erreur lors du chargement de l’évaluation');
  return res.json();
};

export const saveQuiz = async (data: unknown, id?: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz${id ? `/${id}` : ''}`, {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de l’enregistrement');
  }
  return res.json();
};

export const duplicateQuiz = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/${id}/duplicate`, { method: 'POST' });
  if (!res.ok) throw new Error('Erreur lors de la duplication');
  return res.json();
};

export const setQuizStatus = async (id: string, statut: 'BROUILLON' | 'PUBLIE') => {
  const res = await authFetch(`${API_BASE_URL}/quiz/${id}/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ statut }),
  });
  if (!res.ok) throw new Error('Erreur lors du changement de statut');
  return res.json();
};

export const deleteQuiz = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Erreur lors de la suppression');
};

export const fetchQuizResults = async (id: string, csv = false) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/${id}/results${csv ? '?export=csv' : ''}`);
  if (!res.ok) throw new Error('Erreur lors du chargement des résultats');
  return csv ? res.text() : res.json();
};

export const fetchStudentQuizzes = async () => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/list`);
  if (!res.ok) throw new Error('Erreur lors du chargement des évaluations');
  return res.json();
};

export const fetchQuizIntro = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/${id}/intro`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Évaluation indisponible');
  }
  return res.json();
};

export const startQuiz = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/${id}/start`, { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Impossible de démarrer le quiz');
  }
  return res.json();
};

export const fetchActiveQuiz = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/attempt/${id}`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Tentative introuvable');
  }
  return res.json();
};

export const fetchQuizRemaining = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/attempt/${id}/remaining`);
  if (!res.ok) throw new Error('Erreur de synchronisation');
  return res.json();
};

export const saveQuizAnswer = async (id: string, questionId: string, optionIds: string[], reponseTexte?: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/attempt/${id}/answer`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId, optionIds, ...(reponseTexte !== undefined ? { reponseTexte } : {}) }),
  });
  if (!res.ok) throw new Error('Erreur lors de l’enregistrement de la réponse');
  return res.json();
};

export const submitQuizAttempt = async (id: string, auto = false) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/attempt/${id}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ auto }),
  });
  if (!res.ok) throw new Error('Erreur lors de la soumission');
  return res.json();
};

export const fetchQuizResult = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/student/attempt/${id}/result`);
  if (!res.ok) throw new Error('Erreur lors de la lecture du résultat');
  return res.json();
};

export const logQuizEvent = async (id: string, type: string) => {
  await authFetch(`${API_BASE_URL}/quiz/student/attempt/${id}/event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type }),
  }).catch(() => {});
};

export const generateQuizQuestions = async (formData: FormData) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/generate`, { method: 'POST', body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de la génération');
  }
  return res.json();
};

export const fetchGenerationStatus = async (jobId: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/generate/${jobId}`);
  if (!res.ok) throw new Error('Erreur lors du suivi de la génération');
  return res.json();
};

export const regenerateQuestionWithAi = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/quiz/generate/question/${id}/regenerate`, { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Régénération impossible');
  }
  return res.json();
};

export const fetchOptions = async (): Promise<{
  students: Array<{ id: string; name: string; email: string; matricule: string | null }>;
  courses: Array<{ id: string; title: string }>;
}> => {
  const res = await authFetch(`${API_BASE_URL}/advanced/options`);
  if (!res.ok) throw new Error('Erreur lors du chargement des options');
  return res.json();
};

export const convertLead = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/advanced/leads/${id}/convert`, { method: 'POST' });
  if (!res.ok) throw new Error('Erreur lors de la conversion du prospect');
  return res.json();
};

export const fetchPublishedExams = async () => {
  const res = await authFetch(`${API_BASE_URL}/advanced/exams?limit=50`);
  if (!res.ok) throw new Error('Erreur lors du chargement des examens');
  const data = await res.json();
  return (data?.items || []).filter((e: any) => e.isPublished);
};

export const submitExamAttempt = async (examId: string, answers: Record<string, number>) => {
  const res = await authFetch(`${API_BASE_URL}/advanced/exams/${examId}/attempt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de l’envoi du test');
  }
  return res.json();
};

export const nextInvoiceNumber = async () => {
  const res = await authFetch(`${API_BASE_URL}/advanced/invoices/next-number`);
  if (!res.ok) throw new Error('Erreur lors de la génération du numéro');
  return res.json();
};

export const fetchAudit = async () => {
  const res = await authFetch(`${API_BASE_URL}/audit?limit=100`);
  if (!res.ok) throw new Error('Erreur lors du chargement du journal');
  return res.json();
};

export const uploadSiteLogo = async (file: File): Promise<{ url: string }> => {
  const formData = new FormData();
  formData.append('logo', file);
  const res = await authFetch(`${API_BASE_URL}/siteconfig/logo`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message || 'Erreur lors de l\'upload du logo');
  }
  return res.json();
};

export interface CourseInputData {
  title?: string;
  category?: string;
  description?: string;
  price?: number;
  registrationFee?: number;
  registrationFeeInterieur?: number;
  registrationFeeDiaspora?: number;
  monthlyFee?: number;
  monthlyFeeInterieur?: number;
  monthlyFeeOnline?: number;
  monthlyFeeBoth?: number;
  monthlyFeeDiaspora?: number;
  hasPresentiel?: boolean;
  hasOnline?: boolean;
}

export const createCourse = async (data: CourseInputData) => {
  const res = await authFetch(`${API_BASE_URL}/courses`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create course');
  return res.json();
};

export const updateCourse = async (id: string, data: CourseInputData) => {
  const res = await authFetch(`${API_BASE_URL}/courses/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update course');
  return res.json();
};

export const deleteCourse = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/courses/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete course');
  return res.json();
};

// Course Categories
export const fetchCourseCategories = async () => {
  try {
    const res = await authFetch(`${API_BASE_URL}/categories`);
    if (!res.ok) {
      console.warn('API /categories a retourné un statut non-200 :', res.status);
      return [];
    }
    return await res.json();
  } catch (err) {
    console.warn('Erreur réseau lors de la récupération des catégories :', err);
    return [];
  }
};

export const createCourseCategory = async (data: { name: string; description?: string; color?: string; displayOrder?: number }) => {
  const res = await authFetch(`${API_BASE_URL}/categories`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message || 'Failed to create category');
  }
  return res.json();
};

export const updateCourseCategory = async (id: string, data: { name?: string; description?: string; color?: string; displayOrder?: number }) => {
  const res = await authFetch(`${API_BASE_URL}/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message || 'Failed to update category');
  }
  return res.json();
};

export const deleteCourseCategory = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/categories/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message || 'Failed to delete category');
  }
  return res.json();
};

// Bulk Notifications
export const sendBulkNotification = async (data: { userIds: string[]; title: string; message: string }) => {
  const res = await authFetch(`${API_BASE_URL}/notifications/bulk`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to send bulk notifications');
  return res.json();
};

// Admin Registration (no payment required)
export const registerStudent = async (data: any) => {
  const res = await authFetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de l\'inscription');
  }
  return res.json();
};

// Register + Pay: user is created ONLY after payment success
export const registerAndPay = async (data: {
  email: string; password: string; name?: string; prenom?: string; nom?: string;
  telephone?: string; pays?: string; ville?: string;
  courseIds: string[]; mode?: string; coursParticuliers?: boolean;
  paymentMethod?: string; geniusPhone?: string; dateNaissance?: string;
  dateInscription?: string;
  remiseAmount?: number;
  remiseNote?: string;
  remiseDate?: string | null;
}) => {
  const res = await fetch(`${API_BASE_URL}/auth/register-and-pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de l\'initialisation du paiement');
  }
  return res.json();
};

// Confirm payment: creates user + logs in on success
export const confirmPayment = async (reference: string) => {
  const res = await fetch(`${API_BASE_URL}/auth/confirm-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference }),
    credentials: 'include',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur de confirmation du paiement');
  }
  return res.json();
};

// GeniusPay
export const initGeniusPayPayment = async (data: { userId: string; courseId: string; formule: string }) => {
  const origin = window.location.origin;
  const res = await authFetch(`${API_BASE_URL}/payments/geniuspay/init`, {
    method: 'POST',
    body: JSON.stringify({
      ...data,
      successUrl: `${origin}/payment/success`,
      errorUrl: `${origin}/payment/error`,
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Échec de l\'initialisation du paiement');
  }
  return res.json();
};

export const checkGeniusPayStatus = async (reference: string) => {
  const res = await fetch(`${API_BASE_URL}/payments/geniuspay/status/${reference}`);
  if (!res.ok) throw new Error('Échec de la vérification du paiement');
  return res.json();
};

// Subscriptions
export const fetchMySubscriptions = async () => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/my-subscriptions`);
  if (!res.ok) throw new Error('Failed to fetch subscriptions');
  return res.json();
};

export const fetchOverdueItems = async () => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/overdue`);
  if (!res.ok) throw new Error('Failed to fetch overdue items');
  return res.json();
};

export const paySubscription = async (data: { subscriptionId: string; months?: number; paymentMethod?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/subscriptions/pay`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur de paiement');
  }
  return res.json();
};

// Calendar Events
export const fetchEvents = async (params?: { courseId?: string; teacherId?: string; type?: string }) => {
  const query = params ? '?' + new URLSearchParams(params as any).toString() : '';
  const res = await authFetch(`${API_BASE_URL}/calendar${query}`);
  if (!res.ok) throw new Error('Failed to fetch events');
  return res.json();
};

export const createEvent = async (data: any) => {
  const res = await authFetch(`${API_BASE_URL}/calendar`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create event');
  return res.json();
};

export const deleteEvent = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/calendar/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete event');
  return res.json();
};

// Evaluations
export const fetchEvaluations = async (params?: { studentId?: string; courseId?: string; teacherId?: string }) => {
  const query = params ? '?' + new URLSearchParams(params as any).toString() : '';
  const res = await authFetch(`${API_BASE_URL}/evaluations${query}`);
  if (!res.ok) throw new Error('Failed to fetch evaluations');
  return res.json();
};

export const createEvaluation = async (data: { title: string; score?: number; maxScore?: number; comments?: string; studentId: string; courseId?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/evaluations`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create evaluation');
  return res.json();
};

export const updateEvaluation = async (id: string, data: { title?: string; score?: number; maxScore?: number; comments?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/evaluations/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update evaluation');
  return res.json();
};

export const deleteEvaluation = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/evaluations/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete evaluation');
  return res.json();
};

// Cities
export const fetchCities = async () => {
  const res = await authFetch(`${API_BASE_URL}/cities`);
  if (!res.ok) throw new Error('Failed to fetch cities');
  return res.json();
};

export const createCity = async (data: { name: string; country?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/cities`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to create city');
  }
  return res.json();
};

export const updateCity = async (id: string, data: { name?: string; country?: string; isActive?: boolean }) => {
  const res = await authFetch(`${API_BASE_URL}/cities/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update city');
  return res.json();
};

export const deleteCity = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/cities/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete city');
  return res.json();
};

// ─── Course Sessions ────────────────────────────────────────────
export const fetchSessions = async (params?: {
  teacherId?: string; courseId?: string; startDate?: string; endDate?: string;
  status?: string; groupByWeek?: string;
}) => {
  const query = params ? '?' + new URLSearchParams(Object.entries(params).filter(([_, v]) => v)).toString() : '';
  const res = await authFetch(`${API_BASE_URL}/sessions${query}`);
  if (!res.ok) throw new Error('Failed to fetch sessions');
  return res.json();
};

export const createSession = async (data: {
  teacherId: string; courseId?: string; date: string;
  startTime: string; endTime: string;
  type?: string; location?: string; description?: string; notifyStudents?: boolean;
}) => {
  const res = await authFetch(`${API_BASE_URL}/sessions`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to create session');
  }
  return res.json();
};

export const deleteSession = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/sessions/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete session');
  return res.json();
};

export const fetchStudentSessions = async (params?: { startDate?: string; endDate?: string }) => {
  const query = params ? '?' + new URLSearchParams(Object.entries(params).filter(([_, v]) => v)).toString() : '';
  const res = await authFetch(`${API_BASE_URL}/sessions/my-sessions${query}`);
  if (!res.ok) throw new Error('Failed to fetch student sessions');
  return res.json();
};

export const fetchMonthlySalaryReport = async (month?: number, year?: number) => {
  const params = new URLSearchParams();
  if (month !== undefined) params.set('month', String(month));
  if (year !== undefined) params.set('year', String(year));
  const res = await authFetch(`${API_BASE_URL}/sessions/salary-report?${params}`);
  if (!res.ok) throw new Error('Failed to fetch salary report');
  return res.json();
};

export const payTeacherSalary = async (data: {
  teacherId: string; amount: number; month: number; year: number;
  description?: string; paymentMethod?: string; bonus?: number; geniusPhone?: string;
}) => {
  const res = await authFetch(`${API_BASE_URL}/sessions/pay-salary`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to pay salary');
  }
  return res.json();
};

export const fetchPaidSalaries = async (month?: number, year?: number) => {
  const params = new URLSearchParams();
  params.set('category', 'SALAIRE');
  if (month !== undefined) {
    const start = new Date(year || new Date().getFullYear(), month, 1);
    params.set('startDate', start.toISOString());
    const end = new Date(year || new Date().getFullYear(), month + 1, 0);
    params.set('endDate', end.toISOString());
  }
  const res = await authFetch(`${API_BASE_URL}/expenses?${params}`);
  if (!res.ok) throw new Error('Failed to fetch paid salaries');
  return res.json();
};

export const completeSession = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/sessions/${id}/complete`, {
    method: 'PUT',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to complete session');
  }
  return res.json();
};

export const validateSession = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/sessions/${id}/validate`, {
    method: 'PUT',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to validate session');
  }
  return res.json();
};

export const uploadSessionFile = async (sessionId: string, file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE_URL}/sessions/${sessionId}/files`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to upload file');
  }
  return res.json();
};

export const getSessionFiles = async (sessionId: string) => {
  const res = await authFetch(`${API_BASE_URL}/sessions/${sessionId}/files`);
  if (!res.ok) throw new Error('Failed to fetch session files');
  return res.json();
};

export const getDownloadUrl = (fileId: string) => {
  return `${API_BASE_URL}/sessions/files/${fileId}/download`;
};

// ─── Contracts ────────────────────────────────────────────
export interface ContractDocumentMeta {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  version: number;
  uploadedById: string;
  createdAt: string;
  updatedAt: string;
}

export const fetchContractDocument = async (): Promise<ContractDocumentMeta | null> => {
  const res = await authFetch(`${API_BASE_URL}/contracts/document`);
  if (!res.ok) throw new Error('Impossible de charger le contrat officiel');
  return res.json();
};

export const getContractDocumentUrl = (documentId?: string) => {
  return `${API_BASE_URL}/contracts/document/file${documentId ? `?id=${encodeURIComponent(documentId)}` : ''}`;
};

export const uploadContractDocument = async (file: File): Promise<ContractDocumentMeta> => {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE_URL}/contracts/document`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || "Erreur lors de l'import du contrat");
  }
  return res.json();
};

export const signContract = async (data: { signatureData: string; paymentId?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/contracts/sign`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de la signature du contrat');
  }
  return res.json();
};

export const fetchMyContract = async () => {
  const res = await authFetch(`${API_BASE_URL}/contracts/my-contract`);
  if (!res.ok) throw new Error('Failed to fetch contract');
  return res.json();
};

export const fetchAllContracts = async () => {
  const res = await authFetch(`${API_BASE_URL}/contracts`);
  if (!res.ok) throw new Error('Failed to fetch contracts');
  return res.json();
};

export const fetchContractByUserId = async (userId: string) => {
  const res = await authFetch(`${API_BASE_URL}/contracts/${userId}`);
  if (!res.ok) throw new Error('Failed to fetch contract');
  return res.json();
};

export const getSignedContractPdfUrl = (contractId: string) => {
  return `${API_BASE_URL}/contracts/${contractId}/signed-pdf`;
};

// ─── Blog ──────────────────────────────────────────────────────────
// Le blog est réservé aux membres actifs : on propage le statut HTTP
// pour que les pages puissent distinguer « non connecté » (401/403)
// d'une erreur réseau.
const blogFetchError = (res: Response, message: string) => {
  const err: any = new Error(message);
  err.status = res.status;
  return err;
};

export const fetchBlogPosts = async (params?: { page?: number; limit?: number; courseId?: string; authorId?: string; tag?: string; sort?: 'popular' | 'recent' }) => {
  const query = params ? '?' + new URLSearchParams(Object.entries(params).filter(([_, v]) => v != null).map(([k, v]) => [k, String(v)])).toString() : '';
  const res = await fetch(`${API_BASE_URL}/blog${query}`);
  if (!res.ok) throw blogFetchError(res, 'Failed to fetch blog posts');
  return res.json();
};

export const fetchBlogPostBySlug = async (slug: string) => {
  const res = await fetch(`${API_BASE_URL}/blog/${encodeURIComponent(slug)}`);
  if (!res.ok) throw blogFetchError(res, 'Failed to fetch blog post');
  return res.json();
};

export const createBlogPost = async (data: any) => {
  const res = await authFetch(`${API_BASE_URL}/blog`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.message || 'Failed to create post'); }
  return res.json();
};

export const updateBlogPost = async (id: string, data: any) => {
  const res = await authFetch(`${API_BASE_URL}/blog/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.message || 'Failed to update post'); }
  return res.json();
};

// ─── Journal public (sans authentification) ──────────────────────
export const fetchPublicPosts = async (params?: { page?: number; limit?: number }) => {
  const query = params ? '?' + new URLSearchParams(
    Object.entries(params).filter(([_, v]) => v != null).map(([k, v]) => [k, String(v)])
  ).toString() : '';
  const res = await fetch(`${API_BASE_URL}/blog/public${query}`);
  if (!res.ok) throw new Error('Failed to fetch public posts');
  return res.json();
};

export const fetchPublicPostBySlug = async (slug: string) => {
  const res = await fetch(`${API_BASE_URL}/blog/public/${encodeURIComponent(slug)}`);
  if (!res.ok) throw new Error('Publication introuvable');
  return res.json();
};

export const deleteBlogPost = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/blog/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete post');
  return res.json();
};

export const rateBlogPost = async (postId: string, rating: number) => {
  const res = await authFetch(`${API_BASE_URL}/blog/${postId}/rate`, {
    method: 'POST',
    body: JSON.stringify({ rating }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || 'Failed to rate post');
  return body as { ratingAverage: number; ratingCount: number; myRating: number };
};

export const incrementBlogView = async (slug: string) => {
  const res = await fetch(`${API_BASE_URL}/blog/${encodeURIComponent(slug)}/view`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) return null;
  return res.json() as Promise<{ views: number }>;
};

// ─── Messagerie ──────────────────────────────────────────────────
const chatUploadFetch = async (url: string, form: FormData) => {
  const res = await fetch(`${API_BASE_URL}${url}`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  });
  if (!res.ok) {
    const b = await res.json().catch(() => null);
    throw new Error(b?.error || 'Échec de l’envoi');
  }
  return res.json();
};

export const fetchContactableUsers = async () => {
  const res = await authFetchWithRetry(`${API_BASE_URL}/conversations/users`);
  if (!res.ok) throw await apiError(res, 'Impossible de charger les contacts');
  return res.json();
};
export const fetchConversations = async () => {
  const res = await authFetchWithRetry(`${API_BASE_URL}/conversations`);
  if (!res.ok) throw await apiError(res, 'Impossible de charger les discussions');
  return res.json();
};
export const createConversation = async (data: { type: string; title?: string; memberIds: string[] }) => {
  const res = await authFetch(`${API_BASE_URL}/conversations`, { method: 'POST', body: JSON.stringify(data) });
  if (!res.ok) throw await apiError(res, 'Impossible de créer la discussion');
  return res.json();
};
export const fetchConversationMessages = async (id: string, before?: string) => {
  const q = before ? `?before=${encodeURIComponent(before)}` : '';
  const res = await authFetchWithRetry(`${API_BASE_URL}/conversations/${id}/messages${q}`);
  if (!res.ok) throw await apiError(res, 'Impossible de charger les messages');
  return res.json();
};
export const postConversationMessage = async (id: string, content: string) => {
  const res = await authFetch(`${API_BASE_URL}/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ content }) });
  if (!res.ok) { const b = await res.json().catch(() => null); throw new Error(b?.error || 'Échec de l’envoi'); }
  return res.json();
};
export const editConversationMessage = async (conversationId: string, messageId: string, content: string) => {
  const res = await authFetch(`${API_BASE_URL}/conversations/${conversationId}/messages/${messageId}`, {
    method: 'PATCH', body: JSON.stringify({ content }),
  });
  if (!res.ok) throw await apiError(res, 'Impossible de modifier le message');
  return res.json();
};
export const deleteConversationMessage = async (conversationId: string, messageId: string, mode: 'me' | 'everyone' = 'me') => {
  const res = await authFetch(`${API_BASE_URL}/conversations/${conversationId}/messages/${messageId}?mode=${mode}`, { method: 'DELETE' });
  if (!res.ok) throw await apiError(res, 'Impossible de supprimer le message');
  return res.json();
};
export const deleteConversation = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/conversations/${id}`, { method: 'DELETE' });
  if (!res.ok) throw await apiError(res, 'Impossible de supprimer la discussion');
  return res.json();
};
export const uploadConversationAttachment = async (id: string, file: File, caption?: string) => {
  const form = new FormData();
  form.append('file', file);
  if (caption) form.append('caption', caption);
  return chatUploadFetch(`/conversations/${id}/attachments`, form);
};
export const conversationAttachmentUrl = (id: string) => `${API_BASE_URL}/conversations/attachments/${id}/download`;

// ─── Bibliothèque ─────────────────────────────────────────────────
export const fetchLibraryDocuments = async (params?: { q?: string; courseId?: string }) => {
  const q = params && (params.q || params.courseId)
    ? '?' + new URLSearchParams(Object.entries(params).filter(([_, v]) => v) as [string, string][]).toString()
    : '';
  const res = await authFetch(`${API_BASE_URL}/library${q}`);
  if (!res.ok) throw new Error('Failed to fetch library');
  return res.json();
};
export const uploadLibraryDocument = async (file: File, data: { title: string; description?: string; courseId?: string; courseTitle?: string }) => {
  const form = new FormData();
  form.append('file', file);
  form.append('title', data.title);
  if (data.description) form.append('description', data.description);
  if (data.courseId) form.append('courseId', data.courseId);
  if (data.courseTitle) form.append('courseTitle', data.courseTitle);
  return chatUploadFetch('/library', form);
};
export const deleteLibraryDocument = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/library/${id}`, { method: 'DELETE' });
  if (!res.ok) { const b = await res.json().catch(() => null); throw new Error(b?.error || 'Failed to delete'); }
  return res.json();
};
export const libraryDocumentUrl = (id: string) => `${API_BASE_URL}/library/${id}/download`;

export const subscribeBlogAlerts = async (email: string, meta?: { _hp?: string; _ts?: number }) => {
  const res = await fetch(`${API_BASE_URL}/blog/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, ...(meta || {}) }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || body?.error || "Erreur lors de l'inscription aux alertes");
  return body;
};

export const uploadBlogAttachment = async (postId: string, file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE_URL}/blog/${postId}/attachments`, {
    method: 'POST', credentials: 'include', body: formData,
  });
  if (!res.ok) throw new Error('Failed to upload');
  return res.json();
};

// Comments
export const fetchComments = async (postId: string) => {
  const res = await fetch(`${API_BASE_URL}/blog/${postId}/comments`);
  if (!res.ok) throw new Error('Failed to fetch comments');
  return res.json();
};

export const createComment = async (postId: string, content: string) => {
  const res = await authFetch(`${API_BASE_URL}/blog/${postId}/comments`, {
    method: 'POST', body: JSON.stringify({ content }),
  });
  if (!res.ok) throw new Error('Failed to create comment');
  return res.json();
};

export const deleteComment = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/blog/comments/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete comment');
  return res.json();
};

// Exercises
export const createExercise = async (postId: string, data: { title: string; description?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/blog/${postId}/exercises`, {
    method: 'POST', body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create exercise');
  return res.json();
};

export const updateExercise = async (id: string, data: { title?: string; description?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/blog/exercises/${id}`, {
    method: 'PUT', body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update exercise');
  return res.json();
};

export const deleteExercise = async (id: string) => {
  const res = await authFetch(`${API_BASE_URL}/blog/exercises/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete exercise');
  return res.json();
};

export const uploadExerciseAttachment = async (id: string, file: File) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE_URL}/blog/exercises/${id}/attachments`, {
    method: 'POST', credentials: 'include', body: formData,
  });
  if (!res.ok) throw new Error('Failed to upload');
  return res.json();
};

// Submissions
export const submitExercise = async (exerciseId: string, data: { content?: string; file?: File }) => {
  const formData = new FormData();
  if (data.content) formData.append('content', data.content);
  if (data.file) formData.append('file', data.file);
  const res = await fetch(`${API_BASE_URL}/blog/exercises/${exerciseId}/submit`, {
    method: 'POST', credentials: 'include', body: formData,
  });
  if (!res.ok) { const body = await res.json().catch(() => null); throw new Error(body?.message || 'Failed to submit'); }
  return res.json();
};

export const fetchSubmissions = async (exerciseId: string) => {
  const res = await authFetch(`${API_BASE_URL}/blog/exercises/${exerciseId}/submissions`);
  if (!res.ok) throw new Error('Failed to fetch submissions');
  return res.json();
};

export const evaluateSubmission = async (id: string, data: { grade?: number; feedback?: string }) => {
  const res = await authFetch(`${API_BASE_URL}/blog/submissions/${id}/evaluate`, {
    method: 'PUT', body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to evaluate');
  return res.json();
};

// ─── App Settings (Tarification globale) ─────────────────────────
export const fetchAppSettings = async () => {
  const res = await fetch(`${API_BASE_URL}/app-settings`);
  if (!res.ok) throw new Error('Failed to fetch app settings');
  return res.json();
};

export const updateAppSettings = async (data: {
  additionalCourseAmount?: number;
  defaultRegistrationFee?: number;
  defaultRegistrationFeeInterieur?: number;
  defaultRegistrationFeeDiaspora?: number;
}) => {
  const res = await authFetch(`${API_BASE_URL}/app-settings`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Failed to update app settings');
  }
  return res.json();
};

// ─── Add course for existing student (Tarif supplémentaire) ─────
export const addCourseForExistingStudent = async (data: {
  courseIds: string[];
  paymentMethod?: string;
  geniusPhone?: string;
  mode?: string;
}) => {
  const res = await authFetch(`${API_BASE_URL}/auth/add-course`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Erreur lors de l\'ajout de la formation');
  }
  return res.json();
};

const api = {
  get: async (path: string) => {
    const res = await authFetch(`${API_BASE_URL}${path}`);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error || 'Request failed');
    }
    return { data: await res.json() };
  },
  post: async (path: string, body?: any) => {
    const res = await authFetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error || 'Request failed');
    }
    return { data: await res.json() };
  },
  put: async (path: string, body?: any) => {
    const res = await authFetch(`${API_BASE_URL}${path}`, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error || 'Request failed');
    }
    return { data: await res.json() };
  },
  delete: async (path: string) => {
    const res = await authFetch(`${API_BASE_URL}${path}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.error || 'Request failed');
    }
    return { data: await res.json() };
  }
};

export default api;
