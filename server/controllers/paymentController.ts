import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { METHOD_TO_GP } from '../constants';
import { GENIUSPAY_API_BASE, geniusPayHeaders, handleGeniusPayResponse } from '../utils/geniuspay';
import { resolveStoredType } from '../utils/paymentType';
import { generateUniqueReceiptNumber } from '../utils/generators';
import { sendNotification, sendNotificationToRole } from './notificationController';

export const getMyPayments = async (req: Request, res: Response) => {
  try {
    const payments = await prisma.payment.findMany({
      where: { userId: req.user.id },
      include: {
        course: { select: { id: true, title: true } },
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' }
    });

    // Determine type: first payment for a (user, course) = INSCRIPTION, rest = MENSUALITE
    const firstPaymentPerCourse: Record<string, string> = {};
    for (let i = payments.length - 1; i >= 0; i--) {
      const key = payments[i].courseId || 'unknown';
      if (!firstPaymentPerCourse[key]) {
        firstPaymentPerCourse[key] = payments[i].id;
      }
    }

    const enriched = payments.map(p => ({
      ...p,
      type: resolveStoredType(
        p.type,
        p.id === firstPaymentPerCourse[p.courseId || 'unknown'] ? 'INSCRIPTION' : 'MENSUALITE',
      ),
    }));

    res.json(enriched);
  } catch (error) {
    console.error('Error fetching my payments:', error);
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
};

export const getPayments = async (req: Request, res: Response) => {
  try {
    const { userId, startDate, endDate } = req.query;
    const where: any = {};
    if (userId) where.userId = userId as string;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate as string);
      if (endDate) {
        const end = new Date(endDate as string);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const payments = await prisma.payment.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, ville: true } },
        course: { select: { id: true, title: true } }
      },
      orderBy: { createdAt: 'asc' }
    });

    // Enrich with formule from subscriptions
    const userIds = [...new Set(payments.map(p => p.userId))];
    const courseIds = [...new Set(payments.map(p => p.courseId).filter(Boolean))];
    const subs = await prisma.subscription.findMany({
      where: { userId: { in: userIds }, courseId: { in: courseIds as string[] } },
      select: { userId: true, courseId: true, formule: true, coursParticuliers: true }
    });
    const subMap = new Map<string, { formule: string | null; coursParticuliers: boolean | null }>();
    for (const s of subs) subMap.set(`${s.userId}-${s.courseId}`, s);

    // Compute type: first payment per (user, course) = INSCRIPTION, rest = MENSUALITE
    const firstPaymentPerPair: Record<string, string> = {};
    for (const p of payments) {
      const key = `${p.userId}-${p.courseId || 'unknown'}`;
      if (!firstPaymentPerPair[key]) {
        firstPaymentPerPair[key] = p.id;
      }
    }

    const enriched = payments.map(p => {
      const sub = subMap.get(`${p.userId}-${p.courseId || ''}`);
      return {
        ...p,
        type: resolveStoredType(
          p.type,
          p.id === firstPaymentPerPair[`${p.userId}-${p.courseId || 'unknown'}`] ? 'INSCRIPTION' : 'MENSUALITE',
        ),
        formule: sub?.formule || null,
        coursParticuliers: sub?.coursParticuliers || false,
      };
    }).reverse(); // reverse back to desc

    res.json(enriched);
  } catch (error) {
    console.error('Error fetching payments:', error);
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
};

