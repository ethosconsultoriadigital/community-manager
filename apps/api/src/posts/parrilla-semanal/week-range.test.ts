import { describe, expect, it } from 'vitest';
import {
  isWeekend,
  localMidnightUtc,
  localYmd,
  longDateLabel,
  mondayOf,
  parseDateKey,
  rangeLabel,
  resolveWeek,
  timeLabel,
  weekRangeLabel,
} from './week-range';

describe('week-range', () => {
  it('ajusta cualquier día al lunes de su semana', () => {
    expect(mondayOf(parseDateKey('2026-12-09')!)).toEqual({ y: 2026, m: 12, d: 7 });
    expect(mondayOf(parseDateKey('2026-12-13')!)).toEqual({ y: 2026, m: 12, d: 7 });
    expect(mondayOf(parseDateKey('2026-12-07')!)).toEqual({ y: 2026, m: 12, d: 7 });
  });

  it('rechaza fechas inválidas', () => {
    expect(parseDateKey('2026-02-31')).toBeNull();
    expect(parseDateKey('hoy')).toBeNull();
    expect(resolveWeek('2026-13-01')).toBeNull();
  });

  it('la semana empieza a las 00:00 de México (UTC-6)', () => {
    expect(localMidnightUtc({ y: 2026, m: 12, d: 7 }).toISOString()).toBe(
      '2026-12-07T06:00:00.000Z',
    );
    const week = resolveWeek('2026-12-07')!;
    expect(week.to.toISOString()).toBe('2026-12-14T06:00:00.000Z');
  });

  it('usa el día y la hora locales de México', () => {
    // 8 dic 02:00 UTC = 7 dic 20:00 en México
    const at = new Date('2026-12-08T02:00:00Z');
    expect(localYmd(at)).toEqual({ y: 2026, m: 12, d: 7 });
    expect(longDateLabel(at)).toBe('Lunes 7 de diciembre de 2026');
    expect(timeLabel(at)).toMatch(/8:00 p\. ?m\./);
  });

  it('arma el rango de la portada', () => {
    expect(rangeLabel({ y: 2026, m: 12, d: 7 }, { y: 2026, m: 12, d: 11 })).toBe(
      '7 al 11 de diciembre de 2026',
    );
    expect(rangeLabel({ y: 2026, m: 11, d: 30 }, { y: 2026, m: 12, d: 4 })).toBe(
      '30 de noviembre al 4 de diciembre de 2026',
    );
    expect(weekRangeLabel({ y: 2026, m: 12, d: 7 }, true)).toBe('7 al 13 de diciembre de 2026');
    expect(isWeekend({ y: 2026, m: 12, d: 12 })).toBe(true);
  });
});
