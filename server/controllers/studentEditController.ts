import crypto from 'crypto';
import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { calcRegistrationTotal, calcMonthlyTotal, monthlyAmountForCourse } from '../constants';
import { computeNextDueDate } from '../utils/dueDate';
import { sendDirectEmail } from './notificationController';

const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_EMAIL = process.env.CASH_OTP_EMAIL?.trim() || 'ea@exacademie.com';
const editOtpStore = new Map<string, { userId: string; changes: any; otp: string; expiresAt: number }>();

const storeKey = (req: Request) => String((req as any).user?.id);

function sanitizeChanges(body: any) {
  const changes: any = {};
  const strings = ['name', 'email', 'telephone', 'pays', 'ville', 'matricule', 'dateInscription', 'nextPayment', 'remiseAmount', 'remiseNote', 'remiseDate', 'formule'];
  for (const field of strings) {
    if (body?.[field] !== undefined) changes[field] = String(body[field]).trim();
  }
  for (const field of ['isActive', 'coursParticuliers']) {
    if (body?.[field] !== undefined) changes[field] = Boolean(body[field]);
  }
  if (Array.isArray(body?.courseIds)) changes.courseIds = body.courseIds.map(String);
  return changes;
}

function summaryOf(changes: any) {
  const labels: Record<string, string> = {
    name: 'Nom', email: 'Email', telephone: 'Téléphone', pays: 'Pays', ville: 'Ville',
    matricule: 'Matricule', dateInscription: 'Date d’inscription', nextPayment: 'Prochaine échéance',
    remiseAmount: 'Remise', remiseNote: 'Motif de remise', courseIds: 'Concours', formule: 'Formule',
    coursParticuliers: 'Cours particuliers', isActive: 'Statut',
  };
  return Object.keys(changes)
    .filter((key) => key !== 'remiseDate')
    .map((key) => labels[key] || key)
    .join(', ');
}

async function mailOtp(otp: string, studentName: string) {
  await sendDirectEmail(
    OTP_EMAIL,
    'Code OTP - modification des informations d’un étudiant',
    `<div style="font-family:sans-serif;padding:20px">
      <h2 style="color:#c97e00">Modification d’un étudiant</h2>
      <p>Un administrateur souhaite modifier les informations de <strong>${studentName || 'un étudiant'}</strong>.</p>
      <p style="font-size:22px;font-weight:bold;letter-spacing:4px">${otp}</p>
      <p style="font-size:12px;color:#888">Ce code expire dans 15 minutes. Ne le partagez pas.</p>
    </div>`,
  );
}

export const initStudentEditOtp = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const student = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, role: true } });
    if (!student || student.role !== 'STUDENT') return res.status(404).json({ error: 'Étudiant introuvable' });
    const changes = sanitizeChanges(req.body);
    if (!Object.keys(changes).length) return res.status(400).json({ error: 'Aucune modification fournie' });

    const otp = String(crypto.randomInt(100000, 1000000));
    const expiresAt = Date.now() + OTP_TTL_MS;
    editOtpStore.set(storeKey(req), { userId: id, changes, otp, expiresAt });
    try {
      await mailOtp(otp, student.name || '');
    } catch {
      editOtpStore.delete(storeKey(req));
      return res.status(502).json({ error: 'Impossible d’envoyer le code OTP' });
    }
    res.json({ success: true, otpEmail: OTP_EMAIL, expiresAt, expiresInSeconds: OTP_TTL_MS / 1000, summary: summaryOf(changes) });
  } catch (error) {
    console.error('Student edit OTP init error:', error);
    res.status(500).json({ error: 'Impossible d’initier la modification' });
  }
};

export const resendStudentEditOtp = async (req: Request, res: Response) => {
  try {
    const pending = editOtpStore.get(storeKey(req));
    if (!pending || pending.userId !== String(req.params.id)) {
      return res.status(400).json({ error: 'Aucune modification en attente' });
    }
    const otp = String(crypto.randomInt(100000, 1000000));
    pending.otp = otp;
    pending.expiresAt = Date.now() + OTP_TTL_MS;
    await mailOtp(otp, '');
    res.json({ success: true, otpEmail: OTP_EMAIL, expiresAt: pending.expiresAt, expiresInSeconds: OTP_TTL_MS / 1000 });
  } catch (error) {
    console.error('Student edit OTP resend error:', error);
    res.status(500).json({ error: 'Impossible de renvoyer le code' });
  }
};

