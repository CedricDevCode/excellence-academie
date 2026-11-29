import prisma from '../utils/prisma';
import { getGenerator } from './ai';
import { chunkSections, extractPdf } from './pdfExtractionService';
import { validateGenerated } from './quizValidationService';

const update = (id: string, data: any) => prisma.generationJob.update({ where: { id }, data });

export async function runGenerationJob(jobId: string) {
  try {
    const job = await prisma.generationJob.findUnique({ where: { id: jobId } });
    if (!job) return;
    const document = await prisma.quizDocument.findUnique({ where: { id: job.documentId } });
    if (!document) throw new Error('Document introuvable');

    await update(jobId, { status: 'EXTRACTION', progress: 10 });
    const sections = await extractPdf(Buffer.from(document.data), job.pageFrom || undefined, job.pageTo || undefined);
    const groups = chunkSections(sections, Math.min(4, Math.max(1, Math.ceil(job.questionCount / 3))));
    const generator = getGenerator();
    const types = job.types as string[];
    const all: any[] = [];
    const pdfBase64 = sections.length === 0 ? Buffer.from(document.data).toString('base64') : undefined;

    for (const [index, group] of groups.entries()) {
      const perGroup = Math.max(1, Math.ceil(job.questionCount / groups.length));
      let generated: any[] = [];
      let lastError = '';
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const result = await generator.generate({
            sections: group,
            questionCount: perGroup,
            types,
            difficulty: job.difficulty,
            language: job.language,
            pdfBase64,
          });
          generated = validateGenerated(result.questions, types, perGroup);
          await update(jobId, {
            tokens: { increment: result.tokens },
            costEstimate: { increment: result.cost },
          });
          lastError = '';
          break;
        } catch (error: any) {
          lastError = error?.message || 'Erreur IA inconnue';
        }
      }
      if (!generated.length) throw new Error(`${lastError || 'Génération impossible'} (lot ${index + 1})`);
      all.push(...generated);
      await update(jobId, { progress: 10 + Math.round(((index + 1) / groups.length) * 75), generatedCount: all.length });
    }

    await update(jobId, { status: 'GENERATION', progress: 90 });
    let order = await prisma.question.count({ where: { quizId: job.quizId } });
    for (const question of all.slice(0, job.questionCount)) {
      await prisma.question.create({
        data: {
          quizId: job.quizId,
          type: question.type,
          enonce: question.enonce,
          explication: question.explication || null,
          points: 1,
          ordre: order++,
          sourcePage: question.page_source ?? null,
          sourceExtrait: question.extrait_source ?? null,
          generated: true,
          difficulte: question.difficulte || job.difficulty,
          options: {
            create: question.options.map((option: any, oi: number) => ({
              texte: option.texte,
              estCorrecte: Boolean(option.est_correcte),
              ordre: oi,
            })),
          },
        },
      });
    }
    await update(jobId, { status: 'TERMINE', progress: 100, generatedCount: Math.min(all.length, job.questionCount) });
  } catch (error: any) {
    await update(jobId, { status: 'ERREUR', error: error?.message || 'Erreur inconnue' }).catch(() => {});
  }
}

export function startGenerationJob(jobId: string) {
  setImmediate(() => { void runGenerationJob(jobId); });
}
