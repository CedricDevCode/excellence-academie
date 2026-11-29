import { useState } from 'react';
import { Plus, Trash2, GripVertical } from 'lucide-react';
import { useAdvanced, useOptions, useInvalidate } from '../../hooks/queries';
import { createAdvanced } from '../../utils/api';
import { useToast } from '../Toast';

type Question = { id: string; question: string; options: string[]; correctIndex: number; points: number };

export default function ExamsView() {
  const { data, isLoading } = useAdvanced('exams');
  const { data: options } = useOptions();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const [showBuilder, setShowBuilder] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [durationMin, setDurationMin] = useState(30);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [saving, setSaving] = useState(false);

  const addQuestion = () => {
    setQuestions((prev) => [...prev, {
      id: `q${prev.length + 1}-${Date.now().toString(36)}`,
      question: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      points: 1,
    }]);
  };

  const updateQuestion = (index: number, patch: Partial<Question>) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const save = async () => {
    if (!title.trim()) return toast('error', 'Le titre est requis');
    if (questions.length === 0) return toast('error', 'Ajoutez au moins une question');
    if (questions.some((q) => !q.question.trim() || q.options.some((o) => !o.trim()))) {
      return toast('error', 'Remplissez toutes les questions et options');
    }
    setSaving(true);
    try {
      await createAdvanced('exams', {
        title,
        description,
        courseId: courseId || undefined,
        durationMin,
        questions,
        isPublished: true,
      });
      toast('success', 'Examen créé et publié');
      setTitle(''); setDescription(''); setCourseId(''); setDurationMin(30); setQuestions([]);
      setShowBuilder(false);
      invalidate.all();
    } catch (error: any) {
      toast('error', error?.message || 'Erreur lors de la création');
    } finally {
      setSaving(false);
    }
  };

  const exams = data?.items || [];

  return (
    <div className="space-y-5">
      <div className="app-card p-5 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">Examens blancs & QCM</h2>
          <p className="text-xs text-muted-foreground mt-1">Constructeur de questionnaires avec correction automatique.</p>
        </div>
        <button type="button" onClick={() => setShowBuilder((v) => !v)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
          <Plus size={15} /> Nouveau questionnaire
        </button>
      </div>

      {showBuilder && (
        <div className="app-card p-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Titre du questionnaire</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: QCM Droit constitutionnel"
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Description</span>
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Formation associée</span>
              <select value={courseId} onChange={(e) => setCourseId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary">
                <option value="">— Aucune —</option>
                {(options?.courses || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Durée (minutes)</span>
              <input type="number" min={1} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
            </label>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Questions ({questions.length})</h3>
              <button type="button" onClick={addQuestion}
                className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                <Plus size={14} /> Ajouter une question
              </button>
            </div>
            {questions.map((q, qi) => (
              <div key={q.id} className="rounded-lg border border-border p-4 space-y-3 bg-muted/20">
                <div className="flex items-center gap-2">
                  <GripVertical size={15} className="text-muted-foreground" />
                  <span className="text-xs font-bold text-muted-foreground">Question {qi + 1}</span>
                  <button type="button" onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qi))}
                    className="ms-auto text-muted-foreground hover:text-destructive" title="Supprimer la question">
                    <Trash2 size={14} />
                  </button>
                </div>
                <input value={q.question} onChange={(e) => updateQuestion(qi, { question: e.target.value })}
                  placeholder="Énoncé de la question"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => (
                    <label key={oi} className={`flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer ${q.correctIndex === oi ? 'border-success bg-success/10' : 'border-border bg-background'}`}>
                      <input type="radio" name={`correct-${q.id}`} checked={q.correctIndex === oi}
                        onChange={() => updateQuestion(qi, { correctIndex: oi })} className="accent-[var(--primary)]" />
                      <span className="text-xs font-medium me-2">{String.fromCharCode(65 + oi)}.</span>
                      <input value={opt} onChange={(e) => updateQuestion(qi, {
                        options: q.options.map((o, i) => (i === oi ? e.target.value : o)),
                      })} placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                        className="flex-1 bg-transparent text-sm outline-none" />
                    </label>
                  ))}
                </div>
                <label className="block w-32">
                  <span className="block text-[10px] text-muted-foreground mb-1">Points</span>
                  <input type="number" min={1} value={q.points} onChange={(e) => updateQuestion(qi, { points: Number(e.target.value) })}
                    className="w-full px-2 py-1 text-sm rounded-lg border border-border bg-background outline-none" />
                </label>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowBuilder(false)} className="px-4 py-2 rounded-lg border border-border text-sm">Annuler</button>
            <button type="button" onClick={save} disabled={saving}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
              {saving && <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              Publier le questionnaire
            </button>
          </div>
        </div>
      )}

      <div className="app-card overflow-hidden">
        <div className="px-5 py-4 border-b border-border font-semibold">Questionnaires publiés</div>
        {isLoading ? <div className="py-10 text-center">Chargement...</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3">Titre</th><th>Formation</th><th>Durée</th><th>Questions</th><th>Statut</th>
              </tr></thead>
              <tbody>
                {exams.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Aucun examen</td></tr>
                  : exams.map((exam: any) => {
                    const course = options?.courses?.find((c) => c.id === exam.courseId);
                    const qs = Array.isArray(exam.questions) ? exam.questions : [];
                    return (
                      <tr key={exam.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 font-medium">{exam.title}</td>
                        <td>{course?.title || '—'}</td>
                        <td>{exam.durationMin} min</td>
                        <td>{qs.length}</td>
                        <td><span className="px-2 py-0.5 rounded-full bg-success/10 text-success text-xs font-semibold">Publié</span></td>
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
