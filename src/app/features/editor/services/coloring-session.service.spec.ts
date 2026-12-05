import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CAT_ID, FileArtworkSource } from '../../../../testing/cat-artwork';
import { ARTWORK_SOURCE } from '../../../core/artwork/artwork.tokens';
import { ColoringPersistenceService } from '../../../core/persistence/coloring-persistence.service';
import { PALETTE_REPOSITORY, PROGRESS_REPOSITORY } from '../../../core/persistence/persistence.tokens';
import { InMemoryPaletteRepository, InMemoryProgressRepository } from '../../../data/in-memory/in-memory.repositories';
import { ColoringSessionService } from './coloring-session.service';
import { HistoryService } from './history.service';
import { PaletteService } from './palette.service';
import { RegionSelectionService } from './region-selection.service';

const SESSION_PROVIDERS = [ColoringSessionService, HistoryService, PaletteService, RegionSelectionService];

describe('ColoringSessionService (integración motor + historial + paleta + persistencia)', () => {
  let progressRepo: InMemoryProgressRepository;
  let paletteRepo: InMemoryPaletteRepository;

  /** Crea una sesión nueva, como al abrir el editor otra vez. */
  function newSession(): { session: ColoringSessionService; palette: PaletteService } {
    const injector = Injector.create({ providers: SESSION_PROVIDERS, parent: TestBed.inject(Injector) });
    return { session: injector.get(ColoringSessionService), palette: injector.get(PaletteService) };
  }

  beforeEach(() => {
    progressRepo = new InMemoryProgressRepository();
    paletteRepo = new InMemoryPaletteRepository();
    TestBed.configureTestingModule({
      providers: [
        { provide: ARTWORK_SOURCE, useValue: new FileArtworkSource() },
        { provide: PROGRESS_REPOSITORY, useValue: progressRepo },
        { provide: PALETTE_REPOSITORY, useValue: paletteRepo },
      ],
    });
  });

  it('abre la ilustración con todas las regiones en su color inicial', async () => {
    const { session, palette } = newSession();
    await session.open(CAT_ID);
    expect(session.status()).toBe('ready');
    expect(session.totalRegions()).toBe(23);
    expect(session.coloredRegions()).toBe(0);
    expect(session.regions().every((r) => r.currentColor === r.initialColor)).toBe(true);
    expect(palette.selected()).toBe('#f4a261');
  });

  it('rellena con el color seleccionado, conserva los demás y permite recolorear', async () => {
    const { session, palette } = newSession();
    await session.open(CAT_ID);

    palette.select('#E76F51');
    expect(session.fillRegion('head')).toBe(true);
    palette.select('#8ecae6');
    expect(session.fillRegion('tail')).toBe(true);

    const byId = new Map(session.regions().map((r) => [r.id, r.currentColor]));
    expect(byId.get('head')).toBe('#e76f51');
    expect(byId.get('tail')).toBe('#8ecae6');
    expect([...byId.entries()].filter(([id]) => id !== 'head' && id !== 'tail').every(([, c]) => c === '#ffffff')).toBe(true);

    // Cambiar el color de una región ya coloreada.
    expect(session.fillRegion('head')).toBe(true);
    expect(session.colors().get('head')).toBe('#8ecae6');
    expect(session.coloredRegions()).toBe(2);

    // Mismo color: no es una acción nueva.
    expect(session.fillRegion('head')).toBe(false);
  });

  it('ignora regiones que no existen', async () => {
    const { session } = newSession();
    await session.open(CAT_ID);
    expect(session.fillRegion('dragon')).toBe(false);
    expect(session.canUndo()).toBe(false);
  });

  it('deshace y rehace, incluido el recoloreado', async () => {
    const { session, palette } = newSession();
    await session.open(CAT_ID);
    palette.select('#ff0000');
    session.fillRegion('head');
    palette.select('#00ff00');
    session.fillRegion('head');

    expect(session.undo()).toBe(true);
    expect(session.colors().get('head')).toBe('#ff0000');
    expect(session.undo()).toBe(true);
    expect(session.colors().get('head')).toBe('#ffffff');
    expect(session.undo()).toBe(false);
    expect(session.canRedo()).toBe(true);

    expect(session.redo()).toBe(true);
    expect(session.colors().get('head')).toBe('#ff0000');
    expect(session.redo()).toBe(true);
    expect(session.colors().get('head')).toBe('#00ff00');
    expect(session.redo()).toBe(false);
  });

  it('restablece la ilustración y el restablecimiento se puede deshacer', async () => {
    const { session, palette } = newSession();
    await session.open(CAT_ID);
    palette.select('#ff0000');
    session.fillRegion('head');
    session.fillRegion('body');
    expect(session.reset()).toBe(true);
    expect(session.coloredRegions()).toBe(0);
    expect(session.canReset()).toBe(false);
    expect(session.undo()).toBe(true);
    expect(session.colors().get('head')).toBe('#ff0000');
    expect(session.colors().get('body')).toBe('#ff0000');
  });

  it('guarda el progreso y lo recupera al volver a abrir', async () => {
    const first = newSession();
    await first.session.open(CAT_ID);
    first.palette.select('#9b5de5');
    first.session.fillRegion('ear-left');
    first.session.fillRegion('nose');
    await first.session.flush();

    const saved = progressRepo.store.get(CAT_ID)!;
    expect(saved.fills).toEqual({ 'ear-left': '#9b5de5', nose: '#9b5de5' });
    expect(saved.coloredRegions).toBe(2);
    expect(saved.totalRegions).toBe(23);

    const second = newSession();
    await second.session.open(CAT_ID);
    expect(second.session.colors().get('ear-left')).toBe('#9b5de5');
    expect(second.session.colors().get('nose')).toBe('#9b5de5');
    expect(second.session.colors().get('head')).toBe('#ffffff');
    // El historial no se conserva entre sesiones.
    expect(second.session.canUndo()).toBe(false);
  });

  it('guarda también deshacer y restablecer', async () => {
    const { session, palette } = newSession();
    await session.open(CAT_ID);
    palette.select('#ff0000');
    session.fillRegion('head');
    session.undo();
    await session.flush();
    expect(progressRepo.store.get(CAT_ID)!.fills).toEqual({});
  });

  it('añade colores personalizados persistentes y evita duplicados', async () => {
    const first = newSession();
    await first.session.open(CAT_ID);
    await first.palette.addColor('#ABCDEF');
    await first.palette.addColor('#abcdef');
    await first.palette.addColor('#F4A261'); // ya está en la paleta
    expect(first.palette.selected()).toBe('#f4a261');
    expect(paletteRepo.colors).toEqual(['#abcdef']);

    const second = newSession();
    await second.session.open(CAT_ID);
    expect(second.palette.colors()).toContain('#abcdef');
    second.palette.select('#abcdef');
    second.session.fillRegion('sun');
    expect(second.session.colors().get('sun')).toBe('#abcdef');
  });

  it('informa del error si la ilustración no existe', async () => {
    const { session } = newSession();
    await session.open('no-existe');
    expect(session.status()).toBe('error');
    expect(session.error()).toContain('no-existe');
  });

  it('agrupa ráfagas de cambios en pocas escrituras', async () => {
    const { session, palette } = newSession();
    await session.open(CAT_ID);
    palette.select('#ff0000');
    for (const id of ['head', 'body', 'tail', 'sun', 'ground']) {
      session.fillRegion(id);
    }
    await TestBed.inject(ColoringPersistenceService).flush();
    expect(progressRepo.saveCount).toBe(1);
    expect(Object.keys(progressRepo.store.get(CAT_ID)!.fills)).toHaveLength(5);
  });
});
