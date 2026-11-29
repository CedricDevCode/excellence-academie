import { useState } from 'react';
import { Plus, Trash2, Search, Loader2 } from 'lucide-react';
import { useAdvanced, useInvalidate, useOptions } from '../../hooks/queries';
import { createAdvanced, deleteAdvanced, type AdvancedModule } from '../../utils/api';
import { useToast } from '../Toast';

type Field = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'textarea' | 'student' | 'course' | 'status' | 'source' | 'attendance' | 'bool' | 'json';
  placeholder?: string;
  options?: Array<{ value: string; label: string }>;
};

type Props = {
  module: AdvancedModule;
  title: string;
  description: string;
  columns: Array<{ key: string; label: string; render?: (row: any) => React.ReactNode }>;
  fields: Field[];
  searchKeys?: string[];
  defaultValues?: Record<string, string>;
  onBeforeCreate?: (payload: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>;
};

const STATUS_OPTIONS = [
  { value: 'NEW', label: 'Nouveau' },
  { value: 'CONTACTED', label: 'Contacté' },
  { value: 'QUALIFIED', label: 'Qualifié' },
  { value: 'CONVERTED', label: 'Converti' },
  { value: 'LOST', label: 'Perdu' },
];
const ATTENDANCE_OPTIONS = [
  { value: 'PRESENT', label: 'Présent' },
  { value: 'ABSENT', label: 'Absent' },
  { value: 'RETARD', label: 'En retard' },
  { value: 'EXCUSE', label: 'Excusé' },
];
const SOURCE_OPTIONS = [
  { value: 'site', label: 'Site web' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'referral', label: 'Recommandation' },
  { value: 'manual', label: 'Manuel' },
];

export default function AdvancedView({
  module,
  title,
  description,
  columns,
  fields,
  searchKeys = [],
  defaultValues = {},
  onBeforeCreate,
}: Props) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, string>>(defaultValues);
  const [saving, setSaving] = useState(false);
  const { data, isLoading, isFetching } = useAdvanced(module);
  const { data: options } = useOptions();
  const invalidate = useInvalidate();
  const { toast } = useToast();

  const rows: any[] = data?.items || [];
  const visible = search.trim()
    ? rows.filter((row) =>
        searchKeys.some((k) => String(row[k] ?? '').toLowerCase().includes(search.toLowerCase())) ||
        Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(search.toLowerCase())),
      )
    : rows;

  const studentOptions = (options?.students || []).map((s) => ({
    value: s.id,
    label: `${s.name || 'Sans nom'}${s.matricule ? ` — ${s.matricule}` : ''}`,
  }));
  const courseOptions = (options?.courses || []).map((c) => ({ value: c.id, label: c.title }));

  const selectOptionsFor = (field: Field) => {
    if (field.options) return field.options;
    switch (field.type) {
      case 'student': return studentOptions;
      case 'course': return courseOptions;
      case 'status': return STATUS_OPTIONS;
      case 'attendance': return ATTENDANCE_OPTIONS;
      case 'source': return SOURCE_OPTIONS;
      case 'bool': return [{ value: 'true', label: 'Oui' }, { value: 'false', label: 'Non' }];
      default: return [];
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      for (const field of fields) {
        let value: string | number | boolean = form[field.name] || '';
        if (value === undefined || value === '') continue;
        if (field.type === 'number') value = Number(value);
        if (field.type === 'bool') value = value === 'true';
        if (field.type === 'json' && typeof value === 'string') {
          try { value = JSON.parse(value); } catch { /* on garde la chaîne */ }
        }
        payload[field.name] = value;
      }
      const finalPayload = onBeforeCreate ? await onBeforeCreate(payload) : payload;
      await createAdvanced(module, finalPayload);
      toast('success', 'Élément enregistré avec succès');
      setShowForm(false);
      setForm(defaultValues);
      invalidate.all();
    } catch (error: any) {
      toast('error', error?.message || 'Erreur lors de l’enregistrement');
    } finally {
      setSaving(false);
    }
  };

  const renderField = (field: Field) => {
    const label = (
      <span className="block text-xs font-semibold text-muted-foreground mb-1.5">{field.label}</span>
    );
    const cls = 'w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground outline-none focus:border-primary';

    if (['student', 'course', 'status', 'attendance', 'source', 'bool'].includes(field.type || '')) {
      return (
        <label key={field.name} className="block">
          {label}
          <select value={form[field.name] || ''} onChange={(e) => setForm({ ...form, [field.name]: e.target.value })} className={cls}>
            <option value="">— Choisir —</option>
            {selectOptionsFor(field).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      );
    }
    if (field.type === 'textarea' || field.type === 'json') {
      return (
        <label key={field.name} className="block">
          {label}
          <textarea rows={field.type === 'json' ? 5 : 3} value={form[field.name] || ''} placeholder={field.placeholder}
            onChange={(e) => setForm({ ...form, [field.name]: e.target.value })} className={`${cls} font-mono text-xs`} />
        </label>
      );
    }
    return (
      <label key={field.name} className="block">
        {label}
        <input type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          value={form[field.name] || ''} placeholder={field.placeholder}
          onChange={(e) => setForm({ ...form, [field.name]: e.target.value })} className={cls} />
      </label>
    );
  };

  return (
    <div className="space-y-5">
      <div className="app-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher..."
              className="pl-9 pr-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground outline-none focus:border-primary" />
          </div>
          <button type="button" onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
            <Plus size={15} /> Ajouter
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="app-card p-5 grid gap-4 sm:grid-cols-2">
          {fields.map(renderField)}
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" disabled={saving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
              {saving && <Loader2 size={14} className="animate-spin" />} Enregistrer
            </button>
          </div>
        </form>
      )}

      <div className="app-card overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary" /></div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                    {columns.map((col) => <th key={col.key} className="px-4 py-3 font-medium">{col.label}</th>)}
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 ? (
                    <tr><td colSpan={columns.length + 1} className="px-4 py-10 text-center text-muted-foreground">Aucune donnée</td></tr>
                  ) : visible.map((row) => (
                    <tr key={row.id} className="border-b border-border last:border-0 hover:bg-accent/40 transition-colors">
                      {columns.map((col) => (
                        <td key={col.key} className="px-4 py-3">{col.render ? col.render(row) : String(row[col.key] ?? '—')}</td>
                      ))}
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={async () => {
                          if (!window.confirm('Supprimer cet élément ?')) return;
                          try {
                            await deleteAdvanced(module, row.id);
                            toast('success', 'Élément supprimé');
                            invalidate.all();
                          } catch (error: any) {
                            toast('error', error?.message || 'Erreur lors de la suppression');
                          }
                        }} title="Supprimer" aria-label="Supprimer"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-destructive transition-colors">
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {isFetching && !isLoading && <div className="px-4 py-1 text-[10px] text-muted-foreground">Mise à jour...</div>}
          </>
        )}
      </div>
    </div>
  );
}
