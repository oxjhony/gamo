import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, checkmark } from 'ionicons/icons';
import { contrastingInk } from '../../../../domain/color/color';
import { HexColor } from '../../../../domain/models/artwork.model';

/** Paleta horizontal: muestra los colores, marca el seleccionado y permite añadir colores. */
@Component({
  selector: 'app-palette-bar',
  imports: [IonIcon],
  templateUrl: './palette-bar.component.html',
  styleUrl: './palette-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaletteBarComponent {
  readonly colors = input.required<readonly HexColor[]>();
  readonly selected = input.required<HexColor>();
  readonly colorSelect = output<HexColor>();
  readonly colorAdd = output<string>();

  constructor() {
    addIcons({ add, checkmark });
  }

  ink(color: HexColor): HexColor {
    return contrastingInk(color);
  }

  onPick(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (value) {
      this.colorAdd.emit(value);
    }
  }
}
