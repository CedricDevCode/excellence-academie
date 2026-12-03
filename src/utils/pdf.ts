import jsPDF from 'jspdf';
import QRCode from 'qrcode';

let logoDataUrl: string | null = null;

async function getLogo(): Promise<string> {
  if (logoDataUrl) return logoDataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 80; c.height = 80;
      c.getContext('2d')!.drawImage(img, 0, 0, 80, 80);
      logoDataUrl = c.toDataURL('image/jpeg');
      resolve(logoDataUrl);
    };
    img.onerror = () => resolve('');
    img.src = '/images/logo%20exacademy.jpeg';
  });
}

function formatPrice(amount: number) {
  return `${Number(amount).toLocaleString('fr-FR')} FCFA`;
}

function numberToWords(n: number): string {
  if (n === 0) return 'zero';
  const units = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
    'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const tens = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante-dix', 'quatre-vingt', 'quatre-vingt-dix'];

  function convertBelow1000(num: number): string {
    if (num === 0) return '';
    let result = '';
    const h = Math.floor(num / 100);
    const r = num % 100;
    if (h > 0) result += (h > 1 ? units[h] + ' ' : '') + 'cent ';
    if (r > 0) {
      if (r < 20) result += units[r] + ' ';
      else {
        const d = Math.floor(r / 10);
        const u = r % 10;
        if (d === 7 || d === 9) {
          result += tens[d - 1] + '-' + (d === 7 && u === 1 ? 'et-' : '') + units[10 + u] + ' ';
        } else {
          result += tens[d];
          if (u === 1) result += '-et-un';
          else if (u > 0) result += '-' + units[u];
          result += ' ';
        }
      }
    }
    return result.trim();
  }

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const remainder = n % 1000;

  let words = '';
  if (millions > 0) words += (millions > 1 ? convertBelow1000(millions) + ' millions ' : 'un million ');
  if (thousands > 0) words += (thousands > 1 ? convertBelow1000(thousands) + ' mille ' : 'mille ');
  words += convertBelow1000(remainder);
  return words.trim() + ' francs CFA';
}

function drawTable(doc: jsPDF, headers: string[], rows: string[][], startY: number, colWidths: number[]) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  const tableWidth = pageWidth - 2 * margin;
  const rowHeight = 9;
  let y = startY;

  // Draw header background
  doc.setFillColor(0, 86, 179);
  doc.rect(margin, y, tableWidth, rowHeight, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  let x = margin + 3;
  headers.forEach((h, i) => {
    doc.text(h, x, y + 6);
    x += colWidths[i];
  });

  y += rowHeight;

  // Draw rows
  doc.setTextColor(60, 60, 60);
  doc.setFont('helvetica', 'normal');
  rows.forEach((row, ri) => {
    if (ri % 2 === 0) {
      doc.setFillColor(248, 249, 250);
      doc.rect(margin, y, tableWidth, rowHeight, 'F');
    }
    doc.rect(margin, y, tableWidth, rowHeight, 'S');
    let cx = margin + 3;
    doc.setFontSize(8);
    row.forEach((cell, ci) => {
      doc.text(cell, cx, y + 6);
      cx += colWidths[ci];
    });
    y += rowHeight;
  });

  return y;
}

