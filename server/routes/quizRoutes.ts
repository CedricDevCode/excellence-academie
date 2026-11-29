import { Router } from 'express';
import multer from 'multer';
import * as g from '../controllers/quizGenerationController';
import { authenticateToken, requireRole } from '../middleware/authMiddleware';
import { requirePermission, auditAction } from '../middleware/rbacMiddleware';
import { validateBody, createQuizSchema, updateQuizSchema, saveAnswerSchema, submitQuizSchema } from '../middleware/validate';
import * as c from '../controllers/quizController';

const router = Router();
router.use(authenticateToken);

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) cb(null, true);
    else cb(new Error('Seuls les fichiers PDF sont acceptés'));
  },
});

// ─── Génération IA depuis un PDF ──────────────────────────────────────────────
router.post('/generate', requireRole(['ADMIN', 'TEACHER']), pdfUpload.single('file'), g.generateQuestions);
router.get('/generate/:id', g.generationStatus);
router.post('/generate/question/:id/regenerate', requireRole(['ADMIN', 'TEACHER']), g.regenerateQuestion);
router.delete('/generate/document/:id', requireRole(['ADMIN', 'TEACHER']), g.deleteDocument);

// ─── Formateur / Admin ────────────────────────────────────────────────────────
router.get('/', c.listQuizzes);
router.get('/:id', c.getQuiz);
router.post('/', requireRole(['ADMIN', 'TEACHER']), validateBody(createQuizSchema), c.createQuiz);
router.put('/:id', requireRole(['ADMIN', 'TEACHER']), validateBody(updateQuizSchema), c.updateQuiz);
router.post('/:id/duplicate', requireRole(['ADMIN', 'TEACHER']), c.duplicateQuiz);
router.put('/:id/status', requireRole(['ADMIN', 'TEACHER']), c.setQuizStatus);
router.delete('/:id', requireRole(['ADMIN', 'TEACHER']), c.deleteQuiz);
router.get('/:id/results', requireRole(['ADMIN', 'TEACHER']), c.quizResults);

// ─── Étudiant ─────────────────────────────────────────────────────────────────
router.get('/student/list', c.studentQuizzes);
router.get('/student/:id/intro', c.quizIntro);
router.post('/student/:id/start', c.startQuiz);
router.get('/student/attempt/:id', c.getActiveQuiz);
router.get('/student/attempt/:id/remaining', c.quizRemaining);
router.put('/student/attempt/:id/answer', validateBody(saveAnswerSchema), c.saveAnswer);
router.post('/student/attempt/:id/submit', validateBody(submitQuizSchema), c.submitQuiz);
router.get('/student/attempt/:id/result', c.quizResult);
router.post('/student/attempt/:id/event', c.quizEvent);

export default router;
