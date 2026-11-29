import { useOptions, useAdvanced, useInvalidate } from '../../hooks/queries';
import { convertLead } from '../../utils/api';
import { useToast } from '../Toast';
import { UserCheck, Plus, Search, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { createAdvanced } from '../../utils/api';

export default function LeadsView() {
  const { data: options } = useOptions();
  const { data, isLoading } = useAdvanced('leads');
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [converting, setConverting] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({ source: 'site', status: 'NEW' });
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const convert = async (id: string) => {
    setConverting(id);
    try {
      const result = await convertLead(id);
      toast('success', `Prospect converti en étudiant : ${result.user.name}`);
      invalidate.all();
    } catch (error: any) {
      toast('error', error?.message || 'Erreur lors de la conversion');
    } finally {
      setConverting(null);
    }
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await createAdvanced('leads', form);
      toast('success', 'Prospect ajouté');
      setShowForm(false); setForm({ source: 'site', status: 'NEW' });
      invalidate.all();
    } catch (error: any) {
      toast('error', error?.message || "Erreur lors de l'ajout");
    } finally { setSaving(false); }
  };

  const rows = (data?.items || []).filter((l: any) =>
    !search || [l.name, l.email, l.phone, l.city].some((v) => String(v || '').toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div className="space-y-5">
      <div className="app-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">CRM — Prospects</h2>
          <p className="text-xs text-muted-foreground mt-1">Un clic pour transformer un prospect en compte étudiant réel.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher..."
              className="pl-9 pr-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
          </div>
          <button type="button" onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
            <Plus size={15} /> Ajouter
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={create} className="app-card p-5 grid gap-4 sm:grid-cols-2">
          {[
            { name: 'name', label: 'Nom complet' },
            { name: 'email', label: 'Email' },
            { name: 'phone', label: 'Téléphone' },
            { name: 'city', label: 'Ville' },
          ].map((f) => (
            <label key={f.name} className="block">
              <span className="block text-xs font-semibold text-muted-foreground mb-1.5">{f.label}</span>
              <input value={form[f.name] || ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
            </label>
          ))}
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Source</span>
            <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
              <option value="site">Site web</option><option value="whatsapp">WhatsApp</option>
              <option value="referral">Recommandation</option><option value="manual">Manuel</option>
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Formation visée</span>
            <select value={form.courseId || ''} onChange={(e) => setForm({ ...form, courseId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
              <option value="">— Aucune —</option>
              {(options?.courses || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" disabled={saving}
              className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}

      <div className="app-card overflow-hidden">
        {isLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3">Nom</th><th>Contact</th><th>Ville</th><th>Source</th><th>Statut</th><th className="text-right">Action</th>
              </tr></thead>
              <tbody>
                {rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Aucun prospect</td></tr>
                  : rows.map((lead: any) => (
                    <tr key={lead.id} className="border-b border-border last:border-0 hover:bg-accent/40">
                      <td className="px-4 py-3 font-medium">{lead.name}</td>
                      <td className="text-xs text-muted-foreground">{lead.email || lead.phone || '—'}</td>
                      <td>{lead.city || '—'}</td>
                      <td>{lead.source}</td>
                      <td><span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">{lead.status}</span></td>
                      <td className="px-4 py-3 text-right">
                        {lead.status === 'CONVERTED' ? (
                          <span className="text-xs text-success font-semibold">✓ Converti</span>
                        ) : (
                          <button type="button" onClick={() => convert(lead.id)} disabled={converting === lead.id}
                            title="Convertir en étudiant"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-primary text-primary text-xs font-semibold hover:bg-primary/10 disabled:opacity-50">
                            {converting === lead.id ? <Loader2 size={13} className="animate-spin" /> : <UserCheck size={13} />} Convertir
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
