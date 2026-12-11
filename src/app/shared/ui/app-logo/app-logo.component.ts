import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Logotipo de gamiColor: una paleta con cuatro gotas de color numeradas. */
@Component({
  selector: 'app-logo',
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 48 48" role="img" aria-label="gamiColor">
      <defs>
        <linearGradient id="app-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#7c6cf2" />
          <stop offset="1" stop-color="#ff8a6b" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#app-logo-bg)" />
      <path
        d="M24 9c-8.8 0-16 6.2-16 14.2 0 6.6 5 11.8 11.5 11.8 2 0 3-1.1 3-2.5 0-1.8-1.4-2.3-1.4-3.9 0-1.5 1.2-2.6 2.8-2.6h3.6C34.9 26 40 22.4 40 17.4 40 12.4 32.8 9 24 9z"
        fill="#fff"
      />
      <circle cx="16" cy="20" r="3.2" fill="#ffd166" />
      <circle cx="22.5" cy="15" r="3.2" fill="#ef476f" />
      <circle cx="30.5" cy="15.6" r="3.2" fill="#06b6a4" />
      <circle cx="16.8" cy="27.6" r="3.2" fill="#5b8def" />
    </svg>
  `,
  styles: `:host { display: inline-flex; } svg { display: block; filter: drop-shadow(0 4px 10px rgba(108, 92, 231, 0.3)); }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppLogoComponent {
  readonly size = input(40);
}
