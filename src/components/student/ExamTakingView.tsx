import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, CheckCircle2, ArrowLeft, ArrowRight, Send, ListChecks, AlertCircle } from 'lucide-react';
import { submitExamAttempt } from '../../utils/api';
import { useToast } from '../Toast';

type Question = { id: string; question: string; options: string[]; correctIndex: number; points: number };
type Exam = { id: string; title: string; description?: string; durationMin: number; questions: Question[] };

export default function ExamTakingView({ exam }: { exam: Exam }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const questions = useMemo(() => (Array.isArray(exam.questions) ? exam.questions : []), [exam.questions]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(exam.durationMin * 60);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (result) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timer);
          void handleSubmit();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [result]);

  const current = questions[index];
  const answered = Object.keys(answers).length;
  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const response = await submitExamAttempt(exam.id, answers);
      setResult(response);
      toast('success', `Test envoyé — ${response.attempt.score}/${response.attempt.maxScore}`);
    } catch (error: any) {
      toast('error', error?.message || 'Erreur lors de l’envoi');
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const percent = result.attempt.percent;
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="app-card p-8 text-center">
          <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${result.attempt.passed ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'}`}>
            {result.attempt.passed ? <CheckCircle2 size={34} /> : <AlertCircle size={34} />}
          </div>
          <h2 className="font-display text-2xl font-bold mt-4">{result.attempt.passed ? 'Bravo, test réussi !' : 'Test terminé'}</h2>
          <p className="text-muted-foreground mt-2">{exam.title}</p>
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div className="rounded-lg bg-muted/50 p-4"><div className="text-2xl font-bold text-primary">{result.attempt.score}/{result.attempt.maxScore}</div><div className="text-xs text-muted-foreground">Points</div></div>
            <div className="rounded-lg bg-muted/50 p-4"><div className="text-2xl font-bold text-primary">{percent.toFixed(0)}%</div><div className="text-xs text-muted-foreground">Réussite</div></div>
            <div className="rounded-lg bg-muted/50 p-4"><div className="text-2xl font-bold text-primary">{result.attempt.passed ? 'Admis' : 'Non admis'}</div><div className="text-xs text-muted-foreground">Seuil : 50%</div></div>
          </div>
          <div className="mt-6 flex justify-center gap-2">
            <button type="button" onClick={() => navigate(-1)} className="px-4 py-2 rounded-lg border border-border text-sm">Retour</button>
          </div>
        </div>
        <div className="app-card p-5">
          <h3 className="font-semibold mb-3">Correction</h3>
          <div className="space-y-3">
            {questions.map((q, qi) => {
              const given = answers[q.id];
              const correct = result.correct.find((c: any) => c.id === q.id)?.correctIndex;
              const ok = given === correct;
              return (
                <div key={q.id} className={`rounded-lg border p-3 ${ok ? 'border-success/40 bg-success/5' : 'border-destructive/40 bg-destructive/5'}`}>
                  <div className="flex items-center gap-2 text-sm">
                    {ok ? <CheckCircle2 size={15} className="text-success" /> : <AlertCircle size={15} className="text-destructive" />}
                    <span className="font-medium">Q{qi + 1}. {q.question}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Votre réponse : <strong>{given !== undefined ? String.fromCharCode(65 + given) : '—'}</strong>
                    {' • '}Bonne réponse : <strong className="text-success">{String.fromCharCode(65 + correct)}</strong>
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (!current) return <div className="app-card p-8 text-center text-muted-foreground">Ce questionnaire ne contient aucune question.</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="app-card p-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-lg font-bold">{exam.title}</h2>
          {exam.description && <p className="text-xs text-muted-foreground">{exam.description}</p>}
        </div>
        <div className={`flex items-center gap-2 rounded-lg px-3 py-2 font-mono font-bold ${secondsLeft < 60 ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
          <Clock size={16} /> {minutes}:{seconds}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="app-card p-4 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold text-muted-foreground">Question {index + 1} / {questions.length}</span>
            <span className="text-xs text-muted-foreground">{current.points} point(s)</span>
          </div>
          <h3 className="text-base font-semibold mb-5">{current.question}</h3>
          <div className="space-y-2">
            {current.options.map((option, oi) => (
              <label key={oi} className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${answers[current.id] === oi ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent/50'}`}>
                <input type="radio" name={`q-${current.id}`} checked={answers[current.id] === oi}
                  onChange={() => setAnswers((prev) => ({ ...prev, [current.id]: oi }))} className="accent-[var(--primary)]" />
                <span className="font-semibold text-sm">{String.fromCharCode(65 + oi)}.</span>
                <span className="text-sm">{option}</span>
              </label>
            ))}
          </div>
          <div className="mt-6 flex justify-between gap-2">
            <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm disabled:opacity-40">
              <ArrowLeft size={14} /> Précédent
            </button>
            {index < questions.length - 1 ? (
              <button type="button" onClick={() => setIndex((i) => i + 1)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
                Suivant <ArrowRight size={14} />
              </button>
            ) : (
              <button type="button" onClick={handleSubmit} disabled={submitting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-success text-white text-sm font-semibold disabled:opacity-50">
                <Send size={14} /> {submitting ? 'Envoi...' : 'Terminer le test'}
              </button>
            )}
          </div>
        </div>

        <div className="app-card p-4 h-fit">
          <div className="flex items-center gap-2 font-semibold mb-3"><ListChecks size={16} /> Navigation</div>
          <div className="grid grid-cols-5 lg:grid-cols-4 gap-2">
            {questions.map((q, qi) => (
              <button key={q.id} type="button" onClick={() => setIndex(qi)}
                className={`h-9 rounded-lg text-sm font-bold border ${index === qi ? 'border-primary bg-primary text-primary-foreground' : answers[q.id] !== undefined ? 'border-success bg-success/10 text-success' : 'border-border text-muted-foreground'}`}>
                {qi + 1}
              </button>
            ))}
          </div>
          <div className="mt-4 text-xs text-muted-foreground">{answered}/{questions.length} répondues</div>
          <button type="button" onClick={handleSubmit} disabled={submitting}
            className="mt-3 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-primary text-primary text-sm font-semibold disabled:opacity-50">
            <Send size={14} /> Soumettre
          </button>
        </div>
      </div>
    </div>
  );
}
