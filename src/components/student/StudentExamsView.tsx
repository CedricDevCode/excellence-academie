import { useState } from 'react';
import { Clock, ListChecks, Play, Loader2 } from 'lucide-react';
import { fetchPublishedExams } from '../../utils/api';
import { useQuery } from '@tanstack/react-query';
import ExamTakingView from './ExamTakingView';

export default function StudentExamsView() {
  const { data, isLoading } = useQuery({
    queryKey: ['published-exams'],
    queryFn: fetchPublishedExams,
    staleTime: 60_000,
  });
  const [active, setActive] = useState<any>(null);

  if (active) return <ExamTakingView exam={active} />;

  const exams = data || [];

  return (
    <div className="space-y-5">
      <div className="app-card p-5">
        <div className="flex items-center gap-2">
          <ListChecks className="text-primary" size={22} />
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">Examens blancs & QCM</h2>
            <p className="text-xs text-muted-foreground mt-1">Testez vos connaissances en temps limité, avec correction immédiate.</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          <div className="col-span-full flex justify-center py-12"><Loader2 className="animate-spin text-primary" /></div>
        ) : exams.length === 0 ? (
          <div className="app-card col-span-full p-10 text-center text-muted-foreground">Aucun examen disponible pour le moment.</div>
        ) : exams.map((exam: any) => {
          const questions = Array.isArray(exam.questions) ? exam.questions : [];
          const points = questions.reduce((sum: number, q: any) => sum + Number(q.points || 1), 0);
          return (
            <div key={exam.id} className="app-card p-5 flex flex-col">
              <h3 className="font-semibold">{exam.title}</h3>
              {exam.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{exam.description}</p>}
              <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><Clock size={13} /> {exam.durationMin} min</span>
                <span className="flex items-center gap-1"><ListChecks size={13} /> {questions.length} questions</span>
                <span>{points} pts</span>
              </div>
              <button type="button" onClick={() => setActive(exam)}
                className="mt-5 w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold">
                <Play size={14} /> Commencer le test
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
