import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { audit } from '../services/auditService';
import {
  computeFinPrevue,
  expireIfNeeded,
  getWindowState,
  passageThreshold,
  remainingMs,
  scoreTentative,
  seededShuffle,
  serverNow,
} from '../services/quizTimeService';

const isStaff = (role: string) => ['ADMIN', 'TEACHER'].includes(role);
const TOLERANCE_MS = 5_000;

// ─── Formateur / Admin ─────────────────────────────────────────────────────────

export const listQuizzes = async (req: Request, res: Response) => {
  try {
    const quizzes = await prisma.quiz.findMany({
      where: isStaff((req as any).user.role)
        ? {}
        : { statut: 'PUBLIE' },
      include: {
        course: { select: { id: true, title: true } },
        _count: { select: { questions: true, tentatives: true } },
      },
      orderBy: { dateDebut: 'desc' },
      take: 200,
    });
    res.json(quizzes);
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture des évaluations' });
  }
};

export const getQuiz = async (req: Request, res: Response) => {
  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: req.params.id },
      include: {
        course: { select: { id: true, title: true } },
        questions: {
          orderBy: { ordre: 'asc' },
          include: { options: { orderBy: { ordre: 'asc' } } },
        },
      },
    });
    if (!quiz) return res.status(404).json({ error: 'Évaluation introuvable' });
    res.json(quiz);
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture' });
  }
};

async function writeQuiz(req: Request, res: Response, id?: string) {
  const body = req.body || {};
  const data = {
    courseId: body.courseId,
    titre: body.titre,
    description: body.description || null,
    instructions: body.instructions || null,
    dureeMinutes: Number(body.dureeMinutes ?? 30),
    dateDebut: new Date(body.dateDebut),
    dateFin: new Date(body.dateFin),
    notePassage: Number(body.notePassage ?? 10),
    tentativesMax: Number(body.tentativesMax ?? 1),
    melangerQuestions: Boolean(body.melangerQuestions),
    melangerOptions: Boolean(body.melangerOptions),
    afficherCorrection: body.afficherCorrection || 'APRES_SOUMISSION',
    correctionDelayMinutes: Number(body.correctionDelayMinutes ?? 0),
    statut: body.statut || 'BROUILLON',
    createdById: id ? undefined : (req as any).user?.id,
  };

  const quiz = await prisma.$transaction(async (tx) => {
    const saved = id
      ? await tx.quiz.update({ where: { id }, data })
      : await tx.quiz.create({ data });

    if (Array.isArray(body.questions)) {
      await tx.question.deleteMany({ where: { quizId: saved.id } });
      for (const [qi, q] of body.questions.entries()) {
        const options = q.type === 'VRAI_FAUX'
          ? [
              { texte: 'Vrai', estCorrecte: q.options?.[0]?.estCorrecte === true, ordre: 0 },
              { texte: 'Faux', estCorrecte: q.options?.[0]?.estCorrecte !== true, ordre: 1 },
            ]
          : q.type === 'PROBLEME'
            ? []
            : (q.options || []).map((o: any, oi: number) => ({
                texte: o.texte,
                estCorrecte: Boolean(o.estCorrecte),
                ordre: o.ordre ?? oi,
              }));
        await tx.question.create({
          data: {
            quizId: saved.id,
            type: q.type || 'QCM_UNIQUE',
            enonce: q.enonce,
            explication: q.explication || null,
            donnees: q.donnees || null,
            travailAttendu: q.travailAttendu || null,
            reponseAttendue: q.reponseAttendue || null,
            points: Number(q.points ?? 1),
            ordre: q.ordre ?? qi,
            options: { create: options },
          },
        });
      }
    }
    return saved;
  });

  await audit({ req, action: id ? 'quiz.update' : 'quiz.create', entity: 'quiz', entityId: quiz.id });
  return quiz;
}

export const createQuiz = async (req: Request, res: Response) => {
  try {
    const quiz = await writeQuiz(req, res);
    res.status(201).json(quiz);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la création' });
  }
};

export const updateQuiz = async (req: Request, res: Response) => {
  try {
    const quiz = await writeQuiz(req, res, req.params.id);
    res.json(quiz);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la mise à jour' });
  }
};

