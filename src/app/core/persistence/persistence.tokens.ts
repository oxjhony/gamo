import { InjectionToken } from '@angular/core';
import { ProgressRepository } from '../../domain/ports/progress.repository';

export const PROGRESS_REPOSITORY = new InjectionToken<ProgressRepository>('PROGRESS_REPOSITORY');
