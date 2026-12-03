import { Request, Response } from 'express';
import crypto from 'crypto';
import prisma from '../utils/prisma';
import { calcRegistrationTotal, monthlyAmountForCourse, METHOD_TO_GP } from '../constants';
import { GENIUSPAY_API_BASE, GENIUSPAY_ALLOW_UNSIGNED_WEBHOOKS, GENIUSPAY_WEBHOOK_SECRET, geniusPayHeaders, handleGeniusPayResponse } from '../utils/geniuspay';
import { generateMatricule, generateUniqueReceiptNumber } from '../utils/generators';
import { withPaymentLock } from '../utils/paymentLock';
import { computeNextDueDate } from '../utils/dueDate';
import { sendDirectEmail } from './notificationController';

function amountMismatchError(): Error & { status: number } {
  const error: Error & { status: number } = new Error('Montant du webhook incohérent avec le paiement attendu');
  error.status = 409;
  return error;
}

async function assertExpectedAmount(tx: any, reference: string, providerAmount: any) {
  if (!reference) return;
  const pending = await tx.payment.findFirst({ where: { geniusPayReference: reference } });
  if (
    pending &&
    Number(pending.amount) > 0 &&
    Math.abs(Number(providerAmount || 0) - Number(pending.amount)) > 0.01
  ) {
    throw amountMismatchError();
  }
}

// ─── Initialisation de paiement ───────────────────────────────────────────────

export const initPayment = async (req: Request, res: Response) => {
  try {
    const { userId, courseId, formule, successUrl, errorUrl, paymentMethod, pays, ville, mode, coursParticuliers } = req.body;

    if (!userId || !courseId || !formule) {
      return res.status(400).json({ error: 'userId, courseId et formule sont requis' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, telephone: true, pays: true, ville: true },
    });
    if (!user) {
      return res.status(404).json({ error: 'Utilisateur introuvable' });
    }

    const isCoursParticuliers = coursParticuliers || false;

    const course = await prisma.course.findUnique({ where: { id: courseId } });
    if (!course) {
      return res.status(404).json({ error: 'Formation introuvable' });
    }

    const amount = calcRegistrationTotal(
      [course],
      isCoursParticuliers,
      pays || user.pays || undefined,
      ville || user.ville || undefined
    );

    const baseUrl = `${req.protocol}://${req.get('host')}`;

    const geniusPayBody: Record<string, any> = {
      amount,
      description: `Inscription: ${user.name} - ${course.title} (${formule})`,
      customer: {
        name: user.name || '',
        phone: user.telephone || '',
        email: user.email || '',
      },
      metadata: {
        user_id: userId,
        course_id: courseId,
        formule: formule,
        // Pas de données sensibles dans les métadonnées
      },
      success_url: successUrl || `${baseUrl}/payment/success`,
      error_url: errorUrl || `${baseUrl}/payment/error`,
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
      return res.status(502).json({
        error: "Le service de paiement est temporairement indisponible. Veuillez réessayer.",
      });
    }

    const payment = await prisma.payment.create({
      data: {
        amount,
        userId,
        courseId,
        status: 'PENDING',
        type: 'REGISTRATION',
        receiptNumber: await generateUniqueReceiptNumber(),
        geniusPayReference: gpData.reference,
      },
    });

    const nextPayment = computeNextDueDate(new Date(), 1);

    await prisma.subscription.create({
      data: { userId, courseId, amount, status: 'PENDING', nextPayment },
    });

    res.status(200).json({
      success: true,
      checkoutUrl:
        paymentMethod && METHOD_TO_GP[paymentMethod]
          ? gpData.payment_url || gpData.checkout_url
          : gpData.checkout_url || gpData.payment_url,
      reference: gpData.reference,
      paymentId: payment.id,
      environment: gpData.environment,
    });
  } catch (error: any) {
    console.error('GeniusPay init error:', error);
    res.status(500).json({ error: "Erreur lors de l'initialisation du paiement" });
  }
};

// ─── Vérification du statut d'un paiement ────────────────────────────────────

