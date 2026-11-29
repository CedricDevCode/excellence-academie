import { describe, it, expect } from 'vitest';
import {
  buildPaymentTypeLabel,
  normalizeOrUnknown,
  normalizePaymentType,
  resolveStoredType,
} from '../../server/utils/paymentType';

describe('normalisation des types de paiement', () => {
  it('unifie les vocabularies REGISTRATION / MONTHLY et INSCRIPTION / MENSUALITE', () => {
    expect(normalizePaymentType('REGISTRATION')).toBe('INSCRIPTION');
    expect(normalizePaymentType('INSCRIPTION')).toBe('INSCRIPTION');
    expect(normalizePaymentType('MONTHLY')).toBe('MENSUALITÉ');
    expect(normalizePaymentType('MENSUALITE')).toBe('MENSUALITÉ');
    expect(normalizeOrUnknown(null)).toBe('PAIEMENT');
  });

  it('affiche inscription + mensualité sur une seule ligne', () => {
    expect(buildPaymentTypeLabel(['REGISTRATION', 'MONTHLY'])).toBe('Inscription + Mensualité');
    expect(buildPaymentTypeLabel([null, 'INSCRIPTION'])).toBe('Inscription');
  });

  it('préfère le type enregistré au type déduit chronologiquement', () => {
    expect(resolveStoredType('REGISTRATION', 'MENSUALITE')).toBe('INSCRIPTION');
    expect(resolveStoredType(null, 'MENSUALITE')).toBe('MENSUALITÉ');
  });
});
