import { InjectionToken } from '@angular/core';
import { InMemoryProgressJournal, InMemorySettingsRepository } from '../../data/in-memory/in-memory.repositories';
import { ProgressJournal } from '../../domain/ports/progress-journal.port';
import { ProgressRepository } from '../../domain/ports/progress.repository';
import { SettingsRepository } from '../../domain/ports/settings.repository';

export const PROGRESS_REPOSITORY = new InjectionToken<ProgressRepository>('PROGRESS_REPOSITORY');

/** Por defecto en memoria (pruebas); la app usa localStorage (app.config.ts). */
export const PROGRESS_JOURNAL = new InjectionToken<ProgressJournal>('PROGRESS_JOURNAL', {
  providedIn: 'root',
  factory: () => new InMemoryProgressJournal(),
});

/** Por defecto en memoria (pruebas); la app lo sustituye por SQLite en app.config.ts. */
export const SETTINGS_REPOSITORY = new InjectionToken<SettingsRepository>('SETTINGS_REPOSITORY', {
  providedIn: 'root',
  factory: () => new InMemorySettingsRepository(),
});
