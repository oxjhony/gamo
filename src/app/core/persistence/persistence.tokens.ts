import { InjectionToken } from '@angular/core';
import { PaletteRepository, ProgressRepository } from '../../domain/ports/progress.repository';

export const PROGRESS_REPOSITORY = new InjectionToken<ProgressRepository>('PROGRESS_REPOSITORY');
export const PALETTE_REPOSITORY = new InjectionToken<PaletteRepository>('PALETTE_REPOSITORY');
