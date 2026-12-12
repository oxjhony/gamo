import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { PreloadAllModules, RouteReuseStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { routes } from './app.routes';
import { I18nService } from './core/i18n/i18n.service';
import { ARTWORK_SOURCE } from './core/artwork/artwork.tokens';
import { PROGRESS_JOURNAL, PROGRESS_REPOSITORY, SETTINGS_REPOSITORY } from './core/persistence/persistence.tokens';
import { AppLifecycleService } from './core/platform/app-lifecycle.service';
import { ThemeService } from './core/platform/theme.service';
import { PreferencesService } from './core/preferences/preferences.service';
import { AssetArtworkSource } from './data/assets/asset-artwork-source';
import { LocalStorageProgressJournal } from './data/local-storage/local-storage-progress-journal';
import { SqliteProgressRepository } from './data/sqlite/sqlite-progress.repository';
import { SqliteSettingsRepository } from './data/sqlite/sqlite-settings.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
    provideRouter(routes, withPreloading(PreloadAllModules), withComponentInputBinding()),

    // Puertos → adaptadores. Para cambiar el almacenamiento solo se tocan estas líneas.
    { provide: ARTWORK_SOURCE, useExisting: AssetArtworkSource },
    { provide: PROGRESS_REPOSITORY, useExisting: SqliteProgressRepository },
    { provide: PROGRESS_JOURNAL, useExisting: LocalStorageProgressJournal },
    { provide: SETTINGS_REPOSITORY, useExisting: SqliteSettingsRepository },

    provideAppInitializer(() => {
      inject(AppLifecycleService).start();
      inject(ThemeService).start();
      inject(I18nService).start();
      // No bloquea el arranque: hasta que se lean, valen las preferencias por defecto.
      void inject(PreferencesService).load();
    }),
  ],
};
