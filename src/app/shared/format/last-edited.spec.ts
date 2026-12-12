import en from '../../core/i18n/messages/en';
import es from '../../core/i18n/messages/es';
import { formatLastEdited } from './last-edited';

describe('formatLastEdited', () => {
  const now = new Date(2026, 11, 10, 18, 0).getTime(); // jueves 10 dic 2026, 18:00
  const inSpanish = (date: Date): string => formatLastEdited(date.getTime(), 'es', es.date, now);
  const inEnglish = (date: Date): string => formatLastEdited(date.getTime(), 'en-US', en.date, now);

  it('hoy y ayer incluyen la hora', () => {
    expect(inSpanish(new Date(2026, 11, 10, 9, 5))).toMatch(/^Hoy, 0?9:05$/);
    expect(inSpanish(new Date(2026, 11, 9, 23, 59))).toMatch(/^Ayer, 23:59$/);
  });

  it('en la última semana muestra el día', () => {
    expect(inSpanish(new Date(2026, 11, 7, 12, 0))).toBe('lunes');
  });

  it('más antiguo: día y mes; de otro año, también el año', () => {
    expect(inSpanish(new Date(2026, 10, 3))).toMatch(/^3 nov/);
    expect(inSpanish(new Date(2025, 10, 3))).toMatch(/2025/);
  });

  it('usa el idioma y el formato de la región', () => {
    expect(inEnglish(new Date(2026, 11, 10, 9, 5))).toMatch(/^Today, 0?9:05\sAM$/);
    expect(inEnglish(new Date(2026, 11, 7, 12, 0))).toBe('Monday');
    expect(inEnglish(new Date(2026, 10, 3))).toBe('Nov 3');
  });
});
