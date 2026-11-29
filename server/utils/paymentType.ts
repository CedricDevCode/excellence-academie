export function normalizePaymentType(type?: string | null): string | null {
  const value = (type || '').trim().toUpperCase();
  if (value === 'REGISTRATION' || value === 'INSCRIPTION') return 'INSCRIPTION';
  if (value === 'MONTHLY' || value === 'MENSUALITE' || value === 'MENSUALITÉ') return 'MENSUALITÉ';
  if (value === 'ADDITIONAL_COURSE') return 'FORMATION SUPPLÉMENTAIRE';
  return null;
}

export function normalizeOrUnknown(type?: string | null): string {
  return normalizePaymentType(type) || 'PAIEMENT';
}

export function buildPaymentTypeLabel(types: Array<string | null | undefined>): string {
  const unique = [...new Set(types.map(normalizePaymentType).filter(Boolean) as string[])];
  if (unique.includes('INSCRIPTION') && unique.includes('MENSUALITÉ')) {
    const extras = unique
      .filter((type) => type !== 'INSCRIPTION' && type !== 'MENSUALITÉ')
      .map((type) => type.charAt(0) + type.slice(1).toLowerCase());
    return ['Inscription', 'Mensualité', ...extras].join(' + ');
  }
  return unique.map((type) => type.charAt(0) + type.slice(1).toLowerCase()).join(' + ') || 'Paiement';
}

export function resolveStoredType(stored?: string | null, computed?: string | null): string {
  return normalizePaymentType(stored) || normalizePaymentType(computed) || 'PAIEMENT';
}
