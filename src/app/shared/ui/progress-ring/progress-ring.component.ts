import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';

/** Anillo de progreso (0 a 1). Opcionalmente muestra el porcentaje en el centro. */
@Component({
  selector: 'app-progress-ring',
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.viewBox]="'0 0 ' + size() + ' ' + size()"
      role="img"
      [attr.aria-label]="t().common.percentDone(percent())"
    >
      <circle class="track" [attr.cx]="center()" [attr.cy]="center()" [attr.r]="radius()" [attr.stroke-width]="stroke()" />
      <circle
        class="value"
        [attr.cx]="center()"
        [attr.cy]="center()"
        [attr.r]="radius()"
        [attr.stroke-width]="stroke()"
        [attr.stroke-dasharray]="circumference()"
        [attr.stroke-dashoffset]="offset()"
        [attr.transform]="'rotate(-90 ' + center() + ' ' + center() + ')'"
      />
    </svg>
    @if (showLabel()) {
      <span class="label" aria-hidden="true">{{ percent() }}<small>%</small></span>
    }
  `,
  styles: `
    :host { position: relative; display: inline-grid; place-items: center; flex: 0 0 auto; }
    svg { display: block; }
    circle { fill: none; }
    .track { stroke: var(--app-track, rgba(0, 0, 0, 0.08)); }
    .value {
      stroke: var(--ring-color, var(--ion-color-primary, #1f4e9e));
      stroke-linecap: round;
      transition: stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .label {
      position: absolute;
      font-weight: 800;
      font-size: calc(var(--ring-font, 22px));
      color: var(--app-text, #14213d);
      font-variant-numeric: tabular-nums;
    }
    .label small { font-size: 0.55em; font-weight: 700; margin-left: 1px; }
    @media (prefers-reduced-motion: reduce) { .value { transition: none; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressRingComponent {
  protected readonly t = inject(I18nService).t;

  /** Progreso entre 0 y 1. */
  readonly value = input(0);
  readonly size = input(48);
  readonly stroke = input(5);
  readonly showLabel = input(false);

  protected readonly center = computed(() => this.size() / 2);
  protected readonly radius = computed(() => Math.max(0, (this.size() - this.stroke()) / 2));
  protected readonly circumference = computed(() => 2 * Math.PI * this.radius());
  protected readonly clamped = computed(() => Math.min(1, Math.max(0, this.value() || 0)));
  protected readonly offset = computed(() => this.circumference() * (1 - this.clamped()));
  protected readonly percent = computed(() => Math.round(this.clamped() * 100));
}
