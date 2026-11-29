import { useEffect, useState } from 'react';
import { ChevronLeft, Download, Loader2, BarChart3, Trophy, Target } from 'lucide-react';
import { fetchQuizResults } from '../../utils/api';
import { useToast } from '../Toast';

export default function QuizResultsView({ quizId, onBack }: { quizId: string; onBack: () => void }) {
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchQuizResults(quizId)
      .then(setData)
      .catch(() => toast('error', 'Erreur lors du chargement des résultats'))
      .finally(() => setLoading(false));
  }, [quizId]);

  const exportCsv = async () => {
    try {
      const csv = await fetchQuizResults(quizId, true) as unknown as string;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `resultats-evaluation-${quizId}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch { toast('error', 'Erreur lors de l’export'); }
  };

  const rows = data?.rows || [];
  const stats = data?.stats || { count: 0, average: 0, successRate: 0 };

  return (
    <div className="space-y-5">
      <div className="app-card p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} title="Retour" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"><ChevronLeft size={18} /></button>
          <div>
            <h2 className="font-display text-lg font-bold">Résultats de l’évaluation</h2>
            <p className="text-xs text-muted-foreground">{stats.count} tentative(s) enregistrée(s)</p>
          </div>
        </div>
        <button type="button" onClick={exportCsv}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-semibold">
          <Download size={14} /> Exporter CSV
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Moyenne', value: `${stats.average}/20`, icon: <BarChart3 size={18} /> },
          { label: 'Taux de réussite', value: `${stats.successRate}%`, icon: <Target size={18} /> },
          { label: 'Tentatives', value: stats.count, icon: <Trophy size={18} /> },
        ].map((card) => (
          <div key={card.label} className="app-card p-5 flex items-center gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">{card.icon}</span>
            <div><p className="text-xs text-muted-foreground">{card.label}</p><p className="text-xl font-bold">{card.value}</p></div>
          </div>
        ))}
      </div>

      <div className="app-card overflow-hidden">
        {loading ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3">Étudiant</th><th>Score</th><th>Résultat</th><th>Statut</th><th>Début</th><th>Soumis le</th><th>Durée</th>
              </tr></thead>
              <tbody>
                {rows.length === 0 ? <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">Aucun résultat</td></tr>
                  : rows.map((row: any) => (
                    <tr key={row.id} className="border-b border-border last:border-0 hover:bg-accent/40">
                      <td className="px-4 py-3">
                        <p className="font-medium">{row.etudiant.name || 'Sans nom'}</p>
                        <p className="text-xs text-muted-foreground">{row.etudiant.matricule || row.etudiant.email}</p>
                      </td>
                      <td className="font-bold">{Number(row.score || 0).toFixed(2)}/{Number(row.scoreMax || 0).toFixed(2)}</td>
                      <td>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${row.reussi ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}`}>
                          {row.reussi ? 'Réussi' : 'Échoué'}
                        </span>
                      </td>
                      <td>{row.statut}</td>
                      <td className="text-xs text-muted-foreground">{new Date(row.debutReel).toLocaleString('fr-FR')}</td>
                      <td className="text-xs text-muted-foreground">{row.soumisLe ? new Date(row.soumisLe).toLocaleString('fr-FR') : '—'}</td>
                      <td className="text-xs">{Math.floor(row.dureeUtiliseeSec / 60)} min {row.dureeUtiliseeSec % 60} s</td>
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
