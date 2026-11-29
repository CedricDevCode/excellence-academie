import { describe, it, expect } from 'vitest';
import { mergeSiteConfig, DEFAULT_SITE_CONFIG } from '../constants/siteConfig';
import { formatNumber, formatPrice, getMonthlyChartData } from '../components/admin/helpers';

describe('siteConfig', () => {
  it('remplit les champs manquants avec les valeurs par défaut', () => {
    const merged = mergeSiteConfig({ hero: { badge: 'Test' } });
    expect(merged.hero.badge).toBe('Test');
    expect(merged.hero.titleLine1).toBe(DEFAULT_SITE_CONFIG.hero.titleLine1);
    expect(merged.branding.logo).toBeTruthy();
  });

  it('remplace entièrement un tableau', () => {
    const merged = mergeSiteConfig({ stats: { items: [{ number: '1', label: 'X' }] } });
    expect(merged.stats.items).toHaveLength(1);
  });
});

describe('helpers admin', () => {
  it('formate les nombres en français', () => {
    expect(formatNumber(1234)).toMatch(/1\u202f?234|1 234/);
    expect(formatPrice(5000)).toMatch(/5\u202f?000|5 000/);
  });

  it('génère 12 mois avec des valeurs par défaut', () => {
    const data = getMonthlyChartData([]);
    expect(data).toHaveLength(12);
    expect(data[0]).toHaveProperty('name');
    expect(data[0]).toHaveProperty('Revenus', 0);
  });
});
