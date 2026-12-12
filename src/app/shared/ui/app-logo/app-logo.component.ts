import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Logotipo oficial de Colozi. La imagen la genera tools/android-assets a partir de logo-source.jpg. */
@Component({
  selector: 'app-logo',
  template: `<img src="assets/icon/logo.png" alt="Colozi" draggable="false" [attr.width]="size()" [attr.height]="size()" />`,
  styles: `:host { display: inline-flex; } img { display: block; filter: drop-shadow(0 3px 6px rgba(11, 26, 56, 0.3)); }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppLogoComponent {
  readonly size = input(40);
}
