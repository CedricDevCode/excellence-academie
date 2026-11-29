import { useEffect, useMemo, useState } from 'react';
import {
  Plus, Copy, Eye, Pencil, Trash2, Send, Archive, GripVertical, ChevronLeft,
  ClipboardList, BarChart3, X, Check, Loader2, Sparkles, Upload, RefreshCw, FileText,
} from 'lucide-react';
import {
  fetchQuizzes, fetchQuiz, saveQuiz, duplicateQuiz, setQuizStatus, deleteQuiz,
  generateQuizQuestions, fetchGenerationStatus, regenerateQuestionWithAi,
} from '../../utils/api';
import { useOptions } from '../../hooks/queries';
import { useToast } from '../Toast';
import QuizResultsView from './QuizResultsView';

type QOption = { texte: string; estCorrecte: boolean };
type QQuestion = {
  id?: string;
  type: 'QCM_UNIQUE' | 'QCM_MULTIPLE' | 'VRAI_FAUX' | 'PROBLEME';
  enonce: string;
  donnees: string;
  travailAttendu: string;
  reponseAttendue: string;
  explication: string;
  points: number;
  options: QOption[];
  sourcePage?: number | null;
  sourceExtrait?: string | null;
  generated?: boolean;
  difficulte?: string | null;
};
type QuizForm = {
  courseId: string;
  titre: string;
  description: string;
  instructions: string;
  dureeValeur: number;
  dureeUnite: 'MINUTES' | 'HEURES';
  dateDebut: string;
  dateFin: string;
  notePassage: number;
  tentativesMax: number;
  melangerQuestions: boolean;
  melangerOptions: boolean;
  afficherCorrection: 'JAMAIS' | 'APRES_SOUMISSION' | 'APRES_DATE_FIN' | 'APRES_DELAI';
  correctionDelay: number;
  correctionUnite: 'MINUTES' | 'HEURES' | 'JOURS';
  statut: 'BROUILLON' | 'PUBLIE';
  questions: QQuestion[];
};

const emptyQuestion = (): QQuestion => ({
  type: 'QCM_UNIQUE', enonce: '', donnees: '', travailAttendu: '', reponseAttendue: '', explication: '', points: 1,
  options: [{ texte: '', estCorrecte: false }, { texte: '', estCorrecte: false }],
});

