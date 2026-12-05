import { Injectable, inject } from '@angular/core';
import { App } from '@capacitor/app';
import { ColoringPersistenceService } from '../persistence/coloring-persistence.service';

/**
 * Fuerza el guardado cuando la app deja de estar en primer plano.
 * Android e iOS pueden matar la app en segundo plano sin avisar, así que este es
 * el último momento seguro para escribir.
 */
@Injectable({ providedIn: 'root' })
export class AppLifecycleService {
  private readonly persistence = inject(ColoringPersistenceService);
  private started = false;

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const flush = (): void => {
      void this.persistence.flush();
    };

    // Nativo: la app pasa a segundo plano.
    void App.addListener('pause', flush).catch(() => undefined);
    void App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        flush();
      }
    }).catch(() => undefined);

    // Web y WebView: pestaña oculta o página descargándose.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    });
    window.addEventListener('pagehide', flush);
  }
}
