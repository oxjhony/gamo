import { formatLastEdited } from './last-edited';

describe('formatLastEdited', () => {
  const now = new Date(2026, 11, 10, 18, 0).getTime(); // jueves 10 dic 2026, 18:00

  it('hoy y ayer incluyen la hora', () => {
    expect(formatLastEdited(new Date(2026, 11, 10, 9, 5).getTime(), now)).toMatch(/^Hoy, 0?9:05$/);
    expect(formatLastEdited(new Date(2026, 11, 9, 23, 59).getTime(), now)).toMatch(/^Ayer, 23:59$/);
  });

  it('en la última semana muestra el día', () => {
    expect(formatLastEdited(new Date(2026, 11, 7, 12, 0).getTime(), now)).toBe('lunes');
  });

  it('más antiguo: día y mes; de otro año, también el año', () => {
    expect(formatLastEdited(new Date(2026, 10, 3).getTime(), now)).toMatch(/^3 nov/);
    expect(formatLastEdited(new Date(2025, 10, 3).getTime(), now)).toMatch(/2025/);
  });
});
