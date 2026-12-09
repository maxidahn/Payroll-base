import { describe, it, expect } from 'vitest';
import { periodStart, todayMx } from './leaderChecklist';

describe('leader checklist periods', () => {
  it('daily resets each day', () => expect(periodStart('diaria', '2026-10-19')).toBe('2026-10-19'));
  it('weekly starts on Monday', () => expect(periodStart('semanal', '2026-10-25')).toBe('2026-10-19'));
  it('biweekly spans two weeks', () => {
    expect(periodStart('quincenal', '2026-10-19')).toBe('2026-10-12');
    expect(periodStart('quincenal', '2026-10-25')).toBe('2026-10-12');
    expect(periodStart('quincenal', '2026-10-26')).toBe('2026-10-26');
  });
  it('monthly starts on the 1st', () => expect(periodStart('mensual', '2026-10-31')).toBe('2026-10-01'));
  it('today uses Mexico City time', () =>
    expect(todayMx(new Date('2026-10-20T03:00:00Z'))).toBe('2026-10-19'));
});
