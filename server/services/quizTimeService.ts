import prisma from '../utils/prisma';
import { computeFinPrevue, computeScore, getWindowState, seededShuffle, serverNow } from './quizRules';

export { computeFinPrevue, computeScore, getWindowState, seededShuffle, serverNow };
export type { WindowState } from './quizRules';

export function remainingMs(tentative: { finPrevue: Date }, now = serverNow()): number {
  return Math.max(0, new Date(tentative.finPrevue).getTime() - now.getTime());
}

/** Clôture à la volée une tentative expirée (même si le navigateur est fermé). */
export async function expireIfNeeded(tentativeId: string, now = serverNow()) {
  const tentative = await prisma.tentative.findUnique({ where: { id: tentativeId } });
  if (!tentative || tentative.statut !== 'EN_COURS') return tentative;
  if (now.getTime() < new Date(tentative.finPrevue).getTime()) return tentative;

  const score = await scoreTentative(tentativeId);
  return prisma.tentative.update({
    where: { id: tentativeId },
    data: {
      statut: 'EXPIRE',
      soumisLe: tentative.finPrevue,
      score: score.score,
      scoreMax: score.scoreMax,
      reussi: score.scoreMax > 0 && score.score / score.scoreMax >= (await passageThreshold(tentative.quizId)),
      activeKey: null,
    },
  });
}

export async function passageThreshold(quizId: string): Promise<number> {
  const quiz = await prisma.quiz.findUnique({ where: { id: quizId }, select: { notePassage: true } });
  return Number(quiz?.notePassage ?? 10);
}

/** Score sur 20, calculé UNIQUEMENT côté serveur. */
export async function scoreTentative(tentativeId: string): Promise<{ score: number; scoreMax: number }> {
  const tentative = await prisma.tentative.findUnique({
    where: { id: tentativeId },
    include: {
      reponses: { include: { option: true } },
      quiz: { include: { questions: { include: { options: true } } } },
    },
  });
  if (!tentative) return { score: 0, scoreMax: 0 };

  const autoQuestions = tentative.quiz.questions.filter((q) => q.type !== 'PROBLEME');
  return computeScore(autoQuestions, tentative.reponses);
}

/** Tâche planifiée : clôture les tentatives expirées. */
export function startQuizExpiryWorker() {
  const interval = setInterval(async () => {
    try {
      const expired = await prisma.tentative.findMany({
        where: { statut: 'EN_COURS', finPrevue: { lte: serverNow() } },
        select: { id: true },
        take: 200,
      });
      for (const row of expired) await expireIfNeeded(row.id);
    } catch (error) {
      console.error('[QuizExpiry] erreur', error);
    }
  }, 30_000);
  if ((interval as any).unref) (interval as any).unref();
  return interval;
}
