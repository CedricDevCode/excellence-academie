export const serverNow = () => new Date();

export type WindowState = {
  state: 'AVANT' | 'OUVERT' | 'TERMINE';
  remainingBeforeStartMs: number;
  remainingUntilEndMs: number;
  serverTime: string;
};

export function getWindowState(quiz: { dateDebut: Date; dateFin: Date }, now = serverNow()): WindowState {
  const start = new Date(quiz.dateDebut).getTime();
  const end = new Date(quiz.dateFin).getTime();
  const current = now.getTime();
  if (current < start) {
    return { state: 'AVANT', remainingBeforeStartMs: start - current, remainingUntilEndMs: end - start, serverTime: now.toISOString() };
  }
  if (current >= end) {
    return { state: 'TERMINE', remainingBeforeStartMs: 0, remainingUntilEndMs: 0, serverTime: now.toISOString() };
  }
  return { state: 'OUVERT', remainingBeforeStartMs: 0, remainingUntilEndMs: end - current, serverTime: now.toISOString() };
}

export function computeFinPrevue(quiz: { dureeMinutes: number; dateFin: Date }, now = serverNow()): Date {
  const byDuration = new Date(now.getTime() + Math.max(1, quiz.dureeMinutes) * 60_000);
  const hardEnd = new Date(quiz.dateFin);
  return byDuration < hardEnd ? byDuration : hardEnd;
}

export function computeScore(
  questions: Array<{ id: string; points: number | string; options: Array<{ id: string; estCorrecte: boolean }> }>,
  reponses: Array<{ questionId: string; optionId: string }>,
): { score: number; scoreMax: number } {
  let score = 0;
  let scoreMax = 0;
  for (const question of questions) {
    scoreMax += Number(question.points);
    const correct = question.options.filter((o) => o.estCorrecte).map((o) => o.id).sort();
    const given = reponses.filter((r) => r.questionId === question.id).map((r) => r.optionId).sort();
    if (correct.length === 0 || given.length === 0) continue;
    const exact = correct.length === given.length && correct.every((id, i) => id === given[i]);
    if (exact) score += Number(question.points);
  }
  return { score: Number(score.toFixed(2)), scoreMax: Number(scoreMax.toFixed(2)) };
}

export function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const random = () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