export const duplicateQuiz = async (req: Request, res: Response) => {
  try {
    const source = await prisma.quiz.findUnique({
      where: { id: req.params.id },
      include: { questions: { include: { options: true } } },
    });
    if (!source) return res.status(404).json({ error: 'Évaluation introuvable' });
    const copy = await prisma.quiz.create({
      data: {
        courseId: source.courseId,
        titre: `${source.titre} (copie)`,
        description: source.description,
        instructions: source.instructions,
        dureeMinutes: source.dureeMinutes,
        dateDebut: new Date(source.dateFin.getTime() + 24 * 3600_000),
        dateFin: new Date(source.dateFin.getTime() + 48 * 3600_000),
        notePassage: source.notePassage,
        tentativesMax: source.tentativesMax,
        melangerQuestions: source.melangerQuestions,
        melangerOptions: source.melangerOptions,
        afficherCorrection: source.afficherCorrection,
        correctionDelayMinutes: source.correctionDelayMinutes,
        statut: 'BROUILLON',
        createdById: (req as any).user?.id,
        questions: {
          create: source.questions.map((q) => ({
            type: q.type,
            enonce: q.enonce,
            explication: q.explication,
            donnees: q.donnees,
            travailAttendu: q.travailAttendu,
            reponseAttendue: q.reponseAttendue,
            points: q.points,
            ordre: q.ordre,
            options: { create: q.options.map((o) => ({ texte: o.texte, estCorrecte: o.estCorrecte, ordre: o.ordre })) },
          })),
        },
      },
    });
    await audit({ req, action: 'quiz.duplicate', entity: 'quiz', entityId: copy.id });
    res.status(201).json(copy);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la duplication' });
  }
};

export const setQuizStatus = async (req: Request, res: Response) => {
  try {
    const statut = req.body?.statut === 'PUBLIE' ? 'PUBLIE' : 'BROUILLON';
    const quiz = await prisma.quiz.update({ where: { id: req.params.id }, data: { statut } });
    await audit({ req, action: `quiz.${statut.toLowerCase()}`, entity: 'quiz', entityId: quiz.id });
    res.json(quiz);
  } catch (error) {
    res.status(400).json({ error: 'Erreur lors du changement de statut' });
  }
};

export const deleteQuiz = async (req: Request, res: Response) => {
  try {
    await prisma.quiz.delete({ where: { id: req.params.id } });
    await audit({ req, action: 'quiz.delete', entity: 'quiz', entityId: req.params.id });
    res.status(204).end();
  } catch (error) {
    res.status(400).json({ error: 'Erreur lors de la suppression' });
  }
};

