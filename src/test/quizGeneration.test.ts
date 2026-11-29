import { describe, it, expect } from 'vitest';
import { parseJsonArray } from '../../server/services/ai/QuestionGeneratorInterface';
import { validateGenerated } from '../../server/services/quizValidationService';
import { assertPdf, chunkSections } from '../../server/services/pdfExtractionService';

describe('parseur de réponse IA', () => {
  it('accepte un JSON strict', () => {
    expect(parseJsonArray('[{"type":"QCM_UNIQUE"}]')).toHaveLength(1);
  });

  it('retire les balises markdown', () => {
    const raw = '```json\n[{"a":1}]\n```';
    expect(parseJsonArray(raw)).toEqual([{ a: 1 }]);
  });

  it('rejette une réponse sans tableau', () => {
    expect(() => parseJsonArray('je ne sais pas')).toThrow();
  });
});

describe('validation des questions générées', () => {
  const valid = {
    type: 'QCM_UNIQUE',
    enonce: 'Quelle est la capitale de la Côte d’Ivoire ?',
    options: [
      { texte: 'Yamoussoukro', est_correcte: true },
      { texte: 'Abidjan', est_correcte: false },
    ],
    page_source: 2,
    extrait_source: 'La capitale est Yamoussoukro.',
  };

  it('accepte une question valide', () => {
    expect(validateGenerated([valid], ['QCM_UNIQUE'], 1)).toHaveLength(1);
  });

  it('rejette un QCM unique avec deux bonnes réponses', () => {
    const invalid = { ...valid, options: [
      { texte: 'A', est_correcte: true }, { texte: 'B', est_correcte: true },
    ] };
    expect(() => validateGenerated([invalid], ['QCM_UNIQUE'], 1)).toThrow();
  });

  it('déduplique les énoncés similaires', () => {
    const duplicate = { ...valid, enonce: 'Quelle est la capitale de la Côte d Ivoire ?' };
    expect(validateGenerated([valid, duplicate], ['QCM_UNIQUE'], 5)).toHaveLength(1);
  });

  it('rejette un Vrai/Faux mal formé', () => {
    const invalid = {
      type: 'VRAI_FAUX', enonce: 'Le ciel est bleu aujourd hui à Abidjan',
      options: [{ texte: 'Oui', est_correcte: true }, { texte: 'Non', est_correcte: false }],
    };
    expect(() => validateGenerated([invalid], ['VRAI_FAUX'], 1)).toThrow();
  });
});

describe('extraction PDF', () => {
  it('rejette un fichier qui n’est pas un PDF', () => {
    expect(() => assertPdf(Buffer.from('hello world'))).toThrow('PDF invalide');
  });

  it('accepte un en-tête PDF valide', () => {
    expect(() => assertPdf(Buffer.from('%PDF-1.4 contenu'))).not.toThrow();
  });

  it('répartit les sections en lots cohérents', () => {
    const sections = Array.from({ length: 8 }, (_, i) => ({ page: i + 1, text: `page ${i + 1}` }));
    const groups = chunkSections(sections, 3);
    expect(groups).toHaveLength(3);
    expect(groups.flat()).toHaveLength(8);
  });
});
