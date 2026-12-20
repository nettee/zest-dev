import { describe, expect, it } from 'vitest';
import { parseViewMode } from '../hooks/useViewMode';
import { formatShortMonthDay, formatTaskDate } from './format';

describe('formatTaskDate', () => {
  const now = new Date(2026, 11, 20, 18, 30);

  it('returns em dash for missing or invalid dates', () => {
    expect(formatTaskDate(null, now)).toBe('—');
    expect(formatTaskDate('invalid-date', now)).toBe('—');
  });

  it('formats same-day timestamps as HH:mm', () => {
    const morning = new Date(2026, 11, 20, 8, 5).toISOString();
    const evening = new Date(2026, 11, 20, 18, 26).toISOString();
    expect(formatTaskDate(morning, now)).toBe('08:05');
    expect(formatTaskDate(evening, now)).toBe('18:26');
  });

  it('formats same-year dates as MM-DD and prior-year dates as YYYY-MM-DD', () => {
    const yesterday = new Date(2026, 11, 19, 23, 59).toISOString();
    const lastYear = new Date(2025, 10, 3, 12, 0).toISOString();
    expect(formatTaskDate(yesterday, now)).toBe('12-19');
    expect(formatTaskDate(lastYear, now)).toBe('2025-11-03');
  });

  it('formats short month-day labels', () => {
    expect(formatShortMonthDay(new Date(2026, 11, 20))).toBe('Dec 20');
    expect(formatShortMonthDay(new Date(2026, 0, 5))).toBe('Jan 5');
  });
});

describe('parseViewMode', () => {
  it('defaults unknown values to projects and accepts timeline', () => {
    expect(parseViewMode('timeline')).toBe('timeline');
    expect(parseViewMode('projects')).toBe('projects');
    expect(parseViewMode(null)).toBe('projects');
    expect(parseViewMode(undefined)).toBe('projects');
    expect(parseViewMode('other')).toBe('projects');
  });
});
