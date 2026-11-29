import { Loader2, ShieldCheck } from 'lucide-react';
import { useAudit } from '../../hooks/queries';

export default function AuditView() {
  const { data, isLoading } = useAudit();
  const logs = data?.logs || [];

  return (
    <div className="space-y-5">
      <div className="app-card p-5 flex items-center gap-3">
        <ShieldCheck className="text-primary" size={22} />
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">Journal d'audit</h2>
          <p className="text-xs text-muted-foreground mt-1">Traçabilité des actions sensibles (paiements, remises, utilisateurs).</p>
        </div>
      </div>
      <div className="app-card overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Acteur</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Entité</th>
                  <th className="px-4 py-3 font-medium">Détails</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Aucune action enregistrée</td></tr>
                ) : logs.map((log: any) => (
                  <tr key={log.id} className="border-b border-border last:border-0 hover:bg-accent/40">
                    <td className="px-4 py-3 text-xs">{new Date(log.createdAt).toLocaleString('fr-FR')}</td>
                    <td className="px-4 py-3">{log.actorName || 'Système'}</td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">{log.action}</span></td>
                    <td className="px-4 py-3">{log.entity}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[240px]">{log.details || '—'}</td>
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
