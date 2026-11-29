import { useMemo, useState } from 'react';
import { useOptions, useAdvanced, useInvalidate } from '../../hooks/queries';
import { createAdvanced } from '../../utils/api';
import { useToast } from '../Toast';
import { ClipboardList, FilePlus2, Loader2, Plus, Trash2 } from 'lucide-react';

type BulletinLine = {
  course: string;
  score: number;
  coefficient: number;
  teacher: string;
};

const emptyLine = (): BulletinLine => ({ course: '', score: 20, coefficient: 1, teacher: '' });

export default function ReportCardsView() {
  const { data: options } = useOptions();
  const { data, isLoading } = useAdvanced('report-cards');
  const invalidate = useInvalidate();
  const { toast } = useToast();

  const [studentId, setStudentId] = useState('');
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [rank, setRank] = useState('');
  const [totalStudents, setTotalStudents] = useState('');
  const [lines, setLines] = useState<BulletinLine[]>([emptyLine()]);
  const [saving, setSaving] = useState(false);

  const validLines = useMemo(
    () => lines.filter((line) => line.course.trim() && line.score >= 0 && line.score <= 20 && line.coefficient > 0),
    [lines],
  );
  const average = useMemo(() => {
    if (!validLines.length) return 0;
    const totalCoefficient = validLines.reduce((sum, line) => sum + line.coefficient, 0);
    const weighted = validLines.reduce((sum, line) => sum + line.score * line.coefficient, 0);
    return Number((weighted / totalCoefficient).toFixed(2));
  }, [validLines]);
  const totalCoefficient = validLines.reduce((sum, line) => sum + line.coefficient, 0);

  const updateLine = (index: number, patch: Partial<BulletinLine>) => {
    setLines((previous) => previous.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const issue = async () => {
    if (!studentId) return toast('error', 'Choisissez un étudiant');
    if (!validLines.length) return toast('error', 'Ajoutez au moins une matière avec une note');

    setSaving(true);
    try {
      await createAdvanced('report-cards', {
        studentId,
        period,
        title: `Bulletin ${period}`,
        lines: validLines.map((line) => ({
          course: line.course.trim(),
          score: line.score,
          maxScore: 20,
          coefficient: line.coefficient,
          teacher: line.teacher.trim() || '—',
        })),
        average,
        ...(rank ? { rank: Number(rank) } : {}),
        ...(totalStudents ? { totalStudents: Number(totalStudents) } : {}),
      });
      toast('success', 'Bulletin enregistré');
      setLines([emptyLine()]);
      setRank('');
      invalidate.all();
    } catch (error: any) {
      toast('error', error?.message || "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  };

  const cards = data?.items || [];

  return (
    <div className="space-y-5">
      <div className="app-card p-5">
        <div className="flex items-start gap-3">
          <ClipboardList className="text-primary mt-0.5" size={18} />
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">Bulletins</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Saisissez les notes matière par matière. La moyenne pondérée se calcule instantanément.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block lg:col-span-2">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Étudiant *</span>
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground outline-none focus:border-primary">
              <option value="">— Choisir un étudiant —</option>
              {(options?.students || []).map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name || 'Sans nom'}{student.matricule ? ` — ${student.matricule}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Période *</span>
            <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground outline-none focus:border-primary" />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Intitulé</span>
            <input value={`Bulletin ${period}`} readOnly
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-muted/50 text-muted-foreground outline-none" />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Rang (optionnel)</span>
            <input type="number" min={1} value={rank} onChange={(e) => setRank(e.target.value)} placeholder="Ex : 3"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Effectif (optionnel)</span>
            <input type="number" min={1} value={totalStudents} onChange={(e) => setTotalStudents(e.target.value)} placeholder="Ex : 42"
              className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
          </label>
        </div>
      </div>

      <div className="app-card p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-semibold">Notes du bulletin</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Note sur 20 · coefficient · enseignant</p>
          </div>
          <button type="button" onClick={() => setLines((previous) => [...previous, emptyLine()])}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-primary text-primary text-xs font-semibold">
            <Plus size={14} /> Ajouter une matière
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2.5 font-semibold">Matière</th>
                <th className="px-3 py-2.5 font-semibold w-28">Note /20</th>
                <th className="px-3 py-2.5 font-semibold w-28">Coefficient</th>
                <th className="px-3 py-2.5 font-semibold">Enseignant</th>
                <th className="px-3 py-2.5 w-12" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={index} className="border-b border-border last:border-0">
                  <td className="px-3 py-2">
                    <input value={line.course} onChange={(e) => updateLine(index, { course: e.target.value })}
                      placeholder="Ex : Droit civil"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                  </td>
                  <td className="px-3 py-2">
                    <input type="number" min={0} max={20} step={0.5} value={line.score}
                      onChange={(e) => updateLine(index, { score: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                  </td>
                  <td className="px-3 py-2">
                    <input type="number" min={1} max={10} step={1} value={line.coefficient}
                      onChange={(e) => updateLine(index, { coefficient: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                  </td>
                  <td className="px-3 py-2">
                    <input value={line.teacher} onChange={(e) => updateLine(index, { teacher: e.target.value })}
                      placeholder="Nom du formateur"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button type="button" onClick={() => setLines((previous) => previous.filter((_, i) => i !== index))}
                      title="Retirer la matière" aria-label="Retirer la matière"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="flex flex-wrap gap-5 text-xs text-muted-foreground">
            <span>{validLines.length} matière{validLines.length > 1 ? 's' : ''}</span>
            <span>Coefficients : {totalCoefficient}</span>
            {rank && totalStudents && <span>Rang : {rank} / {totalStudents}</span>}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Moyenne</span>
            <span className="text-2xl font-bold text-primary">{average.toFixed(2)}/20</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 sticky bottom-3 z-20">
          <button type="button" onClick={() => setLines([emptyLine()])}
            className="px-4 py-2 rounded-lg border border-border text-sm">
            Réinitialiser
          </button>
          <button type="button" onClick={issue} disabled={saving || !studentId || !validLines.length}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <FilePlus2 size={15} />} Enregistrer le bulletin
          </button>
        </div>
      </div>

      <div className="app-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border font-semibold">Bulletins émis</div>
        {isLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3">Étudiant</th>
                  <th>Période</th>
                  <th>Moyenne</th>
                  <th>Rang</th>
                  <th>Émis le</th>
                </tr>
              </thead>
              <tbody>
                {cards.length === 0
                  ? <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Aucun bulletin</td></tr>
                  : cards.map((card: any) => {
                    const student = options?.students?.find((item) => item.id === card.studentId);
                    return (
                      <tr key={card.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3">{student?.name || card.studentId?.slice(0, 8)}</td>
                        <td>{card.period}</td>
                        <td className="font-bold text-primary">{card.average}/20</td>
                        <td className="text-muted-foreground">{card.rank ? `${card.rank}${card.totalStudents ? ` / ${card.totalStudents}` : ''}` : '—'}</td>
                        <td>{new Date(card.issuedAt || card.createdAt).toLocaleDateString('fr-FR')}</td>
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
