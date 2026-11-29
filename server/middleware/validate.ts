import { z } from 'zod';
import { Request, Response, NextFunction } from 'express';

// ─── Auth Schemas ────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().email('Email invalide').max(255),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères').max(128),
});

export const registerSchema = z.object({
  email: z.string().email('Email invalide').max(255),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères').max(128),
  name: z.string().max(100).optional(),
  nom: z.string().max(100).optional(),
  prenom: z.string().max(100).optional(),
  telephone: z.string().max(20).optional(),
  pays: z.string().max(100).optional(),
  ville: z.string().max(100).optional(),
});

/** Schéma du parcours complet : conserve les champs d'inscription (concours, mode, remise…). */
export const registerAndPaySchema = registerSchema.extend({
  courseIds: z.array(z.string().min(1)).min(1, 'Au moins un concours est requis'),
  mode: z.string().max(30).optional(),
  coursParticuliers: z.union([z.boolean(), z.string()]).optional(),
  paymentMethod: z.string().max(50).optional(),
  geniusPhone: z.string().max(30).optional(),
  dateNaissance: z.string().max(50).optional(),
  dateInscription: z.string().max(50).optional(),
  remiseAmount: z.union([z.number(), z.string()]).optional(),
  remiseNote: z.string().max(500).optional(),
  remiseDate: z.string().max(50).optional(),
  _hp: z.string().max(200).optional(),
  _ts: z.number().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Email invalide').max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token requis').max(128),
  newPassword: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères').max(128),
});

// ─── Evaluation Schemas ──────────────────────────────────────────────────────

export const createEvaluationSchema = z.object({
  title: z.string().min(1, 'Le titre est requis').max(200),
  score: z.number().min(0).max(100).nullable().optional(),
  maxScore: z.number().min(0).max(100).nullable().optional(),
  comments: z.string().max(2000).optional(),
  studentId: z.string().uuid('ID étudiant invalide'),
  courseId: z.string().uuid().nullable().optional(),
});

export const updateEvaluationSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  score: z.number().min(0).max(100).nullable().optional(),
  maxScore: z.number().min(0).max(100).nullable().optional(),
  comments: z.string().max(2000).optional(),
});

// ─── Quiz / Évaluation Schemas ────────────────────────────────────────────────

const quizQuestionSchema = z.object({
  id: z.string().optional(),
  type: z.enum(['QCM_UNIQUE', 'QCM_MULTIPLE', 'VRAI_FAUX', 'PROBLEME']).default('QCM_UNIQUE'),
  enonce: z.string().min(1, 'Énoncé requis').max(2000),
  donnees: z.string().max(4000).optional(),
  travailAttendu: z.string().max(4000).optional(),
  reponseAttendue: z.string().max(4000).optional(),
  explication: z.string().max(2000).optional(),
  points: z.number().min(0.5).max(100).default(1),
  ordre: z.number().int().min(0).optional(),
  options: z.array(z.object({
    id: z.string().optional(),
    texte: z.string().min(1).max(500),
    estCorrecte: z.boolean().default(false),
    ordre: z.number().int().min(0).optional(),
  })).max(6, '6 options maximum').optional(),
}).superRefine((value, ctx) => {
  if (value.type === 'PROBLEME') {
    if (!value.reponseAttendue?.trim()) {
      ctx.addIssue({ code: 'custom', message: 'Réponse attendue requise', path: ['reponseAttendue'] });
    }
    return;
  }
  if ((value.options || []).length < 2) {
    ctx.addIssue({ code: 'custom', message: 'Au moins 2 options', path: ['options'] });
  }
});

const quizBaseSchema = z.object({
  courseId: z.string().uuid('Formation invalide'),
  titre: z.string().min(1, 'Titre requis').max(200),
  description: z.string().max(2000).optional(),
  instructions: z.string().max(4000).optional(),
  dureeMinutes: z.number().int().min(1).max(600).default(30),
  dateDebut: z.string().datetime({ offset: true }).or(z.string().min(10)),
  dateFin: z.string().datetime({ offset: true }).or(z.string().min(10)),
  notePassage: z.number().min(0).max(20).default(10),
  tentativesMax: z.number().int().min(1).max(20).default(1),
  melangerQuestions: z.boolean().default(false),
  melangerOptions: z.boolean().default(false),
  afficherCorrection: z.enum(['JAMAIS', 'APRES_SOUMISSION', 'APRES_DATE_FIN', 'APRES_DELAI']).default('APRES_SOUMISSION'),
  correctionDelayMinutes: z.number().int().min(0).max(10080).default(0),
  statut: z.enum(['BROUILLON', 'PUBLIE']).default('BROUILLON'),
  questions: z.array(quizQuestionSchema).min(1, 'Au moins une question'),
});

export const createQuizSchema = quizBaseSchema
  .refine((data) => new Date(data.dateFin) > new Date(data.dateDebut), {
    message: 'La date de fin doit être postérieure à la date de début',
    path: ['dateFin'],
  })
  .refine((data) => data.afficherCorrection !== 'APRES_DELAI' || data.correctionDelayMinutes > 0, {
    message: 'Choisissez un délai supérieur à zéro',
    path: ['correctionDelayMinutes'],
  });

export const updateQuizSchema = quizBaseSchema.partial().extend({
  questions: z.array(quizQuestionSchema).optional(),
});

export const saveAnswerSchema = z.object({
  questionId: z.string().uuid(),
  optionIds: z.array(z.string().uuid()).max(6).optional(),
  reponseTexte: z.string().max(5000).optional(),
}).refine((data) => (data.optionIds?.length || 0) > 0 || !!data.reponseTexte?.trim(), {
  message: 'Réponse requise',
});

export const submitQuizSchema = z.object({
  auto: z.boolean().optional(),
});

// ─── Session Schemas ─────────────────────────────────────────────────────────

export const createSessionSchema = z.object({
  teacherId: z.string().uuid('ID enseignant invalide'),
  courseId: z.string().uuid().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format de date invalide (YYYY-MM-DD)'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format heure invalide (HH:MM)'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format heure invalide (HH:MM)'),
  type: z.enum(['PRESENTIEL', 'ONLINE'], { errorMap: () => ({ message: 'Type doit être PRESENTIEL ou ONLINE' }) }),
  location: z.string().max(500).optional(),
  description: z.string().max(500).optional(),
  notifyStudents: z.boolean().optional(),
});

// ─── Middleware ───────────────────────────────────────────────────────────────

export function validateBody(schema: z.ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.errors.map(e => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return res.status(400).json({
        error: 'Données invalides',
        details: errors,
      });
    }
    req.body = result.data;
    next();
  };
}