export const quizResults = async (req: Request, res: Response) => {
  try {
    const tentatives = await prisma.tentative.findMany({
      where: { quizId: req.params.id, statut: { in: ['SOUMIS', 'EXPIRE'] } },
      include: { etudiant: { select: { id: true, name: true, email: true, matricule: true } } },
      orderBy: { soumisLe: 'desc' },
    });
    const rows = tentatives.map((t) => ({
      id: t.id,
      etudiant: t.etudiant,
      score: t.score,
      scoreMax: t.scoreMax,
      reussi: t.reussi,
      statut: t.statut,
      debutReel: t.debutReel,
      soumisLe: t.soumisLe,
      dureeUtiliseeSec: Math.round(((t.soumisLe?.getTime() || t.debutReel.getTime()) - t.debutReel.getTime()) / 1000),
    }));
    const count = rows.length;
    const average = count ? rows.reduce((s, r) => s + Number(r.score || 0), 0) / count : 0;
    const successRate = count ? (rows.filter((r) => r.reussi).length / count) * 100 : 0;

    if (req.query.export === 'csv') {
      const lines = [
        ['Étudiant', 'Email', 'Matricule', 'Score', 'Score max', 'Réussi', 'Statut', 'Début', 'Soumis le', 'Durée (s)'].join(';'),
        ...rows.map((r) => [
          r.etudiant.name || '', r.etudiant.email || '', r.etudiant.matricule || '',
          r.score ?? '', r.scoreMax ?? '', r.reussi ? 'oui' : 'non', r.statut,
          new Date(r.debutReel).toISOString(), r.soumisLe ? new Date(r.soumisLe).toISOString() : '', r.dureeUtiliseeSec,
        ].join(';')),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="resultats-${req.params.id}.csv"`);
      return res.send(`\uFEFF${lines.join('\n')}`);
    }
    res.json({ rows, stats: { count, average: Number(average.toFixed(2)), successRate: Number(successRate.toFixed(1)) } });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture des résultats' });
  }
};

// ─── Étudiant ──────────────────────────────────────────────────────────────────

async function assertEnrolled(userId: string, courseId: string) {
  const subscription = await prisma.subscription.findFirst({
    where: { userId, courseId, status: { in: ['ACTIVE', 'active'] } },
  });
  return Boolean(subscription);
}

/** Vue liste : statut calculé serveur, jamais de bonne réponse. */
export const studentQuizzes = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const quizzes = await prisma.quiz.findMany({
      where: { statut: 'PUBLIE' },
      include: {
        course: { select: { id: true, title: true } },
        _count: { select: { questions: true } },
      },
      orderBy: { dateDebut: 'asc' },
      take: 200,
    });
    const now = serverNow();
    const items = await Promise.all(quizzes.map(async (quiz) => {
      const tentatives = await prisma.tentative.findMany({
        where: { quizId: quiz.id, etudiantId: userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, statut: true, score: true, scoreMax: true, reussi: true, finPrevue: true, createdAt: true },
      });
      const active = tentatives.find((t) => t.statut === 'EN_COURS');
      const last = tentatives.find((t) => t.statut !== 'EN_COURS');
      const window = getWindowState(quiz, now);
      let statut: string;
      if (active) statut = 'EN_COURS';
      else if (window.state === 'AVANT') statut = 'A_VENIR';
      else if (window.state === 'TERMINE') statut = last ? (last.reussi ? 'REUSSI' : 'ECHOUE') : 'TERMINE';
      else statut = tentatives.length >= quiz.tentativesMax ? 'TENTATIVES_EPUISEES' : 'OUVERT';
      return {
        id: quiz.id,
        titre: quiz.titre,
        description: quiz.description,
        course: quiz.course,
        questionCount: quiz._count.questions,
        dureeMinutes: quiz.dureeMinutes,
        dateDebut: quiz.dateDebut,
        dateFin: quiz.dateFin,
        notePassage: quiz.notePassage,
        tentativesMax: quiz.tentativesMax,
        tentativesUtilisees: tentatives.length,
        statut,
        score: last?.score ?? null,
        scoreMax: last?.scoreMax ?? null,
        activeTentativeId: active?.id ?? null,
        serverTime: now.toISOString(),
        remainingBeforeStartMs: window.remainingBeforeStartMs,
        remainingUntilEndMs: window.remainingUntilEndMs,
      };
    }));
    res.json({ items, serverTime: now.toISOString() });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture des évaluations' });
  }
};

/** Page d'introduction : aucune bonne réponse. */
export const quizIntro = async (req: Request, res: Response) => {
  try {
    const quiz = await prisma.quiz.findUnique({
      where: { id: req.params.id },
      include: { course: { select: { id: true, title: true } }, _count: { select: { questions: true } } },
    });
    if (!quiz || quiz.statut !== 'PUBLIE') return res.status(404).json({ error: 'Évaluation indisponible' });
    const enrolled = await assertEnrolled((req as any).user.id, quiz.courseId);
    if (!enrolled) return res.status(403).json({ error: 'Vous n’êtes pas inscrit à cette formation' });
    const now = serverNow();
    const window = getWindowState(quiz, now);
    const used = await prisma.tentative.count({ where: { quizId: quiz.id, etudiantId: (req as any).user.id } });
    res.json({
      quiz: {
        id: quiz.id, titre: quiz.titre, description: quiz.description, instructions: quiz.instructions,
        course: quiz.course, questionCount: quiz._count.questions, dureeMinutes: quiz.dureeMinutes,
        dateDebut: quiz.dateDebut, dateFin: quiz.dateFin, notePassage: quiz.notePassage,
      },
      window,
      tentativesUtilisees: used,
      tentativesRestantes: Math.max(0, quiz.tentativesMax - used),
      serverTime: now.toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture' });
  }
};

/** Démarrage : heure serveur, fenêtre, inscription, quota. */
export const startQuiz = async (req: Request, res: Response) => {
  try {
    const quiz = await prisma.quiz.findUnique({ where: { id: req.params.id } });
    if (!quiz || quiz.statut !== 'PUBLIE') return res.status(404).json({ error: 'Évaluation indisponible' });
    const userId = (req as any).user.id;
    if (!(await assertEnrolled(userId, quiz.courseId))) {
      return res.status(403).json({ error: 'Vous n’êtes pas inscrit à cette formation' });
    }
    const now = serverNow();
    const window = getWindowState(quiz, now);
    if (window.state === 'AVANT') {
      return res.status(403).json({ error: `Ce quiz ouvre le ${new Date(quiz.dateDebut).toLocaleString('fr-FR')}`, code: 'AVANT_DEBUT', ...window });
    }
    if (window.state === 'TERMINE') {
      return res.status(403).json({ error: 'Ce quiz est terminé', code: 'APRES_FIN', ...window });
    }
    const activeKey = `${quiz.id}:${userId}`;
    const existing = await prisma.tentative.findUnique({ where: { activeKey } });
    if (existing) {
      await expireIfNeeded(existing.id, now);
      const refreshed = await prisma.tentative.findUnique({ where: { id: existing.id } });
      if (refreshed?.statut === 'EN_COURS') return res.json({ tentativeId: refreshed.id, resumed: true });
    }
    const used = await prisma.tentative.count({ where: { quizId: quiz.id, etudiantId: userId } });
    if (used >= quiz.tentativesMax) {
      return res.status(403).json({ error: 'Nombre maximal de tentatives atteint' });
    }

    const questions = await prisma.question.findMany({
      where: { quizId: quiz.id },
      orderBy: { ordre: 'asc' },
      select: { id: true, type: true, options: { select: { id: true }, orderBy: { ordre: 'asc' } } },
    });
    const seed = `${quiz.id}:${userId}:${now.getTime()}`;
    const questionOrder = quiz.melangerQuestions ? seededShuffle(questions.map((q) => q.id), seed) : questions.map((q) => q.id);
    const optionOrder: Record<string, string[]> = {};
    for (const q of questions) {
      optionOrder[q.id] = quiz.melangerOptions
        ? seededShuffle(q.options.map((o) => o.id), `${seed}:${q.id}`)
        : q.options.map((o) => o.id);
    }
    const tentative = await prisma.tentative.create({
      data: {
        quizId: quiz.id,
        etudiantId: userId,
        debutReel: now,
        finPrevue: computeFinPrevue(quiz, now),
        activeKey,
        questionOrder,
        optionOrder,
        lastHeartbeat: now,
      },
    });
    await audit({ req, action: 'quiz.start', entity: 'tentative', entityId: tentative.id });
    res.status(201).json({ tentativeId: tentative.id, resumed: false });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors du démarrage' });
  }
};

async function loadActive(req: Request, res: Response) {
  const tentative = await prisma.tentative.findUnique({
    where: { id: req.params.id },
    include: { quiz: true },
  });
  if (!tentative) {
    res.status(404).json({ error: 'Tentative introuvable' });
    return null;
  }
  if (tentative.etudiantId !== (req as any).user.id) {
    res.status(403).json({ error: 'Cette tentative ne vous appartient pas' });
    return null;
  }
  const now = serverNow();
  const expired = await expireIfNeeded(tentative.id, now);
  if (expired?.statut !== 'EN_COURS') {
    res.status(409).json({ error: 'Cette tentative est terminée', code: 'TENTATIVE_TERMINEE' });
    return null;
  }
  return tentative;
}

/** Reprise après rechargement : temps serveur + questions (sans bonnes réponses). */
export const getActiveQuiz = async (req: Request, res: Response) => {
  try {
    const tentative = await loadActive(req, res);
    if (!tentative) return;
    const questions = await prisma.question.findMany({
      where: { quizId: tentative.quizId },
      include: { options: { select: { id: true, texte: true, ordre: true } } },
    });
    const order = tentative.questionOrder.length ? tentative.questionOrder : questions.map((q) => q.id);
    const ordered = order.map((id) => questions.find((q) => q.id === id)).filter(Boolean) as typeof questions;
    const optionOrder = (tentative.optionOrder as Record<string, string[]>) || {};
    const safeQuestions = ordered.map((q) => ({
      id: q.id,
      type: q.type,
      enonce: q.enonce,
      donnees: q.donnees,
      travailAttendu: q.travailAttendu,
      points: q.points,
      options: (optionOrder[q.id] || q.options.map((o) => o.id))
        .map((id) => q.options.find((o) => o.id === id))
        .filter(Boolean)
        .map((o) => ({ id: o!.id, texte: o!.texte })),
    }));
    const answers = await prisma.reponse.findMany({
      where: { tentativeId: tentative.id },
      select: { questionId: true, optionId: true, reponseTexte: true },
    });
    res.json({
      tentativeId: tentative.id,
      titre: tentative.quiz.titre,
      dureeMinutes: tentative.quiz.dureeMinutes,
      debutReel: tentative.debutReel,
      finPrevue: tentative.finPrevue,
      remainingMs: remainingMs(tentative, serverNow()),
      serverTime: serverNow().toISOString(),
      questions: safeQuestions,
      answers,
    });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la reprise' });
  }
};

/** Sync horloge serveur (anti-décalage). */
export const quizRemaining = async (req: Request, res: Response) => {
  try {
    const tentative = await loadActive(req, res);
    if (!tentative) return;
    await prisma.tentative.update({ where: { id: tentative.id }, data: { lastHeartbeat: serverNow() } });
    res.json({
      remainingMs: remainingMs(tentative, serverNow()),
      serverTime: serverNow().toISOString(),
      finPrevue: tentative.finPrevue,
    });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la synchronisation' });
  }
};

/** Autosave d'une réponse. Remplace les réponses précédentes de la question. */
export const saveAnswer = async (req: Request, res: Response) => {
  try {
    const tentative = await loadActive(req, res);
    if (!tentative) return;
    if (serverNow().getTime() > new Date(tentative.finPrevue).getTime() + TOLERANCE_MS) {
      return res.status(403).json({ error: 'Temps écoulé', code: 'EXPIRE' });
    }
    const { questionId, optionIds, reponseTexte } = req.body;
    const question = await prisma.question.findFirst({ where: { id: questionId, quizId: tentative.quizId } });
    if (!question) return res.status(400).json({ error: 'Question invalide' });

    const choices: string[] = Array.isArray(optionIds) ? optionIds : [];
    if (question.type === 'PROBLEME') {
      const text = typeof reponseTexte === 'string' ? reponseTexte.trim() : '';
      await prisma.$transaction([
        prisma.reponse.deleteMany({ where: { tentativeId: tentative.id, questionId } }),
        ...(text
          ? [prisma.reponse.create({ data: { tentativeId: tentative.id, questionId, optionId: null, reponseTexte: text } })]
          : []),
      ]);
      return res.json({ saved: true, serverTime: serverNow().toISOString() });
    }

    const validOptions = await prisma.option.count({ where: { id: { in: choices }, questionId } });
    if (validOptions !== choices.length) return res.status(400).json({ error: 'Option invalide' });
    const maxOptions = question.type === 'QCM_MULTIPLE' ? 6 : 1;
    if (choices.length > maxOptions) return res.status(400).json({ error: 'Trop de réponses pour ce type de question' });

    await prisma.$transaction([
      prisma.reponse.deleteMany({ where: { tentativeId: tentative.id, questionId } }),
      ...(choices.length
        ? [prisma.reponse.createMany({ data: choices.map((optionId) => ({ tentativeId: tentative.id, questionId, optionId })) })]
        : []),
    ]);
    res.json({ saved: true, serverTime: serverNow().toISOString() });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de l’enregistrement' });
  }
};

/** Soumission : score calculé côté serveur, idempotente. */
export const submitQuiz = async (req: Request, res: Response) => {
  try {
    const tentative = await prisma.tentative.findUnique({ where: { id: req.params.id } });
    if (!tentative) return res.status(404).json({ error: 'Tentative introuvable' });
    if (tentative.etudiantId !== (req as any).user.id) return res.status(403).json({ error: 'Accès refusé' });
    if (tentative.statut !== 'EN_COURS') {
      return res.json({ alreadySubmitted: true, score: tentative.score, scoreMax: tentative.scoreMax, reussi: tentative.reussi });
    }
    const now = serverNow();
    const late = now.getTime() > new Date(tentative.finPrevue).getTime() + TOLERANCE_MS;
    const { score, scoreMax } = await scoreTentative(tentative.id);
    const threshold = await passageThreshold(tentative.quizId);
    const reussi = scoreMax > 0 && score / scoreMax * 20 >= threshold;
    const updated = await prisma.tentative.update({
      where: { id: tentative.id },
      data: {
        statut: late ? 'EXPIRE' : 'SOUMIS',
        soumisLe: late ? tentative.finPrevue : now,
        score,
        scoreMax,
        reussi,
        activeKey: null,
      },
    });
    await audit({ req, action: req.body?.auto ? 'quiz.auto_submit' : 'quiz.submit', entity: 'tentative', entityId: tentative.id });
    res.json({
      tentativeId: updated.id,
      score: updated.score,
      scoreMax: updated.scoreMax,
      reussi: updated.reussi,
      statut: updated.statut,
      soumisLe: updated.soumisLe,
    });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la soumission' });
  }
};

/** Résultat avec correction selon la politique du quiz. */
export const quizResult = async (req: Request, res: Response) => {
  try {
    const tentative = await prisma.tentative.findUnique({
      where: { id: req.params.id },
      include: {
        quiz: { include: { questions: { include: { options: true } } } },
        reponses: true,
      },
    });
    if (!tentative) return res.status(404).json({ error: 'Tentative introuvable' });
    if (tentative.etudiantId !== (req as any).user.id && !(req as any).user.role.includes('ADMIN') && !(req as any).user.role.includes('TEACHER')) {
      return res.status(403).json({ error: 'Accès refusé' });
    }
    const now = serverNow();
    const policy = tentative.quiz.afficherCorrection;
    const endAt = new Date(tentative.quiz.dateFin);
    const submittedAt = tentative.soumisLe ? new Date(tentative.soumisLe) : endAt;
    const delayedAt = new Date(submittedAt.getTime() + Number(tentative.quiz.correctionDelayMinutes || 0) * 60_000);
    const showCorrection =
      policy === 'APRES_SOUMISSION' && tentative.statut !== 'EN_COURS'
      || policy === 'APRES_DATE_FIN' && now >= endAt
      || policy === 'APRES_DELAI' && tentative.statut !== 'EN_COURS' && now >= delayedAt;

    const correctionAvailableAt = policy === 'APRES_DELAI' ? delayedAt : policy === 'APRES_DATE_FIN' ? endAt : null;

    const base = {
      titre: tentative.quiz.titre,
      statut: tentative.statut,
      score: tentative.score,
      scoreMax: tentative.scoreMax,
      reussi: tentative.reussi,
      debutReel: tentative.debutReel,
      soumisLe: tentative.soumisLe,
      remainingMs: remainingMs(tentative, now),
      correctionAvailableAt: correctionAvailableAt ? correctionAvailableAt.toISOString() : null,
    };
    if (!showCorrection) return res.json({ ...base, correction: null });

    const correction = tentative.quiz.questions.map((q) => {
      if (q.type === 'PROBLEME') {
        const answer = tentative.reponses.find((r) => r.questionId === q.id);
        return {
          questionId: q.id,
          type: q.type,
          enonce: q.enonce,
          donnees: q.donnees,
          travailAttendu: q.travailAttendu,
          reponseAttendue: q.reponseAttendue,
          reponseTexte: answer?.reponseTexte || '',
          explication: q.explication,
          givenOptionIds: [],
          correctOptionIds: [],
          correct: null,
          correctionManuelle: true,
          options: [],
        };
      }
      const given = tentative.reponses
        .filter((r) => r.questionId === q.id && r.optionId)
        .map((r) => r.optionId as string);
      const correct = q.options.filter((o) => o.estCorrecte).map((o) => o.id);
      const exact = given.length === correct.length && correct.every((id) => given.includes(id));
      return {
        questionId: q.id,
        type: q.type,
        enonce: q.enonce,
        explication: q.explication,
        givenOptionIds: given,
        correctOptionIds: correct,
        correct: exact,
        correctionManuelle: false,
        options: q.options.map((o) => ({ id: o.id, texte: o.texte, estCorrecte: o.estCorrecte })),
      };
    });
    res.json({ ...base, correction });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture du résultat' });
  }
};

/** Journal d'un événement anti-triche (sortie d'onglet). */
export const quizEvent = async (req: Request, res: Response) => {
  try {
    const tentative = await prisma.tentative.findUnique({ where: { id: req.params.id } });
    if (!tentative || tentative.etudiantId !== (req as any).user.id) return res.status(403).json({ error: 'Accès refusé' });
    const type = req.body?.type;
    if (type === 'TAB_SWITCH') {
      await prisma.tentative.update({ where: { id: tentative.id }, data: { tabSwitches: { increment: 1 } } });
    }
    await audit({ req, action: `quiz.event.${type || 'unknown'}`, entity: 'tentative', entityId: tentative.id });
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: 'Erreur lors de l’enregistrement de l’événement' });
  }
};
