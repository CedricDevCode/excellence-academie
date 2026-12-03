import { lazy, Suspense, useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users, Bell, Settings, LogOut, BarChart3, BookOpen, Menu, X,
  Home, CreditCard, FileText, GraduationCap, ChevronRight, ChevronDown,
  CheckCircle, ShoppingCart, Layers, Award, Sparkles, PanelLeftClose, PanelLeftOpen, User, LayoutTemplate,
  Globe, HelpCircle, ShieldCheck, BarChart2, Megaphone, PhoneCall, CalendarClock, MessageSquare, Plus,
  ClipboardCheck, ClipboardList, Target, Receipt, Shield
} from "lucide-react";
import ApexDashboardShell from "../components/dashboard/ApexDashboardShell";
import {
  fetchStats, getMe, logout as apiLogout,
  fetchNotifications, markNotificationRead, markAllNotificationsRead
} from "../utils/api";
import { useLiveNotifications } from "../hooks/useLiveNotifications";
import Skeleton from "../components/ui/Skeleton";

const DashboardView = lazy(() => import("./DashboardView"));
const FormationsView = lazy(() => import("../components/admin/FormationsView"));
const CategoriesView = lazy(() => import("../components/admin/CategoriesView"));
const StudentsView = lazy(() => import("../components/admin/StudentsView"));
const MensualitesView = lazy(() => import("../components/admin/MensualitesView"));
const PaymentsView = lazy(() => import("./PaymentsView"));
const ContractsView = lazy(() => import("../components/admin/ContractsView"));
const ComptaView = lazy(() => import("../components/admin/ComptaView"));
const NotifsView = lazy(() => import("../components/admin/NotifsView"));
const UsersView = lazy(() => import("../components/admin/UsersView"));
const ReportsView = lazy(() => import("../components/admin/ReportsView"));
const TestimonialsView = lazy(() => import("../components/admin/TestimonialsView"));
const ShopProductsView = lazy(() => import("../components/ShopProductsView"));
const ShopOrdersView = lazy(() => import("../components/ShopOrdersView"));
const BannersView = lazy(() => import("../components/BannersView"));
const TeacherSessionsView = lazy(() => import("../components/TeacherSessionsView"));
const BlogAdminView = lazy(() => import("../components/admin/BlogAdminView"));
const MessagesPanel = lazy(() => import("../components/MessagesPanel"));
const SettingsView = lazy(() => import("../components/admin/SettingsView"));
const SiteConfigView = lazy(() => import("../components/admin/SiteConfigView"));
const AttendanceView = lazy(() => import("../components/admin/AttendanceView"));
const ReportCardsView = lazy(() => import("../components/admin/ReportCardsView"));
const QuizManagement = lazy(() => import("../components/admin/QuizManagement"));
const LeadsView = lazy(() => import("../components/admin/LeadsView"));
const InvoicesView = lazy(() => import("../components/admin/InvoicesView"));
const AuditView = lazy(() => import("../components/admin/AuditView"));

const NAV_GROUPS = [
  {
    category: "Administration",
    items: [
      { icon: <Home size={18} />, label: "Tableau de bord", id: "dashboard" },
      { icon: <GraduationCap size={18} />, label: "Formations", id: "courses" },
      { icon: <Layers size={18} />, label: "Catégories", id: "categories" },
      { icon: <Users size={18} />, label: "Étudiants", id: "students" },
      { icon: <CalendarClock size={18} />, label: "Mensualités", id: "mensualites" },
      { icon: <FileText size={18} />, label: "Séances", id: "sessions" },
      { icon: <FileText size={18} />, label: "Contrats", id: "contracts" },
    ]
  },
  {
    category: "Paramètres du site",
    items: [
      { icon: <LayoutTemplate size={18} />, label: "Vue d'ensemble", id: "site_config" },
      { icon: <Megaphone size={18} />, label: "Bannières À la une", id: "home_featured" },
      { icon: <Award size={18} />, label: "Lauréats & Avis", id: "testimonials" },
    ]
  },
  {
    category: "Finances",
    items: [
      { icon: <BarChart3 size={18} />, label: "Comptabilité", id: "compta" },
      { icon: <CreditCard size={18} />, label: "Paiements reçus", id: "payments" },
      { icon: <Receipt size={18} />, label: "Facturation", id: "invoices" },
    ]
  },
  {
    category: "Pédagogie & CRM",
    items: [
      { icon: <ClipboardCheck size={18} />, label: "Présences", id: "attendance" },
      { icon: <ClipboardList size={18} />, label: "Bulletins", id: "report_cards" },
      { icon: <Target size={18} />, label: "Évaluations", id: "evaluations" },
      { icon: <Users size={18} />, label: "Prospects (CRM)", id: "leads" },
    ]
  },
  {
    category: "Blog",
    items: [
      { icon: <BookOpen size={18} />, label: "Articles", id: "blog" },
    ]
  },
  {
    category: "Boutique",
    items: [
      { icon: <ShoppingCart size={18} />, label: "Produits", id: "shop_products" },
      { icon: <ShoppingCart size={18} />, label: "Commandes", id: "shop_orders" },
      { icon: <ShoppingCart size={18} />, label: "Bannières boutique", id: "shop_banners" },
    ]
  },
  {
    category: "Système",
    items: [
      { icon: <Users size={18} />, label: "Utilisateurs", id: "users" },
      { icon: <Bell size={18} />, label: "Notifications", id: "notifs" },
      { icon: <FileText size={18} />, label: "Rapports", id: "reports" },
      { icon: <Settings size={18} />, label: "Paramètres généraux", id: "settings" },
      { icon: <Shield size={18} />, label: "Journal d'audit", id: "audit" },
    ]
  }
];

