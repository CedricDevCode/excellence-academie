import { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { CheckCircle, XCircle, ShoppingBag } from 'lucide-react';
const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

export default function ShopCheckoutCallback() {
  const location = useLocation();
  const isSuccess = location.pathname.includes('/success');
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'verifying'>('verifying');

  useEffect(() => {
    const checkStatus = async () => {
      const searchParams = new URLSearchParams(location.search);
      const reference = searchParams.get('reference');

      if (!reference) {
        setStatus(isSuccess ? 'success' : 'error');
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/shop/payment-status/${reference}`, {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!response.ok) throw new Error('Failed to verify payment');
        const data = await response.json();

        if (data.status === 'completed' || data.status === 'success') {
          setStatus('success');
        } else if (['failed', 'cancelled', 'expired'].includes(data.status)) {
          setStatus('error');
        } else {
          // Keep verifying or show pending
          setStatus('success'); // Usually if they are here, it's successful or pending webhook
        }
      } catch (error) {
        console.error('Erreur de vérification', error);
        setStatus(isSuccess ? 'success' : 'error');
      }
    };

    checkStatus();
  }, [location, isSuccess]);

  return (
    <div data-dashboard id="main-content" className="shop-page min-h-screen bg-gray-50 flex items-center justify-center p-3 sm:p-5">
      <div className="max-w-md w-full bg-white rounded shadow-lg p-4 sm:p-6 text-center">
        {status === 'verifying' ? (
          <div>
            <div className="w-12 h-12 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <h2 className="text-lg sm:text-xl font-bold text-primary-800 mb-2">Vérification...</h2>
            <p className="text-gray-600 text-xs sm:text-sm">Veuillez patienter pendant que nous confirmons votre paiement.</p>
          </div>
        ) : status === 'success' ? (
          <div>
            <CheckCircle className="w-14 h-14 text-green-500 mx-auto mb-4" />
            <h2 className="text-xl sm:text-2xl font-bold text-primary-800 mb-3">Commande réussie</h2>
            <p className="text-gray-600 mb-5 text-xs sm:text-sm">
              Votre commande a été traitée avec succès. Vous recevrez un email de confirmation très bientôt.
            </p>
            <p className="text-xs text-gray-500 mb-5">
              Connectez-vous à votre espace pour suivre l'évolution de votre commande.
            </p>
            <div className="flex flex-col gap-2">
              <Link
                to="/my-orders"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded text-xs font-bold transition-colors"
              >
                <ShoppingBag size={16} /> Suivre ma commande
              </Link>
              <Link
                to="/"
                className="inline-block w-full py-2.5 px-4 border-2 border-primary-700 text-primary-700 hover:bg-primary-700 hover:text-white rounded text-xs font-bold transition-colors"
              >
                Retour à l'accueil
              </Link>
            </div>
          </div>
        ) : (
          <div>
            <XCircle className="w-14 h-14 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl sm:text-2xl font-bold text-primary-800 mb-3">Paiement échoué</h2>
            <p className="text-gray-600 mb-5 text-xs sm:text-sm">
              Une erreur est survenue lors du paiement de votre commande. Veuillez réessayer.
            </p>
            <div className="flex flex-col gap-2">
              <Link
                to="/my-orders"
                className="inline-block w-full py-2.5 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded text-xs font-bold transition-colors"
              >
                Voir mes commandes (annuler ou repayer)
              </Link>
              <Link
                to="/shop"
                className="inline-block w-full py-2.5 px-4 border-2 border-primary-700 text-primary-700 hover:bg-primary-700 hover:text-white rounded text-xs font-bold transition-colors"
              >
                Retour à la boutique
              </Link>
              <Link
                to="/"
                className="inline-block w-full py-2.5 px-4 border-2 border-primary-700 text-primary-700 hover:bg-primary-700 hover:text-white rounded text-xs font-bold transition-colors"
              >
                Retour à l'accueil
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
