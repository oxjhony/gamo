import { Injectable } from '@angular/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/** Vibración breve como retroalimentación táctil. Si el dispositivo no la soporta, no hace nada. */
@Injectable({ providedIn: 'root' })
export class HapticsService {
  /** Toque correcto: impacto muy suave. */
  success(): void {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
  }

  /** Color incorrecto: aviso corto y discreto. */
  warning(): void {
    void Haptics.notification({ type: NotificationType.Warning }).catch(() => undefined);
  }
}
