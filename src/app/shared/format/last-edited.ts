import { Pipe, PipeTransform } from '@angular/core';

const DAY_MS = 24 * 60 * 60 * 1000;

const time = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat('es', { weekday: 'long' });
const sameYear = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const otherYear = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Fecha de última edición en lenguaje natural:
 * "Hoy, 14:30", "Ayer, 09:05", "martes", "3 dic" o "3 dic 2025".
 */
export function formatLastEdited(timestamp: number, now: number = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(timestamp)) / DAY_MS);
  if (days <= 0) {
    return `Hoy, ${time.format(timestamp)}`;
  }
  if (days === 1) {
    return `Ayer, ${time.format(timestamp)}`;
  }
  if (days < 7) {
    return weekday.format(timestamp);
  }
  const d = new Date(timestamp);
  return (d.getFullYear() === new Date(now).getFullYear() ? sameYear : otherYear).format(timestamp);
}

@Pipe({ name: 'lastEdited' })
export class LastEditedPipe implements PipeTransform {
  transform(timestamp: number | null | undefined): string {
    return timestamp == null ? '' : formatLastEdited(timestamp);
  }
}