export async function generatePaymentReceipt(payment: {
  amount: number; createdAt: string; geniusPayReference?: string; receiptNumber?: string; status: string; type?: string;
}, studentName?: string) {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const margin = 20;

  // ── Full background ──
  doc.setFillColor(245, 247, 250);
  doc.rect(0, 0, pw, ph, 'F');

  // ── Top header band ──
  doc.setFillColor(0, 86, 179);
  doc.rect(0, 0, pw, 50, 'F');

  // Decorative accent
  doc.setFillColor(255, 107, 0);
  doc.rect(0, 48, pw, 4, 'F');

  // Logo on left
  const logo = await getLogo();
  if (logo) {
    try {
      doc.addImage(logo, 'JPEG', margin, 8, 30, 25);
    } catch (_) { /* ignore */ }
  }

  // School info (right of logo)
  const textX = margin + 38;
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('EXCELLENCE ACADEMIE', textX, 20);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Formation • Excellence • Reussite', textX, 25);

  doc.setFontSize(8);
  doc.text('RCCM: CI-ABJ-03-2025-B12-01298', textX, 30);

  // ── Receipt title ──
  doc.setTextColor(0, 86, 179);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('RECU DE PAIEMENT', pw / 2, 72, { align: 'center' });

  // Subtitle line
  doc.setDrawColor(0, 86, 179);
  doc.setLineWidth(0.5);
  doc.line(margin, 77, pw - margin, 77);

  // ── Receipt info line ──
  const dateStr = new Date(payment.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const receiptNum = payment.receiptNumber || `REC-${Date.now()}`;
  const ref = payment.geniusPayReference || 'N/A';

  doc.setTextColor(100, 100, 100);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`N° Reçu: ${receiptNum}`, margin, 86);
  doc.text(`Date: ${dateStr}`, pw - margin, 86, { align: 'right' });

  // ── Info boxes ──
  let y = 96;

  // Student info box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 220, 220);
  doc.roundedRect(margin, y, pw / 2 - 23, 30, 3, 3, 'FD');
  doc.setTextColor(0, 86, 179);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('ETUDIANT', margin + 6, y + 8);
  doc.setTextColor(60, 60, 60);
  doc.setFontSize(10);
  doc.text(studentName || '—', margin + 6, y + 20);

  // School info box
  doc.setFillColor(0, 86, 179);
  doc.roundedRect(pw / 2 + 3, y, pw / 2 - 23, 30, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('EXCELLENCE ACADEMIE', pw / 2 + 9, y + 8);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Abidjan, Cocody Angre', pw / 2 + 9, y + 18);
  doc.text('Tel: 07 47 43 94 43', pw / 2 + 9, y + 25);

  y += 40;

  // ── Payment details table ──
  const typeLabel = payment.type === 'INSCRIPTION' ? 'Inscription' : 'Mensualite';
  const statusLabel = payment.status === 'SUCCESS' ? 'Paye' : payment.status === 'PENDING' ? 'En attente' : 'Echoue';

  const headers = ['Description', 'Details'];
  const rows = [
    ['Montant paye', formatPrice(payment.amount)],
    ['Type de paiement', typeLabel],
    ['Statut', statusLabel],
    ['Reference transaction', ref],
    ['Date de paiement', dateStr],
  ];
  const colWidths = [60, pw - 2 * margin - 60];

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, pw - 2 * margin, 10 + rows.length * 9, 3, 3, 'F');
  y = drawTable(doc, headers, rows, y, colWidths);

  y += 8;

  // ── Amount in words ──
  doc.setFillColor(0, 86, 179);
  doc.roundedRect(margin, y, pw - 2 * margin, 24, 3, 3, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.roundedRect(margin, y, pw - 2 * margin, 24, 3, 3, 'S');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Arrête la présente quittance à la somme de :', margin + 6, y + 9);
  doc.setFont('helvetica', 'normal');
  doc.text(numberToWords(payment.amount), margin + 6, y + 19);

  y += 24;

  // ── QR Code ──
  try {
    const qrData = JSON.stringify({
      ref: receiptNum,
      montant: payment.amount,
      date: payment.createdAt,
      status: payment.status,
    });
    const qrDataUrl = await QRCode.toDataURL(qrData, { width: 80, margin: 1, color: { dark: '#a36200' } });
    doc.addImage(qrDataUrl, 'PNG', margin, y - 4, 28, 28);
    doc.setTextColor(100, 100, 100);
    doc.setFontSize(5);
    doc.text('Scannez pour verifier', margin, y + 27);
  } catch (_) { }

  // ── Signature area ──
  doc.setDrawColor(200, 200, 200);
  doc.line(pw - margin - 60, y, pw - margin, y);
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('Cachet et signature', pw - margin - 30, y + 5, { align: 'center' });

  // ── Footer ──
  doc.setFillColor(0, 86, 179);
  doc.rect(0, ph - 18, pw, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('Excellence Academie SARL • Abidjan, Cocody Angre • Tel: 07 47 43 94 43 • Email: ea@exacademie.com', pw / 2, ph - 8, { align: 'center' });
  doc.text('Ce recu est generer automatiquement et est valable sans signature.', pw / 2, ph - 3, { align: 'center' });

  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}

export function generatePaymentsReport(payments: any[], title: string, filename: string) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(0, 86, 179);
  doc.rect(0, 0, pageWidth, 35, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(title, pageWidth / 2, 22, { align: 'center' });

  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');

  const headers = ['Date', 'Etudiant', 'Montant', 'Statut'];
  const rows = payments.map((p: any) => [
    new Date(p.createdAt).toLocaleDateString('fr-FR'),
    p.user?.name || 'Inconnu',
    `${Number(p.amount).toLocaleString('fr-FR')} FCFA`,
    p.status,
  ]);

  const colWidths = [35, 55, 45, 35];
  let y = 50;

  doc.setFillColor(245, 247, 250);
  doc.setFont('helvetica', 'bold');
  let x = 15;
  headers.forEach((h, i) => {
    doc.text(h, x + 2, y + 4);
    x += colWidths[i];
  });
  doc.setFont('helvetica', 'normal');

  y += 12;
  let total = 0;
  rows.forEach((row) => {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    let cx = 15;
    row.forEach((cell, ci) => {
      doc.text(String(cell), cx + 2, y + 4);
      cx += colWidths[ci];
    });
    total += Number(row[2]?.replace(/[^0-9]/g, '') || 0);
    y += 10;
  });

  doc.setFont('helvetica', 'bold');
  y += 6;
  doc.text(`Total: ${total.toLocaleString('fr-FR')} FCFA`, 15, y + 4);

  doc.setFontSize(8);
  doc.setTextColor(128, 128, 128);
  doc.text('Excellence Academie • Rapport genere automatiquement', pageWidth / 2, 290, { align: 'center' });

  doc.save(filename);
}

export function generateInvoiceReport(data: { totalRevenue: number; totalExpenses: number; netProfit: number; chartData: any[] }, filename: string) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(0, 86, 179);
  doc.rect(0, 0, pageWidth, 35, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Rapport financier', pageWidth / 2, 22, { align: 'center' });

  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  let y = 55;

  const fmt = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

  const items = [
    ['Total Revenus:', fmt(data.totalRevenue)],
    ['Total Depenses:', fmt(data.totalExpenses)],
    ['Resultat net:', fmt(data.netProfit)],
  ];

  items.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 20, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, 90, y);
    y += 10;
  });

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Evolution mensuelle', 20, y);
  y += 8;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Mois', 20, y);
  doc.text('Revenus', 70, y);
  doc.text('Depenses', 120, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  data.chartData.forEach((d: any) => {
    if (y > 270) { doc.addPage(); y = 20; }
    doc.text(d.name || '', 20, y);
    doc.text(fmt(d.Revenus || 0), 70, y);
    doc.text(fmt(d.Depenses || 0), 120, y);
    y += 7;
  });

  doc.setFontSize(8);
  doc.setTextColor(128, 128, 128);
  doc.text('Excellence Academie • Rapport genere automatiquement', pageWidth / 2, 290, { align: 'center' });

  doc.save(filename);
}

