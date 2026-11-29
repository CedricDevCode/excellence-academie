import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { audit } from '../services/auditService';
import { assertPdf } from '../services/pdfExtractionService';
import { getGenerator } from '../services/ai';
import { startGenerationJob } from '../services/quizGenerationService';
import { validateGenerated } from '../services/quizValidationService';

const MAX_SIZE = 20 * 1024 * 1024;
const DAILY_QUOTA = 20;

export const generateQuestions = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const role = (req as any).user.role;
    const quizId = String(req.body?.quizId || '');
    if (!quizId) return res.status(400).json({ error: 'Quiz requis' });
    const quiz = await prisma.quiz.findUnique({ where: { id: quizId } });
    if (!quiz) return res.status(404).json({ error: 'Évaluation introuvable' });
    if (quiz.createdById && quiz.createdById !== userId && role !== 'ADMIN') {
      return res.status(403).json({ error: 'Vous n’êtes pas propriétaire de cette évaluation' });
    }

    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Fichier PDF requis' });
    if (file.size > MAX_SIZE) return res.status(400).json({ error: 'PDF trop volumineux (20 Mo maximum)' });
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({ error: 'Seuls les fichiers PDF sont acceptés' });
    }
    try { assertPdf(file.buffer); } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const usedToday = await prisma.generationJob.count({ where: { createdById: userId, createdAt: { gte: startOfDay } } });
    if (usedToday >= DAILY_QUOTA) return res.status(429).json({ error: 'Quota de générations quotidien atteint' });

    const questionCount = Math.min(50, Math.max(1, Number(req.body?.questionCount || 10)));
    const types = JSON.parse(String(req.body?.types || '["QCM_UNIQUE"]'));
    if (!Array.isArray(types) || types.length === 0) return res.status(400).json({ error: 'Types de questions invalides' });

    const document = await prisma.quizDocument.create({
      data: {
        quizId,
        courseId: quiz.courseId,
        fileName: file.originalname.slice(0, 200),
        mimeType: 'application/pdf',
        data: file.buffer,
        size: file.size,
        uploadedById: userId,
      },
    });

    const job = await prisma.generationJob.create({
      data: {
        quizId,
        documentId: document.id,
        questionCount,
        types,
        difficulty: String(req.body?.difficulty || 'moyen'),
        language: String(req.body?.language || 'fr'),
        pageFrom: req.body?.pageFrom ? Number(req.body.pageFrom) : null,
        pageTo: req.body?.pageTo ? Number(req.body.pageTo) : null,
        createdById: userId,
      },
    });
    await audit({ req, action: 'quiz.generate.start', entity: 'generationJob', entityId: job.id, details: { questionCount, types } });
    startGenerationJob(job.id);
    res.status(202).json({ jobId: job.id });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors du lancement de la génération' });
  }
};

export const generationStatus = async (req: Request, res: Response) => {
  try {
    const job = await prisma.generationJob.findUnique({ where: { id: req.params.id } });
    if (!job) return res.status(404).json({ error: 'Job introuvable' });
    if (job.createdById !== (req as any).user.id && (req as any).user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    res.json({
      id: job.id,
      status: job.status,
      progress: job.progress,
      generatedCount: job.generatedCount,
      tokens: job.tokens,
      costEstimate: job.costEstimate,
      error: job.error,
    });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture du job' });
  }
};

export const regenerateQuestion = async (req: Request, res: Response) => {
  try {
    const question = await prisma.question.findUnique({ where: { id: req.params.id }, include: { quiz: true, options: true } });
    if (!question) return res.status(404).json({ error: 'Question introuvable' });
    const result = await getGenerator().generate({
      sections: [{ page: question.sourcePage || 1, text: question.sourceExtrait || question.enonce }],
      questionCount: 1,
      types: [question.type],
      difficulty: question.difficulte || 'moyen',
      language: 'fr',
    });
    const validated = validateGenerated(result.questions, [question.type], 1);
    const fresh = validated[0];
    const updated = await prisma.question.update({
      where: { id: question.id },
      data: {
        enonce: fresh.enonce,
        explication: fresh.explication || null,
        options: { deleteMany: {}, create: fresh.options.map((o, oi) => ({ texte: o.texte, estCorrecte: o.est_correcte, ordre: oi })) },
      },
      include: { options: true },
    });
    await audit({ req, action: 'quiz.question.regenerate', entity: 'question', entityId: question.id });
    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Régénération impossible' });
  }
};

export const deleteDocument = async (req: Request, res: Response) => {
  try {
    await prisma.quizDocument.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: 'Erreur lors de la suppression' });
  }
};
