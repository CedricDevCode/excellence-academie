import { z } from 'zod';
import { GeneratedQuestion } from './ai/QuestionGeneratorInterface';

const generatedSchema = z.object({
  type: z.enum(['QCM_UNIQUE', 'QCM_MULTIPLE', 'VRAI_FAUX']),
  enonce: z.string().trim().min(8, 'Énoncé trop court').max(2000),
  options: z.array(z.object({
    texte: z.string().trim().min(1).max(500),
    est_correcte: z.boolean(),
  })).min(2).max(6),
  explication: z.string().max(2000).optional(),
  page_source: z.number().int().positive().optional(),
  extrait_source: z.string().max(300).optional(),
  difficulte: z.enum(['facile', 'moyen', 'difficile']).optional(),
});

function normalize(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function similarity(a: string, b: string) {
  const wordsA = new Set(normalize(a).split(' ').filter((w) => w.length > 2));
  const wordsB = new Set(normalize(b).split(' ').filter((w) => w.length > 2));
  if (!wordsA.size || !wordsB.size) return 0;
  let intersection = 0;
  for (const word of wordsA) if (wordsB.has(word)) intersection++;
  return intersection / Math.min(wordsA.size, wordsB.size);
}

export function validateGenerated(raw: unknown[], allowedTypes: string[], count: number): GeneratedQuestion[] {
  const accepted: GeneratedQuestion[] = [];
  for (const item of raw) {
    const parsed = generatedSchema.safeParse(item);
    if (!parsed.success) continue;
    const question = parsed.data as GeneratedQuestion;
    if (!allowedTypes.includes(question.type)) continue;
    const correct = question.options.filter((o) => o.est_correcte).length;
    if (correct < 1) continue;
    if (question.type === 'QCM_UNIQUE' && correct !== 1) continue;
    if (question.type === 'VRAI_FAUX' && (question.options.length !== 2 || correct !== 1)) continue;
    if (question.type === 'VRAI_FAUX') {
      const labels = question.options.map((o) => normalize(o.texte));
      if (!labels.includes('vrai') || !labels.includes('faux')) continue;
    }
    if (accepted.some((existing) => similarity(existing.enonce, question.enonce) > 0.75)) continue;
    accepted.push(question);
    if (accepted.length >= count) break;
  }
  if (accepted.length === 0) throw new Error('Aucune question valide n\'a été générée');
  return accepted;
}