export const checkPaymentStatus = async (req: Request, res: Response) => {
  try {
    const reference = req.params.reference as string;

    if (!reference) {
      return res.status(400).json({ error: 'Référence requise' });
    }

    const response = await fetch(`${GENIUSPAY_API_BASE}/payments/${reference}`, {
      headers: geniusPayHeaders(),
      signal: AbortSignal.timeout(15000),
    });

    const gpData = await handleGeniusPayResponse(response);
    if (!gpData) {
      return res.status(404).json({ error: 'Transaction introuvable' });
    }

    if (gpData.status === 'completed' || gpData.status === 'success') {
      const stored = await prisma.payment.findMany({ where: { geniusPayReference: reference } });
      if (stored.some((p) => Number(p.amount) > 0 && Math.abs(Number(gpData.amount || 0) - Number(p.amount)) > 0.01)) {
        return res.status(409).json({ error: 'Montant du paiement incohérent avec la transaction' });
      }
      await prisma.payment.updateMany({
        where: { geniusPayReference: reference, status: 'PENDING' },
        data: { status: 'SUCCESS' },
      });
      if (gpData.metadata?.user_id && gpData.metadata?.course_id) {
        await prisma.subscription.updateMany({
          where: { userId: gpData.metadata.user_id, courseId: gpData.metadata.course_id, status: 'PENDING' },
          data: { status: 'ACTIVE' },
        });
      }
      if (gpData.metadata?.user_id) {
        await prisma.user.update({
          where: { id: gpData.metadata.user_id },
          data: { isActive: true },
        });
      }
    } else if (['failed', 'cancelled', 'expired'].includes(gpData.status)) {
      await prisma.payment.updateMany({
        where: { geniusPayReference: reference, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      if (gpData.metadata?.user_id && gpData.metadata?.course_id) {
        await prisma.subscription.updateMany({
          where: { userId: gpData.metadata.user_id, courseId: gpData.metadata.course_id, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
      }
    }

    res.json({
      success: true,
      status: gpData.status,
      reference: gpData.reference,
      amount: gpData.amount,
      fees: gpData.fees,
      netAmount: gpData.net_amount,
      paymentMethod: gpData.payment_method,
      environment: gpData.environment,
      // Ne pas exposer customer et metadata (données personnelles)
    });
  } catch (error) {
    console.error('GeniusPay status check error:', error);
    res.status(500).json({ error: 'Erreur de vérification du statut' });
  }
};

// ─── Webhook GeniusPay ────────────────────────────────────────────────────────

export const handleWebhook = async (req: Request, res: Response) => {
  try {
    const signature = req.headers['x-webhook-signature'] as string | undefined;
    const timestamp = req.headers['x-webhook-timestamp'] as string | undefined;
    const eventHeader = req.headers['x-webhook-event'] as string | undefined;

    const rawBody = (req as any).rawBody;

    // ── Vérification de la signature HMAC (fail-closed) ───────────────────────
    if (!GENIUSPAY_WEBHOOK_SECRET) {
      if (!GENIUSPAY_ALLOW_UNSIGNED_WEBHOOKS) {
        console.error('[Webhook] GENIUSPAY_WEBHOOK_SECRET non configuré. Webhook rejeté.');
        return res.status(401).json({ error: 'Configuration webhook manquante' });
      }
      console.warn('[Webhook] Mode sandbox : vérification de signature désactivée');
    } else {
      if (!signature || !timestamp || !rawBody) {
        console.warn('[Webhook] Signature, timestamp ou corps brut manquant. Rejeté.');
        return res.status(401).json({ error: 'Données de signature manquantes' });
      }

      const data = `${timestamp}.${rawBody}`;
      const expectedSignature = crypto
        .createHmac('sha256', GENIUSPAY_WEBHOOK_SECRET)
        .update(data)
        .digest('hex');

      const signatureIsValid =
        /^[0-9a-f]{64}$/i.test(signature) &&
        expectedSignature.length === signature.length &&
        crypto.timingSafeEqual(Buffer.from(expectedSignature, 'hex'), Buffer.from(signature, 'hex'));
      if (!signatureIsValid) {
        console.warn('[Webhook] Signature invalide. Rejeté.');
        return res.status(401).json({ error: 'Signature invalide' });
      }

      const now = Math.floor(Date.now() / 1000);
      const ts = parseInt(timestamp, 10);
      if (!Number.isFinite(ts) || Math.abs(now - ts) > 300) {
        console.warn('[Webhook] Timestamp trop ancien ou invalide. Rejeté.');
        return res.status(400).json({ error: 'Timestamp expiré' });
      }
    }

    const payload = req.body;
    const bodyEvent = typeof payload?.event === 'string' ? payload.event : undefined;
    if (eventHeader && bodyEvent && eventHeader !== bodyEvent) {
      return res.status(400).json({ error: 'Événement incohérent avec le corps signé' });
    }
    const bodyStatus = String(payload?.data?.status || payload?.status || '').toLowerCase();
    const event =
      bodyEvent ||
      (['success', 'completed', 'paid'].includes(bodyStatus)
        ? 'payment.success'
        : ['failed', 'cancelled', 'expired'].includes(bodyStatus)
          ? 'payment.failed'
          : eventHeader);

    // ── Traitement du succès de paiement ─────────────────────────────────────
    if (event === 'payment.success') {
      const data = payload.data || payload;
      const reference = data.reference;
      const metadata = data.metadata || {};

      // Commande boutique
      if (metadata.action === 'shop_order') {
        const orderId = metadata.order_id;
        if (orderId) {
          const updated = await prisma.shopOrder.updateMany({
            where: {
              id: String(orderId),
              status: { in: ['PENDING', 'FAILED'] },
              ...(reference ? { geniusPayReference: reference } : {}),
            },
            data: { status: 'PAID' },
          });
          if (updated.count > 0) {
            const order = await prisma.shopOrder.findUnique({ where: { id: String(orderId) } });
            if (order) {
              try {
                await sendDirectEmail(
                  order.customerEmail,
                  `Confirmation de paiement - Excellence Académie`,
                  `<p>Bonjour ${order.customerName},</p>
                   <p>Nous avons bien reçu le paiement de ${order.totalAmount} FCFA pour votre commande (Ref: ${order.id}).</p>
                   <p>Nous la traiterons dans les plus brefs délais.</p>
                   <p>Merci de votre confiance !</p>
                   <p>L'équipe Excellence Académie</p>`
                );
              } catch (err) {
                console.error('[Webhook] Erreur envoi email commande boutique:', err);
              }
            }
            console.log(`[Webhook] Commande boutique payée : ${orderId}`);
          }
        }

      // ── Ajout formation supplémentaire (étudiant existant) ───────────────────
      } else if (metadata.action === 'add_course' && metadata.user_id && metadata.course_ids) {
        const userId = metadata.user_id;
        const courseIdList = String(metadata.course_ids).split(',').filter(Boolean);
        const supplement = Number(metadata.monthly_amount) || 0;

        await withPaymentLock(String(reference || 'unknown'), async (tx) => {
          await assertExpectedAmount(tx, reference, data.amount);
          const existingPayment = await tx.payment.findFirst({
            where: { geniusPayReference: reference },
          });
          const isFirstTime = !existingPayment;
          if (isFirstTime) {
            await tx.payment.create({
              data: {
                amount: Number(data.amount) || 0,
                userId,
                status: 'SUCCESS',
                type: 'ADDITIONAL_COURSE',
                receiptNumber: await generateUniqueReceiptNumber(),
                geniusPayReference: reference,
              },
            });
          }

          const user = await tx.user.findUnique({ where: { id: userId } });
          let createdAny = false;
          for (const cId of courseIdList) {
            const existingSub = await tx.subscription.findFirst({
              where: { userId, courseId: cId },
            });
            if (!existingSub) {
              const np = computeNextDueDate(new Date(), 1);
              await tx.subscription.create({
                data: {
                  userId,
                  courseId: cId,
                  amount: 0,
                  status: 'ACTIVE',
                  nextPayment: np,
                  formule: user?.pays && user.pays.toLowerCase() !== "côte d'ivoire" ? 'en_ligne' : 'presentiel',
                  coursParticuliers: false,
                },
              });
              createdAny = true;
            }
          }

          // La mensualité totale est portée par l'abonnement principal.
          if (isFirstTime && createdAny && supplement > 0) {
            const primary = await tx.subscription.findFirst({
              where: { userId, status: 'ACTIVE' },
              orderBy: { amount: 'desc' },
            });
            if (primary) {
              await tx.subscription.update({
                where: { id: primary.id },
                data: { amount: { increment: supplement } },
              });
            }
          }
        });
        console.log(`[Webhook] Formation(s) supplémentaire(s) ajoutée(s) pour userId: ${userId}`);

      // Inscription via token sécurisé PendingRegistration
      } else if (metadata.action === 'register' && metadata.pending_token) {
        const pending = await prisma.pendingRegistration.findUnique({
          where: { token: metadata.pending_token },
        });

        if (pending && new Date() <= pending.expiresAt) {
          await withPaymentLock(String(reference || 'unknown'), async (tx) => {
            await assertExpectedAmount(tx, reference, data.amount);
            let user = await tx.user.findUnique({ where: { email: pending.email } });

            if (!user) {
              user = await tx.user.create({
                data: {
                  email: pending.email,
                  password: pending.passwordHash,
                  name: pending.name || pending.email,
                  telephone: pending.telephone || '',
                  pays: pending.pays || '',
                  ville: pending.ville || '',
                  role: 'STUDENT',
                  isActive: true,
                },
              });
              const matricule = await generateMatricule();
              await tx.user.update({ where: { id: user.id }, data: { matricule } });
            }

            const courseIdList: string[] = Array.isArray(pending.courseIds) ? pending.courseIds : [];
            const monthlyAmt = pending.monthlyAmount ?? 0;

            const existingPayment = await tx.payment.findFirst({
              where: { geniusPayReference: reference },
            });
            if (!existingPayment) {
              await tx.payment.create({
                data: {
                  amount: Number(data.amount) || 0,
                  userId: user.id,
                  status: 'SUCCESS',
                  type: 'REGISTRATION',
                  receiptNumber: await generateUniqueReceiptNumber(),
                  geniusPayReference: reference,
                },
              });
            }

            for (const [courseIndex, cId] of courseIdList.entries()) {
              const existingSub = await tx.subscription.findFirst({
                where: { userId: user.id, courseId: cId },
              });
              if (!existingSub) {
                const np = computeNextDueDate(new Date(), 1);
                await tx.subscription.create({
                  data: {
                    userId: user.id,
                    courseId: cId,
                    amount: monthlyAmountForCourse(monthlyAmt, courseIndex),
                    status: 'ACTIVE',
                    nextPayment: np,
                    formule: pending.mode || 'presentiel',
                    coursParticuliers: pending.coursParticuliers,
                  },
                });
              }
            }

            // Nettoyer les données sensibles
            await tx.pendingRegistration.delete({ where: { id: pending.id } }).catch(() => {});
          });
          console.log(`[Webhook] Utilisateur créé depuis paiement (token sécurisé)`);
        } else {
          console.warn('[Webhook] pending_token expiré ou introuvable:', metadata.pending_token);
        }

      // Paiement mensuel
      } else if (metadata.type === 'mensualite' && metadata.subscription_id) {
        const nbMonths = parseInt(metadata.months) || 1;
        await withPaymentLock(String(reference || 'unknown'), async (tx) => {
          await assertExpectedAmount(tx, reference, data.amount);
          const existingPayment = await tx.payment.findFirst({
            where: { geniusPayReference: reference },
          });
          if (existingPayment) return;
          await tx.payment.create({
            data: {
              amount: Number(data.amount) || 0,
              userId: metadata.user_id,
              courseId: metadata.course_id,
              status: 'SUCCESS',
              type: 'MONTHLY',
              receiptNumber: await generateUniqueReceiptNumber(),
              geniusPayReference: reference,
            },
          });
          const sub = await tx.subscription.findUnique({ where: { id: metadata.subscription_id } });
          if (sub) {
            const nextPayment = computeNextDueDate(new Date(), nbMonths);
            await tx.subscription.update({
              where: { id: metadata.subscription_id },
              data: { nextPayment, status: 'ACTIVE' },
            });
          }
        });

      // Flow legacy (utilisateur existant)
      } else {
        if (reference) {
          await prisma.payment.updateMany({
            where: { geniusPayReference: reference, status: 'PENDING' },
            data: { status: 'SUCCESS' },
          });
        }
        const userId = metadata.user_id;
        const courseId = metadata.course_id;
        if (userId && courseId) {
          await prisma.subscription.updateMany({
            where: { userId, courseId, status: 'PENDING' },
            data: { status: 'ACTIVE' },
          });
          await prisma.user.update({ where: { id: userId }, data: { isActive: true } });
        }
      }

      console.log(`[Webhook] Paiement réussi - référence: ${reference}`);

    // ── Paiement échoué ───────────────────────────────────────────────────────
    } else if (event === 'payment.failed') {
      const data = payload.data || payload;
      const reference = data.reference;
      const metadata = data.metadata || {};

      if (reference) {
        await prisma.payment.updateMany({
          where: { geniusPayReference: reference, status: 'PENDING' },
          data: { status: 'FAILED' },
        });
      }

      if (metadata.action === 'shop_order' && metadata.order_id) {
        await prisma.shopOrder.updateMany({
          where: { id: String(metadata.order_id), status: 'PENDING' },
          data: { status: 'FAILED' },
        });
      }

      // Nettoyer le pending registration si présent
      if (metadata.pending_token) {
        await prisma.pendingRegistration
          .delete({ where: { token: metadata.pending_token } })
          .catch(() => {});
      }

      console.log(`[Webhook] Paiement échoué - référence: ${reference}`);
    }

    res.status(200).json({ received: true });
  } catch (error: any) {
    if (error?.status === 409) {
      return res.status(409).json({ error: error.message });
    }
    console.error('[Webhook] Erreur de traitement:', error);
    // Toujours répondre 200 pour éviter les rejeux automatiques GeniusPay
    return res.status(200).json({ received: true });
  }
};
