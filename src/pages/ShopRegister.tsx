import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, User, Mail, Lock, Phone, Eye, EyeOff, AlertCircle, ShoppingBag } from "lucide-react";
import api from "../utils/api";
import SEOHead from "../components/SEOHead";
import { Button, Input } from "@/components/ui";

export default function ShopRegister() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/checkout';
  const [showPass, setShowPass] = useState(false);
  const [form, setForm] = useState({ prenom: '', nom: '', email: '', password: '', telephone: '', website: '' });
  const [startedAt] = useState(() => Date.now());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.prenom.trim() || !form.nom.trim() || !form.email.trim() || !form.password || !form.telephone.trim()) {
      setError('Tous les champs sont obligatoires.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Adresse email invalide.');
      return;
    }
    if (form.password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (!/^\+?[0-9\s.-]{8,20}$/.test(form.telephone.trim())) {
      setError('Numéro de téléphone invalide.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/register', {
        prenom: form.prenom.trim(),
        nom: form.nom.trim(),
        email: form.email.trim(),
        password: form.password,
        telephone: form.telephone.trim(),
        role: 'STUDENT',
        _hp: form.website,
        _ts: startedAt,
      });
      navigate(redirectTo);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Erreur lors de l\'inscription.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-dashboard id="main-content" className="shop-page min-h-screen bg-gray-50 flex items-center justify-center p-3 sm:p-5">
      <SEOHead
        title="Créer un compte boutique"
        description="Créez votre compte Excellence Académie pour commander et suivre vos achats sur la boutique en ligne."
        url="/shop/register"
        noindex
      />
      <div className="w-full max-w-md">
        <Link to="/student/login" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-primary-600 mb-6 transition-colors">
          <ArrowLeft size={16} /> Retour à la connexion
        </Link>

        <div className="bg-white rounded shadow-lg border border-gray-100 p-4 sm:p-6">
          <div className="text-center mb-5">
            <div className="w-11 h-11 rounded bg-primary-600 flex items-center justify-center mx-auto mb-3 shadow">
              <ShoppingBag size={20} className="text-white" />
            </div>
            <h1 className="text-xl font-bold text-gray-900">Créer un compte boutique</h1>
            <p className="text-gray-500 text-xs mt-1">Pour passer commande et suivre vos achats</p>
          </div>

          {error && (
            <div className="mb-5 bg-red-50 border border-red-200 rounded p-4 flex items-start gap-3" role="alert">
              <AlertCircle size={18} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
              <label htmlFor="shop-website">Site web</label>
              <input id="shop-website" name="website" type="text" tabIndex={-1} autoComplete="off"
                value={form.website} onChange={e => setForm({ ...form, website: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Prénom *" type="text" value={form.prenom} onChange={e => setForm({ ...form, prenom: e.target.value })} placeholder="Jean" />
              <Input label="Nom *" type="text" value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} placeholder="Kouamé" />
            </div>

            <Input label="Email *" type="email" icon={<Mail size={15} />} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="exemple@email.com" />

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Mot de passe *</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type={showPass ? 'text' : 'password'} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
                  placeholder="8 caractères minimum"
                  className="w-full pl-10 pr-10 py-2 border-2 border-gray-200 rounded-lg text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 transition-all" />
                <button type="button" onClick={() => setShowPass(!showPass)} aria-label={showPass ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer">
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <Input label="Téléphone *" type="tel" icon={<Phone size={15} />} value={form.telephone} onChange={e => setForm({ ...form, telephone: e.target.value })} placeholder="07 01 02 03 04" />

            <Button type="submit" variant="primary" size="sm" loading={loading} icon={!loading && <User size={15} />} className="w-full">
              Créer mon compte
            </Button>
          </form>

          <p className="text-center text-gray-500 text-xs mt-5">
            Déjà un compte ?{" "}
            <Link to={`/student/login${redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : ''}`} className="text-primary-600 font-bold hover:text-primary-700">
              Connectez-vous
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
