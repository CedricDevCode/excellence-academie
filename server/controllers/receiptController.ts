import { Request, Response } from 'express';
import prisma from '../utils/prisma';
import { normalizeOrUnknown } from '../utils/paymentType';
import { sendDirectEmail } from './notificationController';

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function buildReceiptContent(payment: any) {
  const userName = escapeHtml(payment.user?.name || payment.user?.email || '');
  const courseTitle = payment.course ? escapeHtml(payment.course.title) : '';
  const matricule = payment.user?.matricule ? ` (${escapeHtml(payment.user.matricule)})` : '';
  return `
    <h1>Reçu de Paiement</h1>
    <p><strong>Académie:</strong> Excellence Académie</p>
    <p><strong>Numéro:</strong> ${escapeHtml(payment.receiptNumber || '')}</p>
    <p><strong>Date:</strong> ${new Date(payment.createdAt).toLocaleDateString('fr-FR')}</p>
    <p><strong>Étudiant:</strong> ${userName}${matricule}</p>
    <p><strong>Type de paiement:</strong> ${normalizeOrUnknown(payment.type)}</p>
    <p><strong>Montant:</strong> ${Number(payment.amount || 0).toLocaleString('fr-FR')} FCFA</p>
    <p><strong>Statut:</strong> ${escapeHtml(payment.status)}</p>
    ${payment.discountAmount > 0 ? `<p><strong>Remise:</strong> ${Number(payment.discountAmount).toLocaleString('fr-FR')} FCFA${payment.discountNote ? ` — ${escapeHtml(payment.discountNote)}` : ''}</p>` : ''}
    ${payment.course ? `<p><strong>Concours:</strong> ${courseTitle}</p>` : ''}
  `;
}

async function ensureReceipt(paymentId: string) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { user: true, course: true, receipt: true },
  });
  if (!payment) return null;
  if (payment.receipt) return { payment, receipt: payment.receipt };

  const content = buildReceiptContent(payment);
  const receipt = await prisma.receipt.create({
    data: { paymentId: payment.id, userId: payment.userId, content },
  });
  return { payment, receipt };
}

export const sendReceiptEmail = async (paymentId: string, recipient?: string) => {
  try {
    const result = await ensureReceipt(paymentId);
    if (!result) return false;
    const to = recipient || result.payment.user?.email;
    if (!to) return false;
    const number = result.payment.receiptNumber || result.receipt.id;
    await sendDirectEmail(
      to,
      `Reçu de paiement - Excellence Académie - ${number}`,
      `<div style="font-family:sans-serif;max-width:600px;margin:auto;padding:20px;border:1px solid #e7e4dc;border-radius:12px;color:#211a12">
        <p>Bonjour ${escapeHtml(result.payment.user?.name || '')},</p>
        <p>Veuillez trouver ci-dessous votre reçu de paiement.</p>
        <div style="background:#f7f8f7;padding:16px;border-radius:8px">${result.receipt.content}</div>
        <p style="font-size:12px;color:#6a6f73">Excellence Académie — document généré automatiquement.</p>
      </div>`,
    );
    return true;
  } catch (error) {
    console.error('Erreur envoi reçu par email:', error);
    return false;
  }
};

export const sendReceiptByEmail = async (req: Request, res: Response) => {
  const paymentId = String(req.params.paymentId);
  const ok = await sendReceiptEmail(paymentId, req.body?.email);
  if (!ok) return res.status(404).json({ error: 'Reçu ou destinataire introuvable' });
  res.json({ success: true });
};

export const getReceipts = async (req: Request, res: Response) => {
  try {
    const receipts = await prisma.receipt.findMany({
      include: {
        payment: {
          include: {
            user: { select: { id: true, name: true, email: true, matricule: true } },
            course: { select: { id: true, title: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(
      receipts.map((receipt) => ({
        ...receipt,
        paymentType: normalizeOrUnknown(receipt.payment?.type),
      })),
    );
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch receipts' });
  }
};

export const generateReceipt = async (req: Request, res: Response) => {
  try {
    const paymentId = String(req.params.paymentId);
    const result = await ensureReceipt(paymentId);
    if (!result) return res.status(404).json({ error: 'Payment not found' });
    res.status(200).json(result.receipt);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate receipt' });
  }
};