export const confirmStudentEditOtp = async (req: Request, res: Response) => {
  try {
    const pending = editOtpStore.get(storeKey(req));
    if (!pending || pending.userId !== String(req.params.id)) {
      return res.status(400).json({ error: 'Aucune modification en attente' });
    }
    if (pending.expiresAt < Date.now()) {
      editOtpStore.delete(storeKey(req));
      return res.status(400).json({ error: 'Code OTP expiré' });
    }
    if (pending.otp !== String(req.body?.otp || '').trim()) {
      return res.status(400).json({ error: 'Code OTP incorrect' });
    }

    const changes = pending.changes;
    if (changes.email) {
      const taken = await prisma.user.findFirst({ where: { email: changes.email, id: { not: pending.userId } }, select: { id: true } });
      if (taken) return res.status(409).json({ error: 'Cet email est déjà utilisé' });
    }

    const userId = pending.userId;
    const inscriptionDate = changes.dateInscription ? new Date(changes.dateInscription) : null;
    if (inscriptionDate && Number.isNaN(inscriptionDate.getTime())) {
      return res.status(400).json({ error: 'Date d’inscription invalide' });
    }
    const nextPaymentDate = changes.nextPayment ? new Date(changes.nextPayment) : null;
    if (nextPaymentDate && Number.isNaN(nextPaymentDate.getTime())) {
      return res.status(400).json({ error: 'Date d’échéance invalide' });
    }

    await prisma.$transaction(async (tx) => {
      const userData: any = {};
      for (const field of ['name', 'email', 'telephone', 'pays', 'ville', 'matricule', 'isActive']) {
        if (changes[field] !== undefined) userData[field] = changes[field];
      }
      if (inscriptionDate) userData.createdAt = inscriptionDate;
      if (Object.keys(userData).length) await tx.user.update({ where: { id: userId }, data: userData });

      const courses = changes.courseIds
        ? await tx.course.findMany({ where: { id: { in: changes.courseIds } } })
        : [];
      const currentSubs = await tx.subscription.findMany({ where: { userId } });
      const pays = changes.pays || (await tx.user.findUnique({ where: { id: userId }, select: { pays: true } }))?.pays || '';
      const formule = changes.formule || 'presentiel';
      const coursParticuliers = Boolean(changes.coursParticuliers);
      const monthlyTotal = courses.length ? calcMonthlyTotal(courses, coursParticuliers, pays, formule) : 0;

      if (changes.courseIds) {
        for (const sub of currentSubs) {
          if (!changes.courseIds.includes(sub.courseId) && sub.status !== 'CANCELLED') {
            await tx.subscription.update({ where: { id: sub.id }, data: { status: 'CANCELLED' } });
          }
        }
        for (const [index, course] of courses.entries()) {
          const existing = currentSubs.find((s) => s.courseId === course.id);
          const data: any = {
            amount: monthlyAmountForCourse(monthlyTotal, index),
            formule,
            coursParticuliers,
            status: 'ACTIVE',
          };
          if (nextPaymentDate) data.nextPayment = nextPaymentDate;
          if (existing) await tx.subscription.update({ where: { id: existing.id }, data });
          else {
            await tx.subscription.create({
              data: {
                userId,
                courseId: course.id,
                amount: data.amount,
                formule,
                coursParticuliers,
                status: 'ACTIVE',
                nextPayment: nextPaymentDate || computeNextDueDate(inscriptionDate || new Date(), 1),
              },
            });
          }
        }
      } else if (nextPaymentDate || changes.formule !== undefined || changes.coursParticuliers !== undefined) {
        const data: any = {};
        if (nextPaymentDate) data.nextPayment = nextPaymentDate;
        if (changes.formule !== undefined) data.formule = formule;
        if (changes.coursParticuliers !== undefined) data.coursParticuliers = coursParticuliers;
        await tx.subscription.updateMany({ where: { userId, status: 'ACTIVE' }, data });
      }

      if (changes.remiseAmount !== undefined || inscriptionDate) {
        const registration = await tx.payment.findFirst({
          where: { userId, type: { in: ['REGISTRATION', 'INSCRIPTION'] } },
          orderBy: { createdAt: 'asc' },
        });
        if (registration) {
          const gross = courses.length
            ? calcRegistrationTotal(courses, coursParticuliers, pays, changes.ville || '')
            : Number(registration.amount) + Number(registration.discountAmount || 0);
          const remise = Math.min(Math.max(0, Number(changes.remiseAmount ?? registration.discountAmount ?? 0)), gross);
          const data: any = {};
          if (changes.remiseAmount !== undefined) {
            if (remise > 0 && !changes.remiseNote && !registration.discountNote) {
              throw Object.assign(new Error('Un motif de remise est obligatoire'), { status: 400 });
            }
            data.amount = gross - remise;
            data.discountAmount = remise;
            data.discountNote = changes.remiseNote ?? registration.discountNote ?? null;
            data.discountDate = changes.remiseDate ? new Date(changes.remiseDate) : registration.discountDate;
          }
          if (inscriptionDate) data.createdAt = inscriptionDate;
          await tx.payment.update({ where: { id: registration.id }, data });
        }
      }
    });

    editOtpStore.delete(storeKey(req));
    res.json({ success: true });
  } catch (error: any) {
    console.error('Student edit OTP confirm error:', error);
    res.status(error?.status || 500).json({ error: error?.message || 'Impossible d’appliquer les modifications' });
  }
};
