import type { Messages } from '../../core/i18n/messages/es';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Fecha de última edición en lenguaje natural y en el idioma indicado:
 * "Hoy, 14:30", "Ayer, 09:05", "martes", "3 dic" o "3 dic 2025".
 */
export function formatLastEdited(
  timestamp: number,
  locale: string,
  labels: Messages['date'],
  now: number = Date.now(),
): string {
  const format = (options: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(locale, options).format(timestamp);
  const days = Math.round((startOfDay(now) - startOfDay(timestamp)) / DAY_MS);
  if (days <= 1) {
    const time = format({ hour: '2-digit', minute: '2-digit' });
    return days <= 0 ? labels.today(time) : labels.yesterday(time);
  }
  if (days < 7) {
    return format({ weekday: 'long' });
  }
  const sameYear = new Date(timestamp).getFullYear() === new Date(now).getFullYear();
  return format({ day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
