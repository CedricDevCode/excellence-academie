import { describe, it, expect } from 'vitest';
import { computeFinPrevue, computeScore, getWindowState, seededShuffle } from '../../server/services/quizRules';

describe('règles de temps (serveur)', () => {
  const now = new Date('2026-06-15T10:00:00.000Z');
  const quiz = {
    dureeMinutes: 30,
    dateDebut: new Date('2026-06-15T09:00:00.000Z'),
    dateFin: new Date('2026-06-15T11:00:00.000Z'),
  };

  it('refuse un démarrage avant dateDebut', () => {
    const before = new Date('2026-06-15T08:59:59.000Z');
    const state = getWindowState(quiz, before);
    expect(state.state).toBe('AVANT');
    expect(state.remainingBeforeStartMs).toBe(1000);
  });

  it('refuse un démarrage après dateFin', () => {
    const after = new Date('2026-06-15T11:00:01.000Z');
    expect(getWindowState(quiz, after).state).toBe('TERMINE');
  });

  it('calcule finPrevue = maintenant + durée quand c\'est avant la clôture', () => {
    const fin = computeFinPrevue(quiz, now);
    expect(fin.toISOString()).toBe('2026-06-15T10:30:00.000Z');
  });

  it('calcule finPrevue = dateFin si l\'étudiant démarre tard', () => {
    const late = new Date('2026-06-15T10:45:00.000Z');
    const fin = computeFinPrevue(quiz, late);
    expect(fin.toISOString()).toBe('2026-06-15T11:00:00.000Z');
  });

  it('mélange déterministe : même graine = même ordre', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    expect(seededShuffle(items, 'seed-1')).toEqual(seededShuffle(items, 'seed-1'));
    expect(seededShuffle(items, 'seed-1')).not.toEqual(seededShuffle(items, 'seed-2'));
  });
});

describe('calcul du score (serveur uniquement)', () => {
  const questions = [
    { id: 'q1', points: 2, options: [{ id: 'a', estCorrecte: true }, { id: 'b', estCorrecte: false }] },
    { id: 'q2', points: 3, options: [
      { id: 'c', estCorrecte: true }, { id: 'd', estCorrecte: true }, { id: 'e', estCorrecte: false },
    ] },
    { id: 'q3', points: 1, options: [{ id: 'v', estCorrecte: true }, { id: 'f', estCorrecte: false }] },
  ];

  it('QCM unique et Vrai/Faux', () => {
    const result = computeScore(questions, [
      { questionId: 'q1', optionId: 'a' },
      { questionId: 'q3', optionId: 'f' },
    ]);
    expect(result).toEqual({ score: 2, scoreMax: 6 });
  });

  it('QCM multiple : toutes les bonnes réponses, sans extra', () => {
    const result = computeScore(questions, [
      { questionId: 'q2', optionId: 'd' },
      { questionId: 'q2', optionId: 'c' },
    ]);
    expect(result).toEqual({ score: 3, scoreMax: 6 });
  });

  it('QCM multiple : une réponse manquante = 0 point', () => {
    const result = computeScore(questions, [{ questionId: 'q2', optionId: 'c' }]);
    expect(result.score).toBe(0);
  });

  it('une réponse sur une autre question est ignorée', () => {
    const result = computeScore(questions, [{ questionId: 'q1', optionId: 'zzz' }]);
    expect(result.score).toBe(0);
  });
});