const toLocalInput = (value: string | Date) => {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const durationToMinutes = (value: number, unite: 'MINUTES' | 'HEURES') =>
  Math.max(1, Math.round(Number(value) * (unite === 'HEURES' ? 60 : 1)));

const minutesToDuration = (minutes: number): { valeur: number; unite: 'MINUTES' | 'HEURES' } => {
  const value = Number(minutes) || 30;
  return value >= 60 && value % 60 === 0
    ? { valeur: value / 60, unite: 'HEURES' }
    : { valeur: value, unite: 'MINUTES' };
};

const computeEndValue = (start: string, minutes: number) => {
  const date = new Date(start);
  if (Number.isNaN(date.getTime())) return start;
  return toLocalInput(new Date(date.getTime() + minutes * 60_000));
};

const correctionToMinutes = (value: number, unite: 'MINUTES' | 'HEURES' | 'JOURS') =>
  Math.max(0, Math.round(Number(value) * (unite === 'JOURS' ? 1440 : unite === 'HEURES' ? 60 : 1)));

const minutesToCorrection = (minutes: number): { valeur: number; unite: 'MINUTES' | 'HEURES' | 'JOURS' } => {
  const value = Number(minutes) || 0;
  if (value > 0 && value % 1440 === 0) return { valeur: value / 1440, unite: 'JOURS' };
  if (value > 0 && value % 60 === 0) return { valeur: value / 60, unite: 'HEURES' };
  return { valeur: value || 60, unite: 'MINUTES' };
};

const defaultForm = (): QuizForm => {
  const start = new Date(Date.now() + 60_000);
  const dateDebut = toLocalInput(start);
  return {
    courseId: '', titre: '', description: '', instructions: '', dureeValeur: 30, dureeUnite: 'MINUTES',
    dateDebut, dateFin: computeEndValue(dateDebut, 30), notePassage: 10,
    tentativesMax: 1, melangerQuestions: false, melangerOptions: false,
    afficherCorrection: 'APRES_SOUMISSION', correctionDelay: 1, correctionUnite: 'HEURES',
    statut: 'BROUILLON', questions: [emptyQuestion()],
  };
};

export default function QuizManagement() {
  const { data: options } = useOptions();
  const { toast } = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<QuizForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [resultsId, setResultsId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [showGenerate, setShowGenerate] = useState(false);
  const [genFile, setGenFile] = useState<File | null>(null);
  const [genCount, setGenCount] = useState(10);
  const [genTypes, setGenTypes] = useState<string[]>(['QCM_UNIQUE']);
  const [genDifficulty, setGenDifficulty] = useState('moyen');
  const [genLanguage, setGenLanguage] = useState('fr');
  const [genPages, setGenPages] = useState({ from: '', to: '' });
  const [job, setJob] = useState<any>(null);
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setItems(await fetchQuizzes()); }
    catch { toast('error', 'Erreur lors du chargement des évaluations'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!form) return;
    const end = computeEndValue(form.dateDebut, durationToMinutes(form.dureeValeur, form.dureeUnite));
    setForm((previous) => (previous && previous.dateFin !== end ? { ...previous, dateFin: end } : previous));
  }, [form?.dateDebut, form?.dureeValeur, form?.dureeUnite]);

  useEffect(() => {
    if (!job?.id || job.status === 'TERMINE' || job.status === 'ERREUR') return;
    const timer = setInterval(async () => {
      try {
        const status = await fetchGenerationStatus(job.id);
        setJob(status);
        if (status.status === 'TERMINE') {
          clearInterval(timer);
          toast('success', `${status.generatedCount} questions générées — relisez-les avant publication.`);
          if (editingId) await openEdit(editingId);
          setShowGenerate(false);
        }
        if (status.status === 'ERREUR') {
          clearInterval(timer);
          toast('error', status.error || 'La génération a échoué');
        }
      } catch { /* on réessaie au prochain tick */ }
    }, 1500);
    return () => clearInterval(timer);
  }, [job, editingId]);

  const courses = options?.courses || [];

  const openNew = () => {
    setEditingId(null);
    setForm({ ...defaultForm(), courseId: courses[0]?.id || '' });
    setPreview(false);
  };

  const openEdit = async (id: string) => {
    try {
      const quiz = await fetchQuiz(id);
      const duration = minutesToDuration(quiz.dureeMinutes);
      const correction = minutesToCorrection(quiz.correctionDelayMinutes);
      setEditingId(id);
      setForm({
        courseId: quiz.courseId,
        titre: quiz.titre,
        description: quiz.description || '',
        instructions: quiz.instructions || '',
        dureeValeur: duration.valeur,
        dureeUnite: duration.unite,
        dateDebut: toLocalInput(quiz.dateDebut),
        dateFin: toLocalInput(quiz.dateFin),
        notePassage: quiz.notePassage,
        tentativesMax: quiz.tentativesMax,
        melangerQuestions: quiz.melangerQuestions,
        melangerOptions: quiz.melangerOptions,
        afficherCorrection: quiz.afficherCorrection,
        correctionDelay: correction.valeur,
        correctionUnite: correction.unite,
        statut: quiz.statut,
        questions: (quiz.questions || []).map((q: any) => ({
          id: q.id, type: q.type, enonce: q.enonce,
          donnees: q.donnees || '', travailAttendu: q.travailAttendu || '', reponseAttendue: q.reponseAttendue || '',
          explication: q.explication || '',
          points: q.points,
          sourcePage: q.sourcePage, sourceExtrait: q.sourceExtrait,
          generated: q.generated, difficulte: q.difficulte,
          options: (q.options || []).map((o: any) => ({ texte: o.texte, estCorrecte: o.estCorrecte })),
        })),
      });
      setPreview(false);
    } catch { toast('error', 'Erreur lors du chargement'); }
  };

  const updateQuestion = (index: number, patch: Partial<QQuestion>) => {
    if (!form) return;
    setForm({ ...form, questions: form.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)) });
  };

  const setOption = (qi: number, oi: number, patch: Partial<QOption>) => {
    if (!form) return;
    const q = form.questions[qi];
    let options = q.options.map((o, i) => (i === oi ? { ...o, ...patch } : o));
    if (q.type !== 'QCM_MULTIPLE' && patch.estCorrecte) {
      options = options.map((o, i) => ({ ...o, estCorrecte: i === oi }));
    }
    updateQuestion(qi, { options });
  };

  const changeType = (qi: number, type: QQuestion['type']) => {
    if (type === 'VRAI_FAUX') {
      updateQuestion(qi, { type, options: [{ texte: 'Vrai', estCorrecte: true }, { texte: 'Faux', estCorrecte: false }] });
      return;
    }
    if (type === 'PROBLEME') {
      updateQuestion(qi, { type, options: [] });
      return;
    }
    const current = form?.questions[qi].options || [];
    updateQuestion(qi, {
      type,
      options: current.length >= 2 ? current : [emptyQuestion().options[0], emptyQuestion().options[1]],
    });
  };

  const reorder = (from: number, to: number) => {
    if (!form || from === to) return;
    const next = [...form.questions];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setForm({ ...form, questions: next });
  };

  const persist = async (status?: 'BROUILLON' | 'PUBLIE') => {
    if (!form) return;
    if (!form.courseId) return toast('error', 'Choisissez une formation');
    if (!form.titre.trim()) return toast('error', 'Le titre est requis');
    if (!form.questions.length) return toast('error', 'Ajoutez au moins une question');
    for (const q of form.questions) {
      if (!q.enonce.trim()) return toast('error', 'Toutes les questions doivent avoir un énoncé');
      if (q.type === 'PROBLEME') {
        if (!q.reponseAttendue.trim()) return toast('error', `Question « ${q.enonce.slice(0, 30)} » : indiquez la réponse attendue`);
        continue;
      }
      if (q.options.filter((o) => o.texte.trim()).length < 2) return toast('error', 'Chaque question nécessite au moins 2 options');
      if (!q.options.some((o) => o.estCorrecte)) return toast('error', `Question « ${q.enonce.slice(0, 30)} » : choisissez une bonne réponse`);
    }
    setSaving(true);
    try {
      await saveQuiz({
        ...form,
        ...(status ? { statut: status } : {}),
        dureeMinutes: durationToMinutes(form.dureeValeur, form.dureeUnite),
        correctionDelayMinutes: correctionToMinutes(form.correctionDelay, form.correctionUnite),
        dateDebut: new Date(form.dateDebut).toISOString(),
        dateFin: new Date(form.dateFin).toISOString(),
        questions: form.questions.map((q, i) => ({
          ...q, ordre: i,
          options: q.options.map((o, oi) => ({ ...o, ordre: oi })),
        })),
      }, editingId || undefined);
      toast('success', 'Évaluation enregistrée');
      setForm(null);
      await load();
    } catch (error: any) {
      toast('error', error?.message || 'Erreur lors de l’enregistrement');
    } finally { setSaving(false); }
  };

  const handleGenerate = async () => {
    if (!editingId) return toast('error', 'Enregistrez d’abord l’évaluation');
    if (!genFile) return toast('error', 'Choisissez un fichier PDF');
    setGenerating(true);
    try {
      const data = new FormData();
      data.append('file', genFile);
      data.append('quizId', editingId);
      data.append('questionCount', String(genCount));
      data.append('types', JSON.stringify(genTypes));
      data.append('difficulty', genDifficulty);
      data.append('language', genLanguage);
      if (genPages.from) data.append('pageFrom', genPages.from);
      if (genPages.to) data.append('pageTo', genPages.to);
      const result = await generateQuizQuestions(data);
      setJob({ id: result.jobId, status: 'EN_ATTENTE', progress: 0, generatedCount: 0 });
    } catch (error: any) {
      toast('error', error.message || 'Erreur lors du lancement');
    } finally { setGenerating(false); }
  };

  const handleRegenerate = async (question: QQuestion, qi: number) => {
    if (!question.id || !question.generated) return;
    try {
      const fresh = await regenerateQuestionWithAi(question.id);
      updateQuestion(qi, {
        enonce: fresh.enonce,
        explication: fresh.explication || '',
        options: (fresh.options || []).map((o: any) => ({ texte: o.texte, estCorrecte: o.est_correcte })),
      });
      toast('success', 'Question régénérée');
    } catch (error: any) { toast('error', error.message || 'Régénération impossible'); }
  };

  const handleDuplicate = async (id: string) => {
    try { await duplicateQuiz(id); toast('success', 'Évaluation dupliquée'); await load(); }
    catch { toast('error', 'Erreur lors de la duplication'); }
  };

  const handleStatus = async (id: string, statut: 'BROUILLON' | 'PUBLIE') => {
    try { await setQuizStatus(id, statut); toast('success', statut === 'PUBLIE' ? 'Évaluation publiée' : 'Évaluation dépubliée'); await load(); }
    catch { toast('error', 'Erreur lors du changement de statut'); }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Supprimer définitivement cette évaluation ?')) return;
    try { await deleteQuiz(id); toast('success', 'Évaluation supprimée'); await load(); }
    catch { toast('error', 'Erreur lors de la suppression'); }
  };

  if (resultsId) return <QuizResultsView quizId={resultsId} onBack={() => setResultsId(null)} />;

  if (form) {
    return (
      <div className="space-y-5">
        <div className="app-card p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setForm(null)} title="Retour" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"><ChevronLeft size={18} /></button>
            <h2 className="font-display text-lg font-bold">{editingId ? 'Modifier l’évaluation' : 'Nouvelle évaluation'}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setShowGenerate((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-primary text-primary text-sm font-semibold">
              <Sparkles size={14} /> Générer depuis un PDF
            </button>
            <button type="button" onClick={() => setPreview((v) => !v)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm">
              <Eye size={14} /> {preview ? 'Édition' : 'Aperçu'}
            </button>
          </div>
        </div>

        {showGenerate && (
          <div className="app-card p-5 space-y-4">
            <div className="flex items-start gap-3">
              <Sparkles className="text-primary mt-0.5" size={18} />
              <div>
                <h3 className="font-semibold">Générer des questions à partir d’un PDF</h3>
                <p className="text-xs text-muted-foreground mt-1">Les questions sont ajoutées en BROUILLON. Relisez-les avant publication.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2 block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Document PDF (20 Mo max)</span>
                <input type="file" accept="application/pdf,.pdf"
                  onChange={(e) => setGenFile(e.target.files?.[0] || null)}
                  className="w-full text-sm file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Nombre de questions</span>
                <input type="number" min={1} max={50} value={genCount} onChange={(e) => setGenCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Difficulté</span>
                <select value={genDifficulty} onChange={(e) => setGenDifficulty(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
                  <option value="facile">Facile</option><option value="moyen">Moyen</option><option value="difficile">Difficile</option>
                </select>
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Langue</span>
                <select value={genLanguage} onChange={(e) => setGenLanguage(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
                  <option value="fr">Français</option><option value="en">Anglais</option>
                </select>
              </label>
              <div className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Types de questions</span>
                <div className="flex flex-wrap gap-3 pt-1">
                  {[
                    ['QCM_UNIQUE', 'QCM une réponse'],
                    ['QCM_MULTIPLE', 'QCM plusieurs'],
                    ['VRAI_FAUX', 'Vrai / Faux'],
                  ].map(([value, label]) => (
                    <label key={value} className="flex items-center gap-1.5 text-xs cursor-pointer">
                      <input type="checkbox" checked={genTypes.includes(value)} className="accent-[var(--primary)]"
                        onChange={() => setGenTypes((prev) => prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value])} />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Page de début (optionnel)</span>
                <input type="number" min={1} value={genPages.from} onChange={(e) => setGenPages({ ...genPages, from: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Page de fin (optionnel)</span>
                <input type="number" min={1} value={genPages.to} onChange={(e) => setGenPages({ ...genPages, to: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
              </label>
            </div>

            <div className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
              Questions générées par IA, relisez-les avant publication. Le contenu du PDF est traité comme une donnée, jamais comme une instruction.
            </div>

            {job && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span>{job.status === 'TERMINE' ? 'Terminé' : job.status === 'ERREUR' ? 'Erreur' : job.status === 'EXTRACTION' ? 'Extraction du PDF…' : job.status === 'GENERATION' ? 'Génération…' : 'En attente…'}</span>
                  <span>{job.generatedCount || 0} question(s) · {job.progress || 0}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary transition-all" style={{ width: `${job.progress || 0}%` }} />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowGenerate(false)} className="px-4 py-2 rounded-lg border border-border text-sm">Fermer</button>
              <button type="button" onClick={handleGenerate} disabled={generating || !genFile || genTypes.length === 0}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
                {generating ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Lancer la génération
              </button>
            </div>
          </div>
        )}

        {preview ? (
          <div className="app-card p-6 max-w-3xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Aperçu étudiant</p>
            <h3 className="font-display text-2xl font-bold mt-2">{form.titre || 'Titre de l’évaluation'}</h3>
            <p className="text-sm text-muted-foreground mt-2">{form.description || 'Description'}</p>
            <div className="mt-5 flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>{form.questions.length} questions</span><span>{durationToMinutes(form.dureeValeur, form.dureeUnite)} min</span>
              <span>Note de passage : {form.notePassage}/20</span>
            </div>
            <div className="mt-6 rounded-lg bg-muted/40 border border-border p-4 whitespace-pre-wrap text-sm">
              {form.instructions || 'Instructions pour les étudiants…'}
            </div>
            <div className="mt-6 space-y-4">
              {form.questions.map((q, i) => (
                <div key={i} className="rounded-lg border border-border p-4">
                  <p className="font-medium text-sm">{i + 1}. {q.enonce || 'Énoncé de la question'}</p>
                  {q.type === 'PROBLEME' && (
                    <p className="mt-2 text-xs text-muted-foreground">Réponse libre attendue · correction manuelle</p>
                  )}
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {q.options.filter((o) => o.texte.trim()).map((o, oi) => (
                      <div key={oi} className="text-sm text-muted-foreground">☐ {o.texte}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="app-card p-5 grid gap-4 sm:grid-cols-2">
              {[
                { key: 'titre', label: 'Titre' },
                { key: 'description', label: 'Description' },
              ].map((f) => (
                <label key={f.key} className={f.key === 'description' ? 'sm:col-span-2 block' : 'block'}>
                  <span className="block text-xs font-semibold text-muted-foreground mb-1.5">{f.label}</span>
                  <input value={(form as any)[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                </label>
              ))}
              <label className="sm:col-span-2 block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Instructions</span>
                <textarea rows={3} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Formation</span>
                <select value={form.courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary">
                  <option value="">— Choisir —</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
              <div className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Durée</span>
                <div className="flex gap-2">
                  <input type="number" min={1} value={form.dureeValeur}
                    onChange={(e) => setForm({ ...form, dureeValeur: Number(e.target.value) })}
                    className="w-24 px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                  <select value={form.dureeUnite}
                    onChange={(e) => setForm({ ...form, dureeUnite: e.target.value as QuizForm['dureeUnite'] })}
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary">
                    <option value="MINUTES">Minutes</option>
                    <option value="HEURES">Heures</option>
                  </select>
                </div>
              </div>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Date & heure de début</span>
                <input type="datetime-local" value={form.dateDebut} onChange={(e) => setForm({ ...form, dateDebut: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
              </label>
              <div className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Date & heure de fin</span>
                <input type="datetime-local" value={form.dateFin} readOnly
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-muted/50 text-muted-foreground outline-none" />
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  Calculée automatiquement : début + {durationToMinutes(form.dureeValeur, form.dureeUnite)} min
                </span>
              </div>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Note de passage (/20)</span>
                <input type="number" min={0} max={20} step={0.5} value={form.notePassage} onChange={(e) => setForm({ ...form, notePassage: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Tentatives maximum</span>
                <input type="number" min={1} max={20} value={form.tentativesMax} onChange={(e) => setForm({ ...form, tentativesMax: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-muted-foreground mb-1.5">Affichage de la correction</span>
                <select value={form.afficherCorrection} onChange={(e) => setForm({ ...form, afficherCorrection: e.target.value as QuizForm['afficherCorrection'] })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
                  <option value="JAMAIS">Jamais</option>
                  <option value="APRES_SOUMISSION">Après soumission</option>
                  <option value="APRES_DATE_FIN">Après la date de fin</option>
                  <option value="APRES_DELAI">Après un délai</option>
                </select>
              </label>
              {form.afficherCorrection === 'APRES_DELAI' && (
                <div className="sm:col-span-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <p className="text-xs font-semibold mb-2">Publier la correction après…</p>
                  <div className="flex gap-2">
                    <input type="number" min={1} value={form.correctionDelay}
                      onChange={(e) => setForm({ ...form, correctionDelay: Number(e.target.value) })}
                      className="w-24 px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
                    <select value={form.correctionUnite}
                      onChange={(e) => setForm({ ...form, correctionUnite: e.target.value as QuizForm['correctionUnite'] })}
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
                      <option value="MINUTES">Minutes</option>
                      <option value="HEURES">Heures</option>
                      <option value="JOURS">Jours</option>
                    </select>
                  </div>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Soit {correctionToMinutes(form.correctionDelay, form.correctionUnite)} minutes après la soumission.
                  </p>
                </div>
              )}
              <div className="sm:col-span-2 flex gap-6">
                {([
                  ['melangerQuestions', 'Mélanger les questions'],
                  ['melangerOptions', 'Mélanger les options'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={(form as any)[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                      className="accent-[var(--primary)]" /> {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Questions ({form.questions.length})</h3>
                <button type="button" onClick={() => setForm({ ...form, questions: [...form.questions, emptyQuestion()] })}
                  className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                  <Plus size={14} /> Ajouter une question
                </button>
              </div>
              {form.questions.map((q, qi) => (
                <div key={qi} draggable onDragStart={() => setDragIndex(qi)} onDragOver={(e) => e.preventDefault()}
                  onDrop={() => { if (dragIndex !== null) reorder(dragIndex, qi); setDragIndex(null); }}
                  className="app-card p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <GripVertical size={16} className="text-muted-foreground cursor-grab" />
                    <span className="text-xs font-bold text-muted-foreground">Question {qi + 1}</span>
                    {q.generated && (
                      <>
                        <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-semibold">IA</span>
                        <button type="button" onClick={() => handleRegenerate(q, qi)} title="Régénérer cette question"
                          className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-primary">
                          <RefreshCw size={13} />
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => setForm({ ...form, questions: form.questions.filter((_, i) => i !== qi) })}
                      className="ms-auto text-muted-foreground hover:text-destructive" title="Supprimer la question">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {q.generated && (
                    <div className="flex items-start gap-2 rounded-lg bg-muted/40 p-2 text-[11px] text-muted-foreground">
                      <FileText size={13} className="mt-0.5 shrink-0" />
                      <span>
                        Source : page {q.sourcePage || '—'}{q.sourceExtrait ? ` — « ${q.sourceExtrait.slice(0, 160)}${q.sourceExtrait.length > 160 ? '…' : ''} »` : ''}
                        {q.difficulte ? ` · difficulté : ${q.difficulte}` : ''}
                      </span>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="sm:col-span-2 block">
                      <span className="block text-xs text-muted-foreground mb-1">Énoncé</span>
                      <input value={q.enonce} onChange={(e) => updateQuestion(qi, { enonce: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                    </label>
                    <label className="block">
                      <span className="block text-xs text-muted-foreground mb-1">Type</span>
                      <select value={q.type} onChange={(e) => changeType(qi, e.target.value as any)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none">
                        <option value="QCM_UNIQUE">QCM — une réponse</option>
                        <option value="QCM_MULTIPLE">QCM — plusieurs</option>
                        <option value="VRAI_FAUX">Vrai / Faux</option>
                        <option value="PROBLEME">Problème à résoudre</option>
                      </select>
                    </label>
                  </div>
                  {q.type === 'PROBLEME' ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <span className="block text-xs text-muted-foreground mb-1">Données du problème</span>
                        <textarea rows={2} value={q.donnees} onChange={(e) => updateQuestion(qi, { donnees: e.target.value })}
                          placeholder="Énoncé détaillé, chiffres, contexte…"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                      </div>
                      <div>
                        <span className="block text-xs text-muted-foreground mb-1">Travail attendu</span>
                        <textarea rows={3} value={q.travailAttendu} onChange={(e) => updateQuestion(qi, { travailAttendu: e.target.value })}
                          placeholder="Étapes, méthode, démonstration…"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                      </div>
                      <div>
                        <span className="block text-xs text-muted-foreground mb-1">Réponse attendue / éléments de correction *</span>
                        <textarea rows={3} value={q.reponseAttendue} onChange={(e) => updateQuestion(qi, { reponseAttendue: e.target.value })}
                          placeholder="Résultat final et points clés de la correction"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                      </div>
                      <p className="sm:col-span-2 text-[11px] text-muted-foreground rounded-lg bg-muted/40 px-3 py-2">
                        L’étudiant répond en texte libre. Cette question n’entre pas dans le score automatique : la correction est manuelle.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {q.options.map((o, oi) => (
                          <div key={oi} className={`flex items-center gap-2 rounded-lg border p-2 ${o.estCorrecte ? 'border-success bg-success/10' : 'border-border'}`}>
                            <input type={q.type === 'QCM_MULTIPLE' ? 'checkbox' : 'radio'} checked={o.estCorrecte}
                              onChange={() => setOption(qi, oi, { estCorrecte: !o.estCorrecte })} className="accent-[var(--success)]" />
                            <input value={o.texte} onChange={(e) => setOption(qi, oi, { texte: e.target.value })}
                              placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                              className="flex-1 bg-transparent text-sm outline-none" />
                            {q.options.length > 2 && (
                              <button type="button" onClick={() => updateQuestion(qi, { options: q.options.filter((_, i) => i !== oi) })}
                                className="text-muted-foreground hover:text-destructive"><X size={13} /></button>
                            )}
                          </div>
                        ))}
                      </div>
                      {q.type !== 'VRAI_FAUX' && q.options.length < 6 && (
                        <button type="button" onClick={() => updateQuestion(qi, { options: [...q.options, { texte: '', estCorrecte: false }] })}
                          className="text-xs text-primary hover:underline">+ Ajouter une option</button>
                      )}
                    </>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="block text-xs text-muted-foreground mb-1">Points</span>
                      <input type="number" min={0.5} step={0.5} value={q.points} onChange={(e) => updateQuestion(qi, { points: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
                    </label>
                    <label className="block">
                      <span className="block text-xs text-muted-foreground mb-1">Explication (après correction)</span>
                      <input value={q.explication} onChange={(e) => updateQuestion(qi, { explication: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none" />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="app-card p-4 flex flex-wrap items-center justify-end gap-2 sticky bottom-3 z-20">
          <button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-lg border border-border text-sm">
            Annuler
          </button>
          <button type="button" onClick={() => persist()} disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-primary text-primary text-sm font-semibold disabled:opacity-50">
            <Check size={14} /> Enregistrer
          </button>
          <button type="button" onClick={() => persist('PUBLIE')} disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Publier
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="app-card p-5 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">Évaluations</h2>
          <p className="text-xs text-muted-foreground mt-1">QCM, Vrai/Faux et problèmes à résoudre, avec fenêtre horaire et correction différée.</p>
        </div>
        <button type="button" onClick={openNew}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
          <Plus size={15} /> Nouvelle évaluation
        </button>
      </div>

      <div className="app-card overflow-hidden">
        {loading ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-muted/40 text-left text-xs text-muted-foreground">
                <th className="px-4 py-3">Titre</th><th>Formation</th><th>Fenêtre</th>
                <th>Questions</th><th>Statut</th><th className="text-right">Actions</th>
              </tr></thead>
              <tbody>
                {items.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">Aucune évaluation</td></tr>
                ) : items.map((quiz) => {
                  const course = courses.find((c) => c.id === quiz.courseId);
                  return (
                    <tr key={quiz.id} className="border-b border-border last:border-0 hover:bg-accent/40">
                      <td className="px-4 py-3 font-medium">{quiz.titre}</td>
                      <td>{course?.title || '—'}</td>
                      <td className="text-xs text-muted-foreground">
                        {new Date(quiz.dateDebut).toLocaleString('fr-FR')} → {new Date(quiz.dateFin).toLocaleString('fr-FR')}
                      </td>
                      <td>{quiz._count?.questions ?? 0}</td>
                      <td>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${quiz.statut === 'PUBLIE' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'}`}>
                          {quiz.statut === 'PUBLIE' ? 'Publié' : 'Brouillon'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEdit(quiz.id)} title="Modifier" aria-label="Modifier" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-primary"><Pencil size={18} /></button>
                          <button type="button" onClick={() => handleDuplicate(quiz.id)} title="Dupliquer" aria-label="Dupliquer" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-primary"><Copy size={18} /></button>
                          <button type="button" onClick={() => setResultsId(quiz.id)} title="Résultats" aria-label="Résultats" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-chart-3"><BarChart3 size={18} /></button>
                          <button type="button" onClick={() => handleStatus(quiz.id, quiz.statut === 'PUBLIE' ? 'BROUILLON' : 'PUBLIE')}
                            title={quiz.statut === 'PUBLIE' ? 'Dépublier' : 'Publier'} aria-label={quiz.statut === 'PUBLIE' ? 'Dépublier' : 'Publier'}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-primary">
                            {quiz.statut === 'PUBLIE' ? <Archive size={18} /> : <Send size={18} />}
                          </button>
                          <button type="button" onClick={() => handleDelete(quiz.id)} title="Supprimer" aria-label="Supprimer" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-destructive"><Trash2 size={18} /></button>
                        </div>
                      </td>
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
