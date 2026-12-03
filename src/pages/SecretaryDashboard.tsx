import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, Clock, DollarSign, Bell, Loader2, ShoppingCart, BookOpen, MessageSquare, Plus } from "lucide-react";
import { getMe, logout as apiLogout, fetchNotifications, markNotificationRead, markAllNotificationsRead } from "../utils/api";
import TeacherSessionsView from "../components/TeacherSessionsView";
import TeacherSalariesView from "../components/TeacherSalariesView";
import ShopProductsView from "../components/ShopProductsView";
import ShopOrdersView from "../components/ShopOrdersView";
import MessagesPanel from "../components/MessagesPanel";
import ApexDashboardShell from "../components/dashboard/ApexDashboardShell";
import { useLiveNotifications } from "../hooks/useLiveNotifications";
import { useToast } from "../components/Toast";

const NAV_ITEMS = [
  { icon: <Clock size={18} />, label: "Séances & Salaires", id: "sessions" },
  { icon: <Bell size={18} />, label: "Notifications", id: "notifs" },
  { icon: <ShoppingCart size={18} />, label: "Boutique (Produits)", id: "shop_products" },
  { icon: <ShoppingCart size={18} />, label: "Boutique (Commandes)", id: "shop_orders" },
];

export default function SecretaryDashboard() {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("sessions");
  const [secSessionsTab, setSecSessionsTab] = useState(() => localStorage.getItem('secSessionsTab') || 'sessions');
  const [notifs, setNotifs] = useState<any[]>([]);
  const { toast } = useToast();

  useLiveNotifications((newNotif) => {
    setNotifs(prev => prev.some(n => n.id === newNotif.id) ? prev : [newNotif, ...prev]);
  });

  useEffect(() => {
    fetchNotifications().then(setNotifs).catch(() => {});
  }, []);

  useEffect(() => {
    getMe().then(u => {
      if (!u || u.role !== 'SECRETARY') { navigate('/'); return; }
      setCurrentUser(u);
    }).catch(() => navigate('/')).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    localStorage.setItem('secSessionsTab', secSessionsTab);
  }, [secSessionsTab]);

  const handleLogout = async () => {
    await apiLogout();
    navigate('/');
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
    } catch {
      toast('error', 'Erreur lors du marquage de la notification');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifs(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch {
      toast('error', 'Erreur lors du marquage des notifications');
    }
  };

  if (loading) return (
    <div className="flex h-screen items-center justify-center bg-surface-50">
      <div className="text-center">
        <Loader2 size={32} className="animate-spin text-[#c97e00] mx-auto mb-4" />
        <p className="text-gray-500 text-sm">Chargement...</p>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'sessions':
        return (
          <div className="space-y-6">
            <div className="bg-white rounded shadow-sm border border-gray-100 p-1 flex gap-1 w-fit">
              <button onClick={() => setSecSessionsTab('sessions')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${secSessionsTab === 'sessions' ? 'bg-gradient-hero text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-surface-50'}`}>
                <Clock size={16} /> Séances
              </button>
              <button onClick={() => setSecSessionsTab('salaries')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${secSessionsTab === 'salaries' ? 'bg-gradient-hero text-white shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-surface-50'}`}>
                <DollarSign size={16} /> Salaires
              </button>
            </div>
            {secSessionsTab === 'salaries' ? <TeacherSalariesView /> : <TeacherSessionsView />}
          </div>
        );
      case 'notifs': return <NotifsView notifs={notifs} onMarkRead={handleMarkRead} />;
      case 'messages': return <MessagesPanel embedded />;
      case 'shop_products': return <ShopProductsView />;
      case 'shop_orders': return <ShopOrdersView />;
      default: return <TeacherSessionsView />;
    }
  };

  return (
    <ApexDashboardShell
      title="Secrétariat"
      subtitle={`Excellence Académie • ${new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}`}
      section="Secrétariat"
      user={currentUser}
      navGroups={[{ category: "Administration", items: NAV_ITEMS }]}
      activeId={activeTab}
      onSelect={setActiveTab}
      notifications={notifs}
      unreadCount={notifs.filter((n: any) => !n.isRead).length}
      onMarkAllRead={handleMarkAllRead}
      onMarkRead={handleMarkRead}
      onOpenNotifications={() => setActiveTab('notifs')}
      onLogout={handleLogout}
      primaryAction={{ label: "Nouvelle vente", onClick: () => setActiveTab('shop_products'), icon: <Plus size={14} /> }}
      extraNav={(
        <div className="space-y-0.5">
          <button type="button" onClick={() => setActiveTab('messages')} aria-current={activeTab === 'messages' ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all ${activeTab === 'messages' ? 'bg-sidebar-accent text-sidebar-primary' : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'}`}>
            <MessageSquare size={18} /> <span className="flex-1 text-start">Messages</span>
          </button>
          <a href="/bibliotheque" className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground">
            <BookOpen size={18} /> <span className="flex-1 text-start">Bibliothèque</span>
          </a>
        </div>
      )}
      welcome={(
        <div className="mb-6 rounded-lg bg-gradient-accent p-6 text-accent-foreground">
          <h2 className="font-display text-xl font-bold">Bon retour parmi nous, {currentUser?.name?.split(" ")[0] || "Secrétaire"} !</h2>
        </div>
      )}
    >
      {renderContent()}
    </ApexDashboardShell>
  );
}

function NotifsView({ notifs, onMarkRead }: { notifs: any[]; onMarkRead: (id: string) => void }) {
  return (
    <div className="bg-white rounded shadow-sm border border-gray-100">
      <div className="p-6 border-b border-gray-100">
        <h2 className="font-black text-gray-900 flex items-center gap-2"><Bell size={18} className="text-[#c97e00]" /> Notifications</h2>
      </div>
      <div className="divide-y divide-gray-100">
        {notifs.length === 0 ? (
          <div className="p-6 text-center text-gray-400 text-sm">Aucune notification</div>
        ) : (
          notifs.map((n: any) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${!n.isRead ? 'bg-primary-50/50' : ''}`}>
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${!n.isRead ? 'font-bold text-gray-900' : 'text-gray-600'}`}>{n.title}</p>
                <p className="text-xs text-gray-400 mt-0.5">{n.message}</p>
                <p className="text-xs text-gray-300 mt-1">{new Date(n.createdAt).toLocaleDateString('fr-FR')}</p>
              </div>
              {!n.isRead && (
                <button onClick={() => onMarkRead(n.id)} className="text-xs text-[#c97e00] font-semibold hover:underline shrink-0">Marquer lue</button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

