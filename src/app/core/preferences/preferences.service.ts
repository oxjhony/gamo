import { Injectable, computed, inject, signal } from '@angular/core';
import {
  DEFAULT_PREFERENCES,
  PreferenceKey,
  UserPreferences,
  parsePreferences,
  serializePreference,
} from '../../domain/preferences/preferences';
import { SETTINGS_REPOSITORY } from '../persistence/persistence.tokens';

/**
 * Preferencias del usuario. Se aplican al instante (señal) y se guardan en segundo plano.
 * Mientras no se han leído, valen los valores por defecto.
 */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly repository = inject(SETTINGS_REPOSITORY);
  private readonly state = signal<UserPreferences>(DEFAULT_PREFERENCES);
  private loading: Promise<void> | null = null;
  /** Claves cambiadas por el usuario antes de terminar la lectura: no se sobrescriben con lo leído. */
  private readonly touched = new Set<PreferenceKey>();

  readonly preferences = this.state.asReadonly();
  readonly highlightPending = computed(() => this.state().highlightPending);
  readonly haptics = computed(() => this.state().haptics);
  readonly theme = computed(() => this.state().theme);
  readonly language = computed(() => this.state().language);
  readonly lastError = signal<string | null>(null);

  /** Lee las preferencias guardadas. Si falla, se siguen usando los valores por defecto. */
  load(): Promise<void> {
    this.loading ??= this.repository.loadAll().then(
      (raw) => {
        const stored = parsePreferences(raw);
        const current = this.state();
        const pick = <K extends PreferenceKey>(key: K): UserPreferences[K] =>
          this.touched.has(key) ? current[key] : stored[key];
        this.state.set({
          highlightPending: pick('highlightPending'),
          haptics: pick('haptics'),
          theme: pick('theme'),
          language: pick('language'),
        });
      },
      (error: unknown) => {
        console.error('[preferences] No se pudieron leer las preferencias', error);
        this.lastError.set(error instanceof Error ? error.message : String(error));
        this.loading = null;
      },
    );
    return this.loading;
  }

  async set<K extends PreferenceKey>(key: K, value: UserPreferences[K]): Promise<void> {
    this.touched.add(key);
    this.state.update((p) => ({ ...p, [key]: value }));
    try {
      await this.repository.save(key, serializePreference(value));
      this.lastError.set(null);
    } catch (error) {
      console.error('[preferences] No se pudo guardar la preferencia', error);
      this.lastError.set(error instanceof Error ? error.message : String(error));
    }
  }
}
