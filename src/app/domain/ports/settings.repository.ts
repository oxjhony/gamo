/**
 * Almacén clave-valor de ajustes del usuario.
 * Los valores se guardan como texto; quien los lee los valida (ver `parsePreferences`).
 */
export interface SettingsRepository {
  loadAll(): Promise<Readonly<Record<string, string>>>;
  save(key: string, value: string): Promise<void>;
}
