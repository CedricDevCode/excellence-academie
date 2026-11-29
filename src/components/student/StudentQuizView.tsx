import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Clock, ListChecks, Play, Loader2, AlertCircle, CheckCircle2, ArrowLeft, ArrowRight,
  Send, Flag, ChevronLeft, ShieldCheck, BookOpen, CircleHelp,
} from 'lucide-react';
import {
  fetchStudentQuizzes, fetchQuizIntro, startQuiz, fetchActiveQuiz, fetchQuizRemaining,
  saveQuizAnswer, submitQuizAttempt, fetchQuizResult, logQuizEvent,
} from '../../utils/api';
import { useToast } from '../Toast';

type View = 'list' | 'intro' | 'taking' | 'result';
type SafeQuestion = {
  id: string;
  type: string;
  enonce: string;
  donnees?: string | null;
  travailAttendu?: string | null;
  points: number;
  options: Array<{ id: string; texte: string }>;
};

const formatMs = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

export default function StudentQuizView() {
  const { toast } = useToast();
  const [view, setView] = useState<View>('list');
  const [quizId, setQuizId] = useState<string | null>(null);
  const [intro, setIntro] = useState<any>(null);
  const [active, setActive] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(Date.now());
  const [clock, setClock] = useState({ remaining: 0, at: Date.now() });
  const syncRef = useRef<number>(0);

  const { data: listData, isLoading, refetch } = useQuery({
    queryKey: ['student-quizzes'],
    queryFn: fetchStudentQuizzes,
    refetchInterval: 20_000,
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const remaining = Math.max(0, clock.remaining - (now - clock.at));

  const syncClock = useCallback(async (tentativeId: string) => {
    try {
      const data = await fetchQuizRemaining(tentativeId);
      setClock({ remaining: data.remainingMs, at: Date.now() });
      syncRef.current = data.remainingMs;
    } catch { /* garde la dernière valeur */ }
  }, []);

  // Sync période avec l'horloge serveur
  useEffect(() => {
    if (view !== 'taking' || !active) return;
    void syncClock(active.tentativeId);
    const timer = setInterval(() => void syncClock(active.tentativeId), 15_000);
    return () => clearInterval(timer);
  }, [view, active, syncClock]);

  // Soumission automatique à zéro
  useEffect(() => {
    if (view !== 'taking' || !active || submitting) return;
    if (remaining <= 0) {
      void doSubmit(true);
    }
  }, [remaining, view, active, submitting]);

  // Alerte sortie de page + journal tab switch
  useEffect(() => {
    if (view !== 'taking' || !active) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const visibility = () => {
      if (document.hidden && active) void logQuizEvent(active.tentativeId, 'TAB_SWITCH');
    };
    window.addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [view, active]);

  const openIntro = async (id: string) => {
    try {
      setIntro(await fetchQuizIntro(id));
      setQuizId(id);
      setView('intro');
    } catch (error: any) { toast('error', error.message || 'Évaluation indisponible'); }
  };

  const begin = async () => {
    if (!quizId) return;
    setStarting(true);
    try {
      const started = await startQuiz(quizId);
      const data = await fetchActiveQuiz(started.tentativeId);
      setActive(data);
      setAnswers(Object.fromEntries(data.answers
        .filter((a: any) => a.optionId)
        .map((a: any) => [a.questionId, [a.optionId]])));
      setTextAnswers(Object.fromEntries(data.answers
        .filter((a: any) => a.reponseTexte)
        .map((a: any) => [a.questionId, a.reponseTexte])));
      setClock({ remaining: data.remainingMs, at: Date.now() });
      setIndex(0);
      setView('taking');
    } catch (error: any) { toast('error', error.message || 'Impossible de démarrer'); }
    finally { setStarting(false); }
  };

  const choose = async (questionId: string, optionId: string, type: string) => {
    const multiple = type === 'QCM_MULTIPLE';
    setAnswers((prev) => {
      const current = prev[questionId] || [];
      return { ...prev, [questionId]: multiple ? (current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]) : [optionId] };
    });
    const next = (() => {
      const current = answers[questionId] || [];
      return multiple ? (current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]) : [optionId];
    })();
    try {
      await saveQuizAnswer(active.tentativeId, questionId, next);
      setSavedAt(new Date());
    } catch { toast('error', 'Réponse non enregistrée — réessayez'); }
  };

  const setAnswerText = async (questionId: string, text: string) => {
    setTextAnswers((prev) => ({ ...prev, [questionId]: text }));
    try {
      await saveQuizAnswer(active.tentativeId, questionId, [], text);
      setSavedAt(new Date());
    } catch { toast('error', 'Réponse non enregistrée — réessayez'); }
  };

  const doSubmit = async (auto = false) => {
    if (!active || submitting) return;
    setSubmitting(true);
    try {
      await submitQuizAttempt(active.tentativeId, auto);
      const data = await fetchQuizResult(active.tentativeId);
      setResult(data);
      setView('result');
    } catch (error: any) { toast('error', error.message || 'Erreur lors de la soumission'); }
    finally { setSubmitting(false); }
  };

  const confirmSubmit = () => {
    const unanswered = active.questions.filter((q: SafeQuestion) =>
      q.type === 'PROBLEME' ? !textAnswers[q.id]?.trim() : !(answers[q.id] || []).length,
    ).length;
    const message = unanswered
      ? `Il vous reste ${unanswered} question(s) sans réponse. Soumettre quand même ?`
      : 'Soumettre votre évaluation ?';
    if (window.confirm(message)) void doSubmit(false);
  };

  const questions: SafeQuestion[] = active?.questions || [];
  const current = questions[index];
  const answeredCount = useMemo(() => questions.filter((q) =>
    q.type === 'PROBLEME' ? !!textAnswers[q.id]?.trim() : (answers[q.id] || []).length > 0,
  ).length, [questions, answers, textAnswers]);

  // ── Liste ────────────────────────────────────────────────────────────────────
  if (view === 'list') {
    const items = listData?.items || [];
    const statusLabel: Record<string, string> = {
      A_VENIR: 'À venir', OUVERT: 'Ouvert', EN_COURS: 'En cours', TERMINE: 'Terminé',
      REUSSI: 'Réussi', ECHOUE: 'Échoué', TENTATIVES_EPUISEES: 'Tentatives épuisées',
    };
    return (
      <div className="space-y-5">
        <div className="app-card p-5 flex items-center gap-3">
          <ListChecks className="text-primary" size={22} />
          <div>
            <h2 className="font-display text-lg font-bold">Évaluations</h2>
            <p className="text-xs text-muted-foreground">QCM et Vrai/Faux, en temps limité, avec correction selon la politique du formateur.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading ? <div className="col-span-full flex justify-center py-12"><Loader2 className="animate-spin text-primary" /></div>
            : items.length === 0 ? <div className="app-card col-span-full p-10 text-center text-muted-foreground">Aucune évaluation disponible.</div>
            : items.map((quiz: any) => {
              const before = quiz.statut === 'A_VENIR' ? Math.max(0, quiz.remainingBeforeStartMs) : 0;
              return (
                <div key={quiz.id} className="app-card p-5 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">{quiz.titre}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${quiz.statut === 'REUSSI' ? 'bg-success/10 text-success' : quiz.statut === 'ECHOUE' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
                      {statusLabel[quiz.statut] || quiz.statut}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{quiz.description || quiz.course?.title}</p>
                  <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Clock size={13} /> {quiz.dureeMinutes} min</span>
                    <span className="flex items-center gap-1"><CircleHelp size={13} /> {quiz.questionCount} questions</span>
                    {quiz.score != null && <span>Note : {Number(quiz.score).toFixed(2)}/{Number(quiz.scoreMax || 20).toFixed(2)}</span>}
                  </div>
                  {quiz.statut === 'A_VENIR' && (
                    <p className="mt-3 text-xs font-semibold text-primary" aria-live="polite">
                      Ce quiz ouvre le {new Date(quiz.dateDebut).toLocaleString('fr-FR')} — {formatMs(before - (now - (listData?.serverTime ? new Date(listData.serverTime).getTime() : now)))}
                    </p>
                  )}
                  {quiz.statut === 'EN_COURS' && (
                    <p className="mt-3 text-xs font-semibold text-warning">Vous avez une tentative en cours.</p>
                  )}
                  <button type="button" onClick={() => openIntro(quiz.id)}
                    className="mt-5 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
                    {quiz.statut === 'EN_COURS' ? <Play size={14} /> : <BookOpen size={14} />}
                    {quiz.statut === 'EN_COURS' ? 'Reprendre' : 'Voir le détail'}
                  </button>
                </div>
              );
            })}
        </div>
      </div>
    );
  }

  // ── Introduction ─────────────────────────────────────────────────────────────
  if (view === 'intro' && intro) {
    const w = intro.window;
    const before = w.state === 'AVANT' ? Math.max(0, w.remainingBeforeStartMs) : 0;
    const locked = w.state !== 'OUVERT' || intro.tentativesRestantes <= 0;
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <button type="button" onClick={() => setView('list')} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ChevronLeft size={16} /> Retour aux évaluations</button>
        <div className="app-card p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">{intro.quiz.course?.title}</p>
          <h2 className="font-display text-2xl font-bold mt-2">{intro.quiz.titre}</h2>
          {intro.quiz.description && <p className="text-sm text-muted-foreground mt-2">{intro.quiz.description}</p>}
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-muted/50 p-4"><p className="text-xs text-muted-foreground">Questions</p><p className="text-lg font-bold">{intro.quiz.questionCount}</p></div>
            <div className="rounded-lg bg-muted/50 p-4"><p className="text-xs text-muted-foreground">Durée</p><p className="text-lg font-bold">{intro.quiz.dureeMinutes} min</p></div>
            <div className="rounded-lg bg-muted/50 p-4"><p className="text-xs text-muted-foreground">Note de passage</p><p className="text-lg font-bold">{intro.quiz.notePassage}/20</p></div>
          </div>
          <div className="mt-5 rounded-lg border border-border bg-muted/30 p-4 text-sm whitespace-pre-wrap">
            <p className="font-semibold mb-1">Instructions</p>
            {intro.quiz.instructions || 'Répondez aux questions dans le temps imparti. Vous pouvez naviguer librement entre les questions et modifier vos réponses avant de soumettre.'}
          </div>
          <div className="mt-5 space-y-1.5 text-sm">
            <p><span className="text-muted-foreground">Ouverture :</span> {new Date(intro.quiz.dateDebut).toLocaleString('fr-FR')}</p>
            <p><span className="text-muted-foreground">Clôture :</span> {new Date(intro.quiz.dateFin).toLocaleString('fr-FR')}</p>
            <p><span className="text-muted-foreground">Tentatives restantes :</span> {intro.tentativesRestantes} / {intro.quiz.tentativesMax}</p>
          </div>

          {w.state === 'AVANT' && (
            <div className="mt-5 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm" aria-live="polite">
              <p className="font-semibold text-primary">Ce quiz ouvre le {new Date(intro.quiz.dateDebut).toLocaleString('fr-FR')}</p>
              <p className="font-mono text-lg mt-1">{formatMs(before)}</p>
            </div>
          )}
          {w.state === 'TERMINE' && (
            <div className="mt-5 rounded-lg border border-border bg-muted p-4 text-sm flex items-center gap-2"><AlertCircle size={16} /> Ce quiz est terminé.</div>
          )}
          {intro.tentativesRestantes <= 0 && (
            <div className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm flex items-center gap-2"><AlertCircle size={16} /> Nombre maximal de tentatives atteint.</div>
          )}

          <button type="button" onClick={begin} disabled={locked || starting}
            className="mt-6 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50">
            {starting ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Commencer le quiz
          </button>
        </div>
      </div>
    );
  }

  // ── Passage ──────────────────────────────────────────────────────────────────
  if (view === 'taking' && active) {
    const timerClass = remaining < 60_000 ? 'text-destructive bg-destructive/10' : remaining < 300_000 ? 'text-warning bg-warning/10' : 'text-primary bg-primary/10';
    const progress = active.finPrevue && active.debutReel
      ? Math.max(0, Math.min(100, (remaining / (new Date(active.finPrevue).getTime() - new Date(active.debutReel).getTime())) * 100))
      : 0;
    return (
      <div className="space-y-4" aria-busy={submitting}>
        <div className="sticky top-0 z-30 app-card p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="font-semibold truncate">{active.titre}</p>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {savedAt ? `Enregistré à ${savedAt.toLocaleTimeString('fr-FR')}` : 'En attente de la première réponse'}
            </p>
          </div>
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 font-mono font-bold text-lg ${timerClass}`} aria-live={remaining < 300_000 ? 'assertive' : 'off'}>
            <Clock size={18} /> {formatMs(remaining)}
          </div>
          <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
            <div className={`h-full transition-all ${remaining < 60_000 ? 'bg-destructive' : remaining < 300_000 ? 'bg-warning' : 'bg-primary'}`} style={{ width: `${progress}%` }} />
          </div>
        </div>

        {remaining < 300_000 && (
          <div className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-2 text-sm text-warning" role="alert">
            {remaining < 60_000 ? '⚠️ Moins d’une minute restante.' : '⚠️ Moins de cinq minutes restantes.'}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-4">
          <div className="app-card p-5 lg:col-span-3">
            {current ? (
              <>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Question {index + 1} / {questions.length}</span>
                  <span>{current.points} point(s)</span>
                </div>
                <h3 className="text-base font-semibold mt-3">{current.enonce}</h3>
                {current.type === 'PROBLEME' ? (
                  <div className="mt-5 space-y-3">
                    {current.donnees && (
                      <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                        <p className="text-xs font-semibold text-muted-foreground mb-1">Données du problème</p>
                        {current.donnees}
                      </div>
                    )}
                    {current.travailAttendu && (
                      <p className="text-xs text-muted-foreground">Travail attendu : {current.travailAttendu}</p>
                    )}
                    <textarea rows={8} value={textAnswers[current.id] || ''}
                      onChange={(e) => void setAnswerText(current.id, e.target.value)}
                      placeholder="Rédigez votre réponse, vos étapes et votre conclusion…"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background outline-none focus:border-primary" />
                    <p className="text-[11px] text-muted-foreground">Réponse libre — correction manuelle par le formateur.</p>
                  </div>
                ) : (
                  <div className="mt-5 space-y-2">
                    {current.options.map((option) => {
                      const selected = (answers[current.id] || []).includes(option.id);
                      return (
                        <label key={option.id} className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${selected ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent/50'}`}>
                          <input type={current.type === 'QCM_MULTIPLE' ? 'checkbox' : 'radio'} checked={selected}
                            onChange={() => choose(current.id, option.id, current.type)} className="accent-[var(--primary)]" />
                          <span className="text-sm">{option.texte}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <div className="mt-6 flex items-center justify-between gap-2">
                  <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm disabled:opacity-40"><ArrowLeft size={14} /> Précédent</button>
                  <button type="button" onClick={() => setMarked((m) => m.includes(current.id) ? m.filter((id) => id !== current.id) : [...m, current.id])}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm ${marked.includes(current.id) ? 'border-warning text-warning bg-warning/10' : 'border-border'}`}>
                    <Flag size={14} /> À revoir
                  </button>
                  {index < questions.length - 1 ? (
                    <button type="button" onClick={() => setIndex((i) => i + 1)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">Suivant <ArrowRight size={14} /></button>
                  ) : (
                    <button type="button" onClick={confirmSubmit} disabled={submitting}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-success text-white text-sm font-semibold">
                      <Send size={14} /> Terminer
                    </button>
                  )}
                </div>
              </>
            ) : <p className="text-muted-foreground">Aucune question.</p>}
          </div>

          <div className="app-card p-4 h-fit">
            <p className="flex items-center gap-2 font-semibold mb-3"><ListChecks size={16} /> Navigation</p>
            <div className="grid grid-cols-6 lg:grid-cols-5 gap-2">
              {questions.map((q, qi) => (
                <button key={q.id} type="button" onClick={() => setIndex(qi)}
                  className={`h-9 rounded-lg text-sm font-bold border ${index === qi ? 'border-primary bg-primary text-primary-foreground' : marked.includes(q.id) ? 'border-warning text-warning' : (answers[q.id] || []).length ? 'border-success bg-success/10 text-success' : 'border-border text-muted-foreground'}`}>
                  {qi + 1}
                </button>
              ))}
            </div>
            <div className="mt-4 text-xs text-muted-foreground">{answeredCount}/{questions.length} répondues · {marked.length} à revoir</div>
            <button type="button" onClick={confirmSubmit} disabled={submitting}
              className="mt-3 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-primary text-primary text-sm font-semibold"><Send size={14} /> Soumettre</button>
          </div>
        </div>
      </div>
    );
  }

  // ── Résultat ─────────────────────────────────────────────────────────────────
  if (view === 'result' && result) {
    const score = Number(result.score || 0);
    const max = Number(result.scoreMax || 0);
    const percent = max ? (score / max) * 100 : 0;
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="app-card p-8 text-center">
          <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${result.reussi ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'}`}>
            {result.reussi ? <CheckCircle2 size={34} /> : <AlertCircle size={34} />}
          </div>
          <h2 className="font-display text-2xl font-bold mt-4">{result.reussi ? 'Évaluation réussie !' : 'Évaluation terminée'}</h2>
          <p className="text-muted-foreground mt-1">{result.titre}</p>
          <div className="mt-6 grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-muted/50 p-4"><p className="text-2xl font-bold text-primary">{score.toFixed(2)}/{max.toFixed(2)}</p><p className="text-xs text-muted-foreground">Points</p></div>
            <div className="rounded-lg bg-muted/50 p-4"><p className="text-2xl font-bold text-primary">{percent.toFixed(0)}%</p><p className="text-xs text-muted-foreground">Réussite</p></div>
            <div className="rounded-lg bg-muted/50 p-4"><p className="text-2xl font-bold text-primary">{result.reussi ? 'Admis' : 'Non admis'}</p><p className="text-xs text-muted-foreground">Résultat</p></div>
          </div>
          <button type="button" onClick={() => { setView('list'); void refetch(); }} className="mt-6 px-4 py-2 rounded-lg border border-border text-sm">Retour aux évaluations</button>
        </div>

        {!result.correction && result.correctionAvailableAt && (
          <div className="app-card p-5 flex items-start gap-3 text-sm">
            <Clock size={17} className="text-primary mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Correction programmée</p>
              <p className="text-xs text-muted-foreground mt-1">
                Elle sera disponible le {new Date(result.correctionAvailableAt).toLocaleString('fr-FR')}.
              </p>
            </div>
          </div>
        )}

        {result.correction && (
          <div className="app-card p-5">
            <h3 className="font-semibold flex items-center gap-2 mb-4"><ShieldCheck size={17} /> Correction détaillée</h3>
            <div className="space-y-3">
              {result.correction.map((item: any, i: number) => (
                <div key={item.questionId} className={`rounded-lg border p-4 ${item.correct === null ? 'border-primary/30 bg-primary/5' : item.correct ? 'border-success/40 bg-success/5' : 'border-destructive/40 bg-destructive/5'}`}>
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {item.correct === null ? <Flag size={15} className="text-primary" /> : item.correct ? <CheckCircle2 size={15} className="text-success" /> : <AlertCircle size={15} className="text-destructive" />}
                    Q{i + 1}. {item.enonce}
                  </p>
                  {item.correctionManuelle ? (
                    <div className="mt-2 space-y-1 text-xs">
                      <p className="text-muted-foreground">Votre réponse : <span className="whitespace-pre-wrap">{item.reponseTexte || '—'}</span></p>
                      <p className="text-success">Éléments attendus : <span className="whitespace-pre-wrap">{item.reponseAttendue || '—'}</span></p>
                      {item.travailAttendu && <p className="text-muted-foreground">Méthode : {item.travailAttendu}</p>}
                      <p className="text-[11px] text-muted-foreground">Correction manuelle — non comptée dans le score automatique.</p>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground mt-2">Votre réponse : {item.givenOptionIds.length ? item.givenOptionIds.map((id: string) => item.options.find((o: any) => o.id === id)?.texte).join(', ') : '—'}</p>
                      <p className="text-xs text-success mt-1">Bonne réponse : {item.correctOptionIds.map((id: string) => item.options.find((o: any) => o.id === id)?.texte).join(', ')}</p>
                    </>
                  )}
                  {item.explication && <p className="text-xs mt-2 italic">{item.explication}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return <div className="app-card p-8 text-center text-muted-foreground">Chargement…</div>;
}
