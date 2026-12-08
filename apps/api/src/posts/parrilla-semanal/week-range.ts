export const PARRILLA_TZ = 'America/Mexico_City';

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export type YMD = { y: number; m: number; d: number };

export function parseDateKey(value: string): YMD | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d };
}

function addDays(ymd: YMD, days: number): YMD {
  const date = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + days));
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

/** Lunes de la semana (calendario civil, sin zona horaria). */
export function mondayOf(ymd: YMD): YMD {
  const dow = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)).getUTCDay(); // 0=domingo
  const back = (dow + 6) % 7;
  return addDays(ymd, -back);
}

/** Desfase (minutos) de la zona de la parrilla respecto de UTC en un instante dado. */
function tzOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PARRILLA_TZ,
    timeZoneName: 'longOffset',
  }).formatToParts(at);
  const raw = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const match = /GMT([+-])(\d{2}):?(\d{2})?/.exec(raw);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

/** Instante UTC en que empieza el día `ymd` en America/Mexico_City. */
export function localMidnightUtc(ymd: YMD): Date {
  const naive = Date.UTC(ymd.y, ymd.m - 1, ymd.d);
  let guess = naive - tzOffsetMinutes(new Date(naive)) * 60_000;
  // Segunda pasada por si el desfase cambia entre la estimación y el resultado.
  guess = naive - tzOffsetMinutes(new Date(guess)) * 60_000;
  return new Date(guess);
}

export type WeekRange = {
  monday: YMD;
  from: Date;
  /** Exclusivo: lunes siguiente 00:00 hora de México. */
  to: Date;
};

export function resolveWeek(weekStart: string): WeekRange | null {
  const parsed = parseDateKey(weekStart);
  if (!parsed) return null;
  const monday = mondayOf(parsed);
  return {
    monday,
    from: localMidnightUtc(monday),
    to: localMidnightUtc(addDays(monday, 7)),
  };
}

/** Año-mes-día de un instante, en hora de México. */
export function localYmd(at: Date): YMD {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PARRILLA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

function weekdayOf(ymd: YMD): number {
  return new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)).getUTCDay();
}

function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «Lunes 7 de diciembre de 2026» (hora de México). */
export function longDateLabel(at: Date): string {
  const ymd = localYmd(at);
  return `${cap(WEEKDAYS[weekdayOf(ymd)])} ${ymd.d} de ${MONTHS[ymd.m - 1]} de ${ymd.y}`;
}

/** «10:30 a. m.» (hora de México). */
export function timeLabel(at: Date): string {
  const text = new Intl.DateTimeFormat('es-MX', {
    timeZone: PARRILLA_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(at);
  return text.replace(/\u202f/g, ' ');
}

/** «7 al 11 de diciembre de 2026» / «30 de noviembre al 4 de diciembre de 2026». */
export function rangeLabel(first: YMD, last: YMD): string {
  if (first.y === last.y && first.m === last.m) {
    return `${first.d} al ${last.d} de ${MONTHS[last.m - 1]} de ${last.y}`;
  }
  if (first.y === last.y) {
    return `${first.d} de ${MONTHS[first.m - 1]} al ${last.d} de ${MONTHS[last.m - 1]} de ${last.y}`;
  }
  return `${first.d} de ${MONTHS[first.m - 1]} de ${first.y} al ${last.d} de ${MONTHS[last.m - 1]} de ${last.y}`;
}

/**
 * Rango visible en la portada: lunes a viernes; si hay publicaciones en sábado o
 * domingo, hasta el domingo.
 */
export function weekRangeLabel(monday: YMD, hasWeekend: boolean): string {
  return rangeLabel(monday, addDays(monday, hasWeekend ? 6 : 4));
}

export function isWeekend(ymd: YMD): boolean {
  const dow = weekdayOf(ymd);
  return dow === 0 || dow === 6;
}

export function dateKey(ymd: YMD): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${ymd.y}-${pad(ymd.m)}-${pad(ymd.d)}`;
}