function loadImageDataUrl(url?: string | null): Promise<string> {
  if (!url) return Promise.resolve('');
  if (url.startsWith('data:')) return Promise.resolve(url);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        canvas.getContext('2d')!.drawImage(img, 0, 0, 96, 96);
        resolve(canvas.toDataURL('image/jpeg'));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = url;
  });
}

export async function generateStudentReport(
  student: any,
  payments: any[],
  subscriptions: any[],
  filename?: string,
) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const drawHeader = (page: number) => {
    doc.setFillColor(23, 17, 10);
    doc.rect(0, 0, pageWidth, 34, 'F');
    doc.setTextColor(253, 184, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('EXCELLENCE ACADEMY', 16, 15);
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(`Fiche complete de l'etudiant - Page ${page}`, pageWidth - 16, 15, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  };

  drawHeader(1);
  const photo = await loadImageDataUrl(student?.image);
  if (photo) {
    doc.addImage(photo, 'JPEG', pageWidth - 46, 42, 30, 30);
  } else {
    doc.setFillColor(232, 226, 214);
    doc.rect(pageWidth - 46, 42, 30, 30, 'F');
    doc.setFontSize(14);
    doc.text((student?.name || '?').slice(0, 1).toUpperCase(), pageWidth - 31, 61, { align: 'center' });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(student?.name || 'Etudiant', 16, 50);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const identity: Array<[string, string]> = [
    ['Matricule', student?.matricule || '—'],
    ['Email', student?.email || '—'],
    ['Telephone', student?.telephone || '—'],
    ['Pays / Ville', `${student?.pays || '—'} / ${student?.ville || '—'}`],
    ['Inscrit le', student?.createdAt ? new Date(student.createdAt).toLocaleDateString('fr-FR') : '—'],
    ['Statut', student?.isActive ? 'Actif' : 'Inactif'],
  ];
  let y = 60;
  identity.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label} :`, 16, y);
    doc.setFont('helvetica', 'normal');
    doc.text(String(value).slice(0, 90), 48, y);
    y += 6;
  });

  y = Math.max(y + 4, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Concours / formations', 16, y);
  y += 8;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Concours', 16, y);
  doc.text('Formule', 80, y);
  doc.text('Mensualite', 115, y);
  doc.text('Prochaine echeance', 165, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  (subscriptions || []).forEach((s: any) => {
    if (y > pageHeight - 20) {
      doc.addPage();
      drawHeader(2);
      y = 44;
    }
    doc.text(String(s.course?.title || s.courseTitle || '—').slice(0, 38), 16, y);
    doc.text(String(s.formule || '—').slice(0, 14), 80, y);
    doc.text(formatPrice(Number(s.amount || 0)), 115, y);
    doc.text(s.nextPayment ? new Date(s.nextPayment).toLocaleDateString('fr-FR') : '—', 165, y);
    y += 7;
  });
  if (!(subscriptions || []).length) {
    doc.text('Aucun concours enregistre', 16, y);
    y += 7;
  }

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Paiements', 16, y);
  y += 8;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Date', 16, y);
  doc.text('Type', 42, y);
  doc.text('Montant', 78, y);
  doc.text('Remise', 115, y);
  doc.text('Recu', 148, y);
  doc.text('Statut', 178, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  let paid = 0;
  (payments || []).forEach((p: any) => {
    if (y > pageHeight - 20) {
      doc.addPage();
      drawHeader(3);
      y = 44;
    }
    doc.text(p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : '—', 16, y);
    doc.text(String(p.type || 'PAIEMENT').slice(0, 12), 42, y);
    doc.text(formatPrice(Number(p.amount || 0)), 78, y);
    doc.text(p.discountAmount ? formatPrice(Number(p.discountAmount)) : '—', 115, y);
    doc.text(String(p.receiptNumber || '—').slice(0, 22), 148, y);
    doc.text(String(p.status || ''), 178, y);
    if (p.status === 'SUCCESS') paid += Number(p.amount || 0);
    y += 7;
  });
  if (!(payments || []).length) {
    doc.text('Aucun paiement enregistre', 16, y);
    y += 7;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total paye : ${formatPrice(paid)}`, 16, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text('Excellence Academie • Fiche generee automatiquement', pageWidth / 2, pageHeight - 8, { align: 'center' });

  doc.save(filename || `fiche-etudiant-${student?.matricule || student?.id || 'excellence'}.pdf`);
}

export function generateStudentListReport(students: any[], filters: string, filename = 'liste-etudiants.pdf') {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const header = (page: number) => {
    doc.setFillColor(23, 17, 10);
    doc.rect(0, 0, pageWidth, 30, 'F');
    doc.setTextColor(253, 184, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('EXCELLENCE ACADEMY', 16, 13);
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(`Liste des etudiants - page ${page}`, pageWidth - 16, 13, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  };

  header(1);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`Filtres : ${filters || 'Aucun'}`, 16, 38);
  doc.text(`${students.length} etudiant(s)`, 16, 44);

  const cols = [16, 46, 86, 126, 156, 186];
  let y = 54;
  doc.setFont('helvetica', 'bold');
  ['Matricule', 'Nom', 'Ville', 'Telephone', 'Echeance', 'Statut'].forEach((h, i) => doc.text(h, cols[i], y));
  y += 6;
  doc.setFont('helvetica', 'normal');
  students.forEach((s: any, index: number) => {
    if (y > pageHeight - 16) {
      doc.addPage();
      header(index + 2);
      y = 40;
    }
    const activeSubs = (s.subscriptions || []).filter((sub: any) => sub.status === 'ACTIVE' && !sub.coursParticuliers);
    const due = activeSubs.length ? new Date(Math.min(...activeSubs.map((sub: any) => new Date(sub.nextPayment).getTime()))) : null;
    const late = due ? due.getTime() < Date.now() : true;
    doc.text(String(s.matricule || '—').slice(0, 16), cols[0], y);
    doc.text(String(s.name || '—').slice(0, 22), cols[1], y);
    doc.text(String(s.ville || '—').slice(0, 16), cols[2], y);
    doc.text(String(s.telephone || '—').slice(0, 16), cols[3], y);
    doc.text(due ? due.toLocaleDateString('fr-FR') : '—', cols[4], y);
    doc.text(late ? 'En retard' : 'A jour', cols[5], y);
    y += 6;
  });

  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text('Excellence Academie • Liste generee selon les filtres choisis', pageWidth / 2, pageHeight - 8, { align: 'center' });
  doc.save(filename);
}

export function generateAccountingReport(
  data: {
    period: string;
    filters: string;
    inscriptions: number;
    mensualites: number;
    shop: number;
    expenses: number;
    payments: any[];
    expenseRows: any[];
  },
  filename = 'bilan-comptable.pdf',
) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const inscriptions = Number(data.inscriptions || 0);
  const mensualites = Number(data.mensualites || 0);
  const shop = Number(data.shop || 0);
  const expenses = Number(data.expenses || 0);
  const scolarite = inscriptions + mensualites;
  const result = scolarite + shop - expenses;

  const header = (page: number) => {
    doc.setFillColor(23, 17, 10);
    doc.rect(0, 0, pageWidth, 32, 'F');
    doc.setTextColor(253, 184, 39);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('EXCELLENCE ACADEMY', 16, 14);
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(`Bilan comptable - page ${page}`, pageWidth - 16, 14, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  };

  header(1);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Periode : ${data.period}`, 16, 42);
  doc.text(`Filtres : ${data.filters || 'Aucun'}`, 16, 48);

  doc.setFillColor(247, 248, 247);
  doc.roundedRect(14, 54, pageWidth - 28, 52, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SYNTHESE', 20, 62);
  doc.setFontSize(9);
  const rows: Array<[string, number]> = [
    ['Frais d’inscription', inscriptions],
    ['Mensualites', mensualites],
    ['Total scolarite (inscription + mensualites)', scolarite],
    ['Boutique', shop],
    ['Depenses', -expenses],
    ['Resultat net', result],
  ];
  let sy = 70;
  rows.forEach(([label, value], index) => {
    doc.setFont('helvetica', index >= 5 ? 'bold' : 'normal');
    doc.text(label, 20, sy);
    doc.text(formatPrice(value), pageWidth - 22, sy, { align: 'right' });
    sy += 7;
  });

  let y = 116;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('DETAIL DES PAIEMENTS SCOLARITE', 16, y);
  y += 7;
  doc.setFontSize(8);
  const cols = [16, 38, 78, 108, 140, 168];
  ['Date', 'Etudiant', 'Ville', 'Type', 'Montant', 'Recu'].forEach((h, i) => doc.text(h, cols[i], y));
  y += 6;
  doc.setFont('helvetica', 'normal');
  (data.payments || []).forEach((p: any) => {
    if (y > pageHeight - 16) {
      doc.addPage();
      header(2);
      y = 42;
    }
    const type = String(p.type || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    const cells = [
      p.createdAt ? new Date(p.createdAt).toLocaleDateString('fr-FR') : '—',
      String(p.user?.name || '—').slice(0, 20),
      String(p.user?.ville || '—').slice(0, 14),
      type === 'INSCRIPTION' || type === 'REGISTRATION' ? 'Inscription' : type === 'MENSUALITE' || type === 'MONTHLY' ? 'Mensualite' : 'Paiement',
      formatPrice(Number(p.amount || 0)),
      String(p.receiptNumber || '—').slice(0, 18),
    ];
    cells.forEach((cell, i) => doc.text(cell, cols[i], y));
    y += 6;
  });
  if (!(data.payments || []).length) {
    doc.text('Aucun paiement sur la periode selectionnee', 16, y);
    y += 6;
  }

  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('DETAIL DES DEPENSES', 16, y);
  y += 7;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  (data.expenseRows || []).forEach((e: any) => {
    if (y > pageHeight - 16) {
      doc.addPage();
      header(3);
      y = 42;
    }
    doc.text(e.createdAt ? new Date(e.createdAt).toLocaleDateString('fr-FR') : '—', 16, y);
    doc.text(String(e.description || e.category || '—').slice(0, 55), 38, y);
    doc.text(String(e.ville || '—').slice(0, 14), 110, y);
    doc.text(formatPrice(Number(e.amount || 0)), 160, y, { align: 'right' });
    y += 6;
  });
  if (!(data.expenseRows || []).length) {
    doc.text('Aucune depense sur la periode selectionnee', 16, y);
  }

  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text('Excellence Academie • Bilan genere automatiquement selon les filtres choisis', pageWidth / 2, pageHeight - 8, { align: 'center' });
  doc.save(filename);
}
