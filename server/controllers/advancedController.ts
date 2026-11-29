import { Request, Response } from 'express';
import prisma from '../utils/prisma';

const MODELS: Record<string, any> = {
  attendance: prisma.attendance,
  reportcard: prisma.reportCard,
  exam: prisma.exam,
  attempt: prisma.examAttempt,
  lead: prisma.lead,
  invoice: prisma.invoice,
  audit: prisma.auditLog,
};

const WRITE_FIELDS: Record<string, string[]> = {
  attendance: ['studentId', 'courseId', 'date', 'status', 'note', 'recordedById'],
  reportcard: ['studentId', 'period', 'title', 'lines', 'average', 'rank', 'totalStudents', 'comment', 'issuedById', 'issuedAt'],
  exam: ['title', 'description', 'courseId', 'durationMin', 'questions', 'isPublished', 'createdById'],
  attempt: ['examId', 'studentId', 'answers', 'score', 'maxScore', 'percent', 'passed', 'finishedAt'],
  lead: ['name', 'email', 'phone', 'city', 'source', 'status', 'note', 'courseId', 'convertedById', 'convertedAt'],
  invoice: ['number', 'userId', 'paymentId', 'amount', 'status', 'dueAt', 'notes', 'issuedAt'],
};

function pick(entity: string, body: any) {
  const fields = WRITE_FIELDS[entity] || [];
  const out: Record<string, any> = {};
  for (const field of fields) {
    if (body[field] !== undefined) out[field] = body[field];
  }
  return out;
}

function parseJsonFields(entity: string, data: Record<string, any>) {
  for (const key of ['lines', 'questions', 'answers']) {
    if (typeof data[key] === 'string') {
      try { data[key] = JSON.parse(data[key]); } catch { /* on laisse tel quel */ }
    }
  }
  return data;
}

export const options = async (_req: Request, res: Response) => {
  try {
    const [students, courses] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'STUDENT' },
        select: { id: true, name: true, email: true, matricule: true },
        orderBy: { name: 'asc' },
        take: 1000,
      }),
      prisma.course.findMany({ select: { id: true, title: true }, orderBy: { title: 'asc' } }),
    ]);
    res.json({ students, courses });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors du chargement des options' });
  }
};

export const convertLead = async (req: Request, res: Response) => {
  try {
    const lead = await prisma.lead.findUnique({ where: { id: req.params.id } });
    if (!lead) return res.status(404).json({ error: 'Prospect introuvable' });
    const [firstName, ...rest] = lead.name.trim().split(/\s+/);
    const lastName = rest.join(' ') || firstName;
    const existing = lead.email ? await prisma.user.findUnique({ where: { email: lead.email } }) : null;
    let user = existing;
    if (!user) {
      const bcrypt = await import('bcrypt');
      const tempPassword = Math.random().toString(36).slice(-10);
      user = await prisma.user.create({
        data: {
          email: lead.email || `${lead.id}@prospect.local`,
          name: `${firstName} ${lastName}`.trim(),
          role: 'STUDENT',
          telephone: lead.phone,
          ville: lead.city,
          password: await bcrypt.hash(tempPassword, 10),
        },
      });
    }
    const updated = await prisma.lead.update({
      where: { id: lead.id },
      data: { status: 'CONVERTED', convertedAt: new Date(), convertedById: (req as any).user?.id || null },
    });
    res.json({ lead: updated, user: { id: user.id, name: user.name, email: user.email }, tempPasswordGenerated: !existing });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la conversion' });
  }
};

export const submitExamAttempt = async (req: Request, res: Response) => {
  try {
    const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
    if (!exam) return res.status(404).json({ error: 'Examen introuvable' });
    if (!exam.isPublished) return res.status(403).json({ error: 'Examen non publié' });
    const questions = (exam.questions as any[]) || [];
    const answers = req.body?.answers || {};
    let score = 0;
    let maxScore = 0;
    for (const q of questions) {
      const points = Number(q.points || 1);
      maxScore += points;
      if (Number(answers[q.id]) === Number(q.correctIndex)) score += points;
    }
    const percent = maxScore ? (score / maxScore) * 100 : 0;
    const attempt = await prisma.examAttempt.create({
      data: {
        examId: exam.id,
        studentId: (req as any).user.id,
        answers,
        score,
        maxScore,
        percent,
        passed: percent >= 50,
        finishedAt: new Date(),
      },
    });
    res.status(201).json({ attempt, correct: questions.map((q) => ({ id: q.id, correctIndex: q.correctIndex })) });
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de l’envoi du test' });
  }
};

export const nextInvoiceNumber = async (_req: Request, res: Response) => {
  try {
    const count = await prisma.invoice.count();
    const year = new Date().getFullYear();
    res.json({ number: `FAC-${year}-${String(count + 1).padStart(5, '0')}` });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la génération du numéro' });
  }
};

export const list = (entity: string) => async (req: Request, res: Response) => {
  const model = MODELS[entity];
  if (!model) return res.status(404).json({ error: 'Entité inconnue' });
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || '1'));
    const limit = Math.min(200, Math.max(1, parseInt((req.query.limit as string) || '50')));
    const where: any = {};
    for (const key of ['studentId', 'courseId', 'examId', 'status', 'period', 'userId', 'entity']) {
      if (req.query[key]) where[key] = req.query[key];
    }
    const [items, total] = await Promise.all([
      model.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      model.count({ where }),
    ]);
    res.json({ items, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture', details: String(error) });
  }
};

export const get = (entity: string) => async (req: Request, res: Response) => {
  const model = MODELS[entity];
  if (!model) return res.status(404).json({ error: 'Entité inconnue' });
  try {
    const item = await model.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ error: 'Introuvable' });
    res.json(item);
  } catch (error) {
    res.status(500).json({ error: 'Erreur lors de la lecture' });
  }
};

export const create = (entity: string) => async (req: Request, res: Response) => {
  const model = MODELS[entity];
  if (!model) return res.status(404).json({ error: 'Entité inconnue' });
  try {
    const data = parseJsonFields(entity, pick(entity, req.body));
    const item = await model.create({ data });
    res.status(201).json(item);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la création' });
  }
};

export const update = (entity: string) => async (req: Request, res: Response) => {
  const model = MODELS[entity];
  if (!model) return res.status(404).json({ error: 'Entité inconnue' });
  try {
    const data = parseJsonFields(entity, pick(entity, req.body));
    const item = await model.update({ where: { id: req.params.id }, data });
    res.json(item);
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la mise à jour' });
  }
};

export const remove = (entity: string) => async (req: Request, res: Response) => {
  const model = MODELS[entity];
  if (!model) return res.status(404).json({ error: 'Entité inconnue' });
  try {
    await model.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (error: any) {
    res.status(400).json({ error: error?.message || 'Erreur lors de la suppression' });
  }
};
