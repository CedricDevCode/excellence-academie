export type PdfSection = { page: number; text: string };

export function assertPdf(buffer: Buffer) {
  if (buffer.length < 5 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw new Error('Fichier PDF invalide');
  }
}

export async function extractPdf(buffer: Buffer, pageFrom?: number, pageTo?: number): Promise<PdfSection[]> {
  assertPdf(buffer);
  const module = await import('pdf-parse');
  const parse = (module as any).default || module;
  const result = await parse(buffer);
  const raw = String(result?.text || '');
  const pages = raw.split(/\f/).filter((p) => p.trim().length > 0);
  const selected = pages
    .map((text, index) => ({ page: index + 1, text: text.trim() }))
    .filter((section) => (!pageFrom || section.page >= pageFrom) && (!pageTo || section.page <= pageTo));
  if (selected.length === 0) {
    throw new Error('PDF illisible ou plage de pages vide — le document est peut-être scanné');
  }
  return selected;
}

export function chunkSections(sections: PdfSection[], chunks: number): PdfSection[][] {
  const count = Math.max(1, Math.min(chunks, sections.length));
  const result: PdfSection[][] = Array.from({ length: count }, () => []);
  sections.forEach((section, index) => result[Math.floor((index * count) / sections.length)].push(section));
  return result.filter((group) => group.length > 0);
}