const TAB_TITLES: Record<string, string> = {
  dashboard: "Tableau de bord",
  courses: "Formations",
  categories: "Catégories",
  students: "Étudiants",
  mensualites: "Mensualités",
  payments: "Paiements",
  contracts: "Contrats",
  compta: "Comptabilité",
  sessions: "Séances",
  notifs: "Notifications",
  messages: "Messages",
  users: "Utilisateurs",
  reports: "Rapports",
  testimonials: "Lauréats & Avis",
  shop_products: "Produits",
  shop_orders: "Commandes",
  shop_banners: "Bannières boutique",
  home_featured: "Bannières À la une",
  blog: "Blog",
  settings: "Paramètres généraux",
  site_config: "Paramètres du site",
  attendance: "Présences",
  report_cards: "Bulletins",
  evaluations: "Évaluations",
  leads: "Prospects (CRM)",
  invoices: "Facturation",
  audit: "Journal d'audit",
  "site_config:hero": "Hero & En-tête (Accueil)",
  "site_config:stats": "Statistiques (Accueil)",
  "site_config:how": "Comment ça marche (Accueil)",
  "site_config:atouts": "Pourquoi nous ? (Accueil)",
  "site_config:admis": "Lauréats & Admis (Accueil)",
  "site_config:catalogue": "Catalogue & Formations (Accueil)",
  "site_config:testimonials": "Témoignages (Accueil)",
  "site_config:cta": "Appel à l'action (Accueil)",
};

