import { useEffect, useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { useAdvanced, useOptions, useInvalidate } from '../../hooks/queries';
import { createAdvanced, nextInvoiceNumber } from '../../utils/api';
import { useToast } from '../Toast';

export default function InvoicesView() {
  const { data, isLoading } = useAdvanced('invoices');
  const { data: options } = useOptions();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [number, setNumber] = useState('');
  const [form, setForm] = useState<Record<string, string>>({ status: 'PAID' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (showForm) nextInvoiceNumber().then((r) => setNumber(r.number)).catch(() => {});
  }, [showForm]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createAdvanced('invoices', { ...form, number, amount: Number(form.amount) });
      toast('success', `Facture ${number} créée`);
      setShowForm(false); setForm({ status: 'PAID' }); setNumber('');
      invalidate.all();
    } catch (error: any) {
      toast('error', error?.message || "Erreur lors de la création");
    } finally { setSaving(false); }
  };

  const rows = data?.items || [];

  return (
    <div className="space-y-5">
      <div className="app-card p-5 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">Facturation</h2>
          <p className="text-xs text-muted-foreground mt-1">Numérotation automatique et sélection de l'étudiant depuis la base.</p>
        </div>
        <button type="button" onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
          <Plus size={15} /> Nouvelle facture
        </button>
      </div>

      {showForm && (
        <form onSubmit={create} className="app-card p-5 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Numéro (auto)</span>
            <input value={number} readOnly className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-muted text-foreground font-mono" />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Montant (FCFA)</span>
            <input type="number" value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
          </label>
          <label className="block sm:col-span-2">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Étudiant</span>
            <select value={form.userId || ''} onChange={(e) => setForm({ ...form, userId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary">
              <option value="">— Choisir un étudiant —</option>
              {(options?.students || []).map((s) => (
                <option key={s.id} value={s.id}>{s.name || 'Sans nom'}{s.matricule ? ` — ${s.matricule}` : ''}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Statut</span>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
              <option value="PAID">Payée</option><option value="PARTIAL">Partielle</option>
              <option value="UNPAID">Impayée</option><option value="CANCELLED">Annulée</option>
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Échéance</span>
            <input type="date" value={form.dueAt || ''} onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" disabled={saving || !form.userId || !form.amount}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
              {saving && <Loader2 size={14} className="animate-spin" />} Créer la facture
            </button>
          </div>
        </form>
      )}

      <div className="app-card overflow-hidden">
        {isLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3">Numéro</th><th>Étudiant</th><th>Montant</th><th>Statut</th><th>Émise le</th>
              </tr></thead>
              <tbody>
                {rows.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Aucune facture</td></tr>
                  : rows.map((inv: any) => {
                    const student = options?.students?.find((s) => s.id === inv.userId);
                    return (
                      <tr key={inv.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 font-mono font-semibold">{inv.number}</td>
                        <td>{student?.name || inv.userId?.slice(0, 8)}</td>
                        <td className="font-bold">{Number(inv.amount).toLocaleString('fr-FR')} F</td>
                        <td><span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">{inv.status}</span></td>
                        <td>{new Date(inv.issuedAt || inv.createdAt).toLocaleDateString('fr-FR')}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
