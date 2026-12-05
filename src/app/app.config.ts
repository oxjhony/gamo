import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { PreloadAllModules, RouteReuseStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { routes } from './app.routes';
import { ARTWORK_SOURCE } from './core/artwork/artwork.tokens';
import { PROGRESS_REPOSITORY } from './core/persistence/persistence.tokens';
import { AppLifecycleService } from './core/platform/app-lifecycle.service';
import { AssetArtworkSource } from './data/assets/asset-artwork-source';
import { SqliteProgressRepository } from './data/sqlite/sqlite-progress.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
    provideRouter(routes, withPreloading(PreloadAllModules), withComponentInputBinding()),

    // Puertos → adaptadores. Para cambiar el almacenamiento solo se tocan estas líneas.
    { provide: ARTWORK_SOURCE, useExisting: AssetArtworkSource },
    { provide: PROGRESS_REPOSITORY, useExisting: SqliteProgressRepository },

    provideAppInitializer(() => inject(AppLifecycleService).start()),
  ],
};
