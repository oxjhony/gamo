import { InjectionToken } from '@angular/core';
import { ArtworkSource } from '../../domain/ports/artwork-source.port';

export const ARTWORK_SOURCE = new InjectionToken<ArtworkSource>('ARTWORK_SOURCE');