export const initializePayment = async (req: Request, res: Response) => {
  try {
    const { amount, userId, courseId, paymentMethod } = req.body;

    const payment = await prisma.payment.create({
      data: {
        amount: Number(amount) || 0,
        userId,
        courseId,
        status: 'PENDING',
        type: 'REGISTRATION',
        receiptNumber: await generateUniqueReceiptNumber(),
      },
    });

    const user = await prisma.user.findUnique({ where: { id: userId } });
    const baseUrl = `${req.protocol}://${req.get('host')}`;

    const geniusPayBody: Record<string, any> = {
      amount,
      description: `Paiement inscription - ${user?.name || payment.id}`,
      customer: {
        name: user?.name || '',
        phone: user?.telephone || '',
        email: user?.email || '',
      },
      metadata: { payment_id: payment.id, user_id: userId, course_id: courseId },
      success_url: `${baseUrl}/payment/success`,
      error_url: `${baseUrl}/payment/error`,
    };

    if (paymentMethod && METHOD_TO_GP[paymentMethod]) {
      geniusPayBody.payment_method = METHOD_TO_GP[paymentMethod];
    }

    const response = await fetch(`${GENIUSPAY_API_BASE}/payments`, {
      method: 'POST',
      headers: geniusPayHeaders(),
      body: JSON.stringify(geniusPayBody),
      signal: AbortSignal.timeout(15000),
    });

    const gpData = await handleGeniusPayResponse(response);
    if (!gpData) {
      await prisma.payment.delete({ where: { id: payment.id } }).catch(() => {});
      return res.status(502).json({
        error: 'Le service de paiement est temporairement indisponible. Veuillez réessayer ou contacter l\'administrateur.',
      });
    }
    if (Math.abs(Number(gpData.amount || 0) - Number(payment.amount)) > 0.01) {
      await prisma.payment.delete({ where: { id: payment.id } }).catch(() => {});
      return res.status(409).json({ error: 'Montant de la transaction incohérent avec le paiement attendu' });
    }

    await prisma.payment.update({
      where: { id: payment.id },
      data: { geniusPayReference: gpData.reference }
    });

    res.status(200).json({
      success: true,
      checkoutUrl: paymentMethod && METHOD_TO_GP[paymentMethod]
        ? gpData.payment_url || gpData.checkout_url
        : gpData.checkout_url || gpData.payment_url,
      reference: gpData.reference,
      paymentId: payment.id,
    });
  } catch (error) {
    console.error('Error initializing payment:', error);
    res.status(500).json({ error: 'Failed to initialize payment' });
  }
};

export const verifyPayment = async (req: Request, res: Response) => {
  try {
    const { paymentId, reference } = req.body;
    if (!paymentId || !reference) {
      return res.status(400).json({ error: 'paymentId et reference sont requis' });
    }

    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) {
      return res.status(404).json({ error: 'Paiement introuvable' });
    }
    if (payment.geniusPayReference && payment.geniusPayReference !== reference) {
      return res.status(409).json({ error: 'La référence ne correspond pas à ce paiement' });
    }

    const response = await fetch(`${GENIUSPAY_API_BASE}/payments/${reference}`, {
      headers: geniusPayHeaders(),
      signal: AbortSignal.timeout(15000),
    });

    const gpData = await handleGeniusPayResponse(response);
    if (!gpData) {
      return res.status(404).json({ error: 'Transaction introuvable' });
    }
    if (Math.abs(Number(gpData.amount || 0) - Number(payment.amount)) > 0.01) {
      return res.status(409).json({ error: 'Montant de la transaction incohérent avec le paiement attendu' });
    }

    const isSuccess = gpData.status === 'completed' || gpData.status === 'success';
    if (payment.status === 'SUCCESS') {
      return res.status(200).json({ success: true, message: 'Payment already verified' });
    }

    const updated = await prisma.payment.updateMany({
      where: { id: paymentId, status: 'PENDING' },
      data: { status: isSuccess ? 'SUCCESS' : 'FAILED' }
    });

    if (isSuccess) {
      if (updated.count === 0) {
        return res.status(409).json({ error: 'Paiement dans un état terminal, vérification ignorée' });
      }
      try {
        const p = await prisma.payment.findUnique({
          where: { id: paymentId },
          include: { user: true }
        });
        if (p?.user) {
          await sendNotification(p.userId, "Paiement validé", `Votre versement de ${Number(p.amount).toLocaleString('fr-FR')} FCFA a été validé avec succès.`);
          await sendNotificationToRole("ADMIN", "Nouveau paiement reçu", `Paiement de ${Number(p.amount).toLocaleString('fr-FR')} FCFA reçu de l'étudiant(e) ${p.user.name}.`);
          await sendNotificationToRole("ACCOUNTANT", "Paiement comptabilisé", `Règlement de ${Number(p.amount).toLocaleString('fr-FR')} FCFA reçu de ${p.user.name}.`);
        }
      } catch (err) {
        console.error('Notification error on payment verification:', err);
      }
      return res.status(200).json({ success: true, message: 'Payment verified' });
    }
    return res.status(400).json({ success: false, message: 'Payment failed' });
  } catch (error) {
    console.error('Error verifying payment:', error);
    res.status(500).json({ error: 'Failed to verify payment' });
  }
};