export default function AdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() => urlTab || localStorage.getItem('adminTab') || 'dashboard');
  const [showWelcome, setShowWelcome] = useState(true);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      setShowWelcome(true);
      const timer = setTimeout(() => setShowWelcome(false), 4000);
      return () => clearTimeout(timer);
    } else {
      setShowWelcome(false);
    }
  }, [activeTab]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [apiStats, setApiStats] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    getMe()
      .then(user => {
        setCurrentUser(user);
        localStorage.setItem("user", JSON.stringify(user));
        if (user.role !== 'ADMIN') {
          navigate('/student/login');
          return;
        }
        setAuthChecked(true);
      })
      .catch(() => {
        navigate('/student/login');
      });
  }, [navigate]);

  const loadStats = () => {
    fetchStats()
      .then(data => setApiStats(data))
      .catch(err => console.error("Erreur de chargement des stats", err));
  };

  useEffect(() => {
    if (!authChecked) return;
    localStorage.setItem('adminTab', activeTab);
    if (searchParams.get('tab') !== activeTab) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
    if (activeTab === 'dashboard' || activeTab === 'reports') loadStats();
  }, [authChecked, activeTab, searchParams, setSearchParams]);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && tab !== activeTab) setActiveTab(tab);
  }, [searchParams]);

  useLiveNotifications((newNotif) => {
    setNotifications(prev => prev.some(n => n.id === newNotif.id) ? prev : [newNotif, ...prev]);
  });

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error('Erreur marquage notifications lues :', err);
    }
  };

  const handleMarkSingleRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
    } catch (err) {
      console.error('Erreur marquage notification lue :', err);
    }
  };

  useEffect(() => { fetchNotifications().then(setNotifications).catch(() => { }); }, []);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const handleLogout = async () => {
    localStorage.removeItem("user");
    try {
      await apiLogout();
    } catch (e) { /* ignore */ }
    navigate('/student/login');
  };

  if (!authChecked) {
    return (
      <div className="flex h-screen items-center justify-center bg-surface-50">
        <div className="w-full max-w-sm space-y-4 p-6">
          <div className="flex items-center gap-4">
            <Skeleton variant="circular" className="w-12 h-12 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton variant="text" className="h-4 w-3/4" />
              <Skeleton variant="text" className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton variant="card" className="h-32" />
          <div className="flex gap-4">
            <Skeleton variant="text" className="h-8 w-1/3" />
            <Skeleton variant="text" className="h-8 w-1/3" />
            <Skeleton variant="text" className="h-8 w-1/3" />
          </div>
          <p className="text-gray-500 text-sm text-center">Vérification de l'authentification...</p>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return <DashboardView apiStats={apiStats} onViewAll={() => setActiveTab('students')} />;
      case 'attendance': return <AttendanceView />;
      case 'report_cards': return <ReportCardsView />;
      case 'evaluations': return <QuizManagement />;
      case 'leads': return <LeadsView />;
      case 'invoices': return <InvoicesView />;
      case 'audit': return <AuditView />;
      case 'courses': return <FormationsView />;
      case 'categories': return <CategoriesView />;
      case 'students': return <StudentsView />;
case 'mensualites': return <MensualitesView />;
      case 'payments': return <PaymentsView />;
      case 'contracts': return <ContractsView />;
      case 'compta': return <ComptaView />;
      case 'sessions': return <TeacherSessionsView />;
      case 'notifs': return <NotifsView />;
      case 'messages': return <MessagesPanel embedded />;
      case 'users': return <UsersView />;
      case 'reports': return <ReportsView apiStats={apiStats} />;
      case 'testimonials': return <TestimonialsView />;
      case 'shop_products': return <ShopProductsView />;
      case 'shop_orders': return <ShopOrdersView />;
      case 'shop_banners': return <BannersView mode="shop" />;
      case 'home_featured': return <BannersView mode="homepage" />;
      case 'blog': return <BlogAdminView />;
      case 'site_config': return <SiteConfigView />;
      case 'settings': return <SettingsView currentUser={currentUser} onRefresh={() => getMe().then(setCurrentUser)} />;
      default:
        if (activeTab.startsWith('site_config:')) {
          const subTab = activeTab.replace('site_config:', '');
          return <SiteConfigView initialTab={subTab} />;
        }
        return <DashboardView apiStats={apiStats} onViewAll={() => setActiveTab('students')} />;
    }
  };

  const welcome = showWelcome && activeTab === 'dashboard' ? (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="mb-6 border-b border-border pb-5"
    >
      <p className="text-[11px] font-semibold text-primary tracking-[0.06em] mb-1.5">
        {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </p>
      <h2 className="font-display font-extrabold text-foreground text-3xl sm:text-4xl tracking-tight leading-[1.05]">
        Bonjour {currentUser?.name?.split(" ")[0] || "Admin"}<span className="text-primary">.</span>
      </h2>
    </motion.div>
  ) : undefined;

  return (
    <ApexDashboardShell
      title={TAB_TITLES[activeTab] || "Tableau de bord"}
      subtitle="Vue d’ensemble de votre activité"
      user={currentUser}
      navGroups={NAV_GROUPS}
      activeId={activeTab}
      onSelect={setActiveTab}
      notifications={notifications}
      unreadCount={unreadCount}
      onMarkAllRead={handleMarkAllRead}
      onMarkRead={handleMarkSingleRead}
      onOpenNotifications={() => setActiveTab('notifs')}
      onProfile={() => {
        localStorage.setItem('adminSettingsTab', 'account');
        setActiveTab('settings');
      }}
      onLogout={handleLogout}
      primaryAction={{ label: "Nouvelle inscription", onClick: () => setActiveTab('students'), icon: <Plus size={14} /> }}
      extraNav={(
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            aria-current={activeTab === 'messages' ? 'page' : undefined}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all ${activeTab === 'messages' ? 'bg-sidebar-accent text-sidebar-primary' : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'}`}
          >
            <MessageSquare size={18} className="shrink-0" />
            <span className="flex-1 text-start">Messages</span>
          </button>
          <a href="/bibliotheque" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-all hover:bg-sidebar-accent/50 hover:text-sidebar-foreground">
            <BookOpen size={18} className="shrink-0" />
            <span className="flex-1 text-start">Bibliothèque</span>
          </a>
        </div>
      )}
      welcome={welcome}
    >
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
      >
        <Suspense fallback={<div className="flex items-center justify-center py-12"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>}>
          {renderContent()}
        </Suspense>
      </motion.div>
    </ApexDashboardShell>
  );
}
