import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { contrastingInk } from '../../../../domain/color/color';
import { ColorProgress } from '../../../../domain/coloring-engine/coloring-engine';

/** Número/color seleccionado y cuántas de sus regiones quedan por colorear. */
@Component({
  selector: 'app-selected-color',
  template: `
    @if (item(); as it) {
      <div
        class="selected"
        data-testid="selected-color"
        [attr.data-number]="it.color.number"
        [attr.data-remaining]="it.remaining"
        aria-live="polite"
      >
        <span class="chip" [style.background-color]="it.color.hex" [style.color]="ink()">{{ it.color.number }}</span>
        <span class="text">
          <span class="name">{{ t().palette.number(it.color.number) }}@if (it.color.name) {<span class="muted"> · {{ i18n.content(it.color.name) }}</span>}</span>
          <span class="count">
            @if (it.isCompleted) {
              {{ t().palette.allDone }}
            } @else {
              {{ t().palette.remaining(it.remaining, it.total) }}
            }
          </span>
        </span>
        <span class="bar" aria-hidden="true"><span class="fill" [style.width.%]="donePercent()" [style.background-color]="it.color.hex"></span></span>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .selected {
      display: grid;
      grid-template-columns: auto 1fr;
      grid-template-rows: auto auto;
      column-gap: 10px;
      align-items: center;
      padding: 8px 14px 6px;
    }
    .chip {
      grid-row: span 2;
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border-radius: 12px;
      font-weight: 800;
      font-size: 16px;
      box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.08);
      transition: background-color 200ms ease;
    }
    .text { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
    .name { font-weight: 700; font-size: 14px; color: var(--app-text, #2b2540); }
    .muted { font-weight: 500; color: var(--app-text-muted, #6b6680); }
    .count { font-size: 12px; color: var(--app-text-muted, #6b6680); font-variant-numeric: tabular-nums; }
    .bar { grid-column: 2; height: 4px; margin-top: 5px; border-radius: 999px; background: var(--app-track, rgba(0, 0, 0, 0.07)); overflow: hidden; }
    .fill { display: block; height: 100%; border-radius: inherit; transition: width 260ms ease; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectedColorComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;

  readonly item = input<ColorProgress | null>(null);

  protected readonly ink = computed(() => {
    const it = this.item();
    return it ? contrastingInk(it.color.hex) : '#000';
  });

  protected readonly donePercent = computed(() => {
    const it = this.item();
    return it && it.total > 0 ? ((it.total - it.remaining) / it.total) * 100 : 0;
  });
}
