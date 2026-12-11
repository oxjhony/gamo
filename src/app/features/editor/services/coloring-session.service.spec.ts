import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CAT_ID, FileArtworkSource } from '../../../../testing/cat-artwork';
import { ARTWORK_SOURCE } from '../../../core/artwork/artwork.tokens';
import { ColoringPersistenceService } from '../../../core/persistence/coloring-persistence.service';
import { PreferencesService } from '../../../core/preferences/preferences.service';
import { PROGRESS_REPOSITORY } from '../../../core/persistence/persistence.tokens';
import { InMemoryProgressRepository } from '../../../data/in-memory/in-memory.repositories';
import { ColoringSessionService } from './coloring-session.service';
import { HistoryService } from './history.service';
import { PaletteService } from './palette.service';
import { RegionSelectionService } from './region-selection.service';

const SESSION_PROVIDERS = [ColoringSessionService, HistoryService, PaletteService, RegionSelectionService];

/** Colores del gato (meta.json): número → id. */
const FUR = 'fur'; // 4: cola, patas traseras, cuerpo, orejas, cabeza
const PINK = 'pink'; // 6: interiores de orejas, nariz
const RED = 'red'; // 7: collar
const BLACK = 'black'; // 9: pupilas

describe('ColoringSessionService (coloreado por números)', () => {
  let repo: InMemoryProgressRepository;

  function newSession(): { session: ColoringSessionService; palette: PaletteService } {
    const injector = Injector.create({ providers: SESSION_PROVIDERS, parent: TestBed.inject(Injector) });
    return { session: injector.get(ColoringSessionService), palette: injector.get(PaletteService) };
  }

  async function opened(): Promise<{ session: ColoringSessionService; palette: PaletteService }> {
    const s = newSession();
    await s.session.open(CAT_ID);
    return s;
  }

  const color = (session: ColoringSessionService, id: string) => session.regions().find((r) => r.id === id)!;

  beforeEach(() => {
    repo = new InMemoryProgressRepository();
    TestBed.configureTestingModule({
      providers: [
        { provide: ARTWORK_SOURCE, useValue: new FileArtworkSource() },
        { provide: PROGRESS_REPOSITORY, useValue: repo },
      ],
    });
  });

  it('abre con todas las regiones pendientes, numeradas y con la paleta de la ilustración', async () => {
    const { session, palette } = await opened();
    expect(session.status()).toBe('ready');
    expect(session.totalRegions()).toBe(23);
    expect(session.completedRegions()).toBe(0);
    expect(session.regions().every((r) => !r.isCompleted && r.currentColor === r.initialColor)).toBe(true);
    expect(palette.colors().map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(palette.selectedColor()?.number).toBe(1);
    expect(session.requiredColorFor('head')?.number).toBe(4);
  });

  it('rellena solo con el número correcto y conserva las demás regiones', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    expect(session.fillRegion('head')).toMatchObject({ kind: 'filled', regionId: 'head' });
    expect(color(session, 'head')).toMatchObject({ isCompleted: true, currentColor: '#f4a261' });
    expect(session.regions().filter((r) => r.isCompleted).map((r) => r.id)).toEqual(['head']);
  });

  it('rechaza un color incorrecto sin alterar la región e indica el número necesario', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    const outcome = session.fillRegion('nose');
    expect(outcome).toMatchObject({ kind: 'wrong-color', regionId: 'nose', required: { number: 6, id: PINK } });
    expect(color(session, 'nose')).toMatchObject({ isCompleted: false, currentColor: '#ffffff' });
    expect(session.completedRegions()).toBe(0);
    expect(session.canUndo()).toBe(false);
  });

  it('no vuelve a contar una región ya completada', async () => {
    const { session } = await opened();
    session.selectColor(RED);
    session.fillRegion('collar');
    expect(session.fillRegion('collar').kind).toBe('already-completed');
    expect(session.completedRegions()).toBe(1);
  });

  it('resalta las regiones pendientes del número seleccionado y actualiza el contador por número', async () => {
    const { session } = await opened();
    session.selectColor(PINK);
    expect([...session.highlightedRegions()].sort()).toEqual(['ear-left-inner', 'ear-right-inner', 'nose']);
    const pink = () => session.colorProgress().find((c) => c.color.id === PINK)!;
    expect(pink()).toMatchObject({ total: 3, remaining: 3, isCompleted: false });

    session.fillRegion('nose');
    expect([...session.highlightedRegions()].sort()).toEqual(['ear-left-inner', 'ear-right-inner']);
    expect(pink().remaining).toBe(2);

    session.toggleHighlight();
    expect(session.highlightedRegions().size).toBe(0);
  });

  it('calcula el progreso total y detecta la ilustración completa', async () => {
    const { session, palette } = await opened();
    const byColor = new Map<string, string[]>();
    for (const r of session.regions()) {
      byColor.set(r.colorId, [...(byColor.get(r.colorId) ?? []), r.id]);
    }
    let done = 0;
    for (const [colorId, ids] of byColor) {
      session.selectColor(colorId);
      for (const id of ids) {
        expect(session.fillRegion(id).kind).toBe('filled');
        done++;
        expect(session.progress()).toBeCloseTo(done / 23);
      }
    }
    expect(session.isArtworkComplete()).toBe(true);
    expect(session.colorProgress().every((c) => c.isCompleted)).toBe(true);
    expect(palette.selectedColorId()).not.toBeNull();
  });

  it('al terminar un número selecciona el siguiente pendiente', async () => {
    const { session, palette } = await opened();
    session.selectColor(BLACK);
    session.fillRegion('pupil-left');
    expect(palette.selectedColorId()).toBe(BLACK);
    const outcome = session.fillRegion('pupil-right');
    expect(outcome).toMatchObject({ kind: 'filled', colorCompleted: true });
    expect(palette.selectedColor()?.number).toBe(1); // vuelve al primero pendiente
  });

  it('deshace y rehace manteniendo la regla número-color', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    session.fillRegion('head');
    session.fillRegion('tail');
    expect(session.undo()).toBe(true);
    expect(color(session, 'tail').isCompleted).toBe(false);
    expect(session.undo()).toBe(true);
    expect(session.completedRegions()).toBe(0);
    expect(session.undo()).toBe(false);
    expect(session.redo()).toBe(true);
    expect(color(session, 'head')).toMatchObject({ isCompleted: true, currentColor: '#f4a261' });
    expect(session.redo()).toBe(true);
    expect(session.redo()).toBe(false);
    expect(session.completedRegions()).toBe(2);
  });

  it('borra una región completada con el borrador y lo puede deshacer', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    session.fillRegion('head');
    session.setTool('erase');
    expect(session.highlightedRegions().size).toBe(0);
    expect(session.tapRegion('head')).toEqual({ kind: 'erased', regionId: 'head' });
    expect(color(session, 'head')).toMatchObject({ isCompleted: false, currentColor: '#ffffff' });
    expect(session.tapRegion('body').kind).toBe('ignored');
    session.undo();
    expect(color(session, 'head').isCompleted).toBe(true);
    // Elegir un color vuelve a la herramienta de pintar.
    session.selectColor(PINK);
    expect(session.tool()).toBe('fill');
  });

  it('restablece la ilustración y el restablecimiento se puede deshacer', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    session.fillRegion('head');
    session.fillRegion('body');
    expect(session.reset()).toBe(true);
    expect(session.completedRegions()).toBe(0);
    expect(session.canReset()).toBe(false);
    session.undo();
    expect(session.completedRegions()).toBe(2);
  });

  it('guarda el progreso y el número seleccionado, y los recupera al reabrir', async () => {
    const first = await opened();
    first.session.selectColor(PINK);
    first.session.fillRegion('nose');
    first.session.fillRegion('ear-left-inner');
    await first.session.flush();

    const saved = repo.store.get(CAT_ID)!;
    expect(saved.completedRegions).toEqual(['ear-left-inner', 'nose']);
    expect(saved.selectedColorId).toBe(PINK);
    expect(saved.completedCount).toBe(2);
    expect(saved.totalRegions).toBe(23);

    const second = await opened();
    expect(color(second.session, 'nose')).toMatchObject({ isCompleted: true, currentColor: '#ff8fab' });
    expect(color(second.session, 'head').isCompleted).toBe(false);
    expect(second.palette.selectedColorId()).toBe(PINK);
    expect(second.session.colorProgress().find((c) => c.color.id === PINK)!.remaining).toBe(1);
    expect(second.session.canUndo()).toBe(false);
  });

  it('al reabrir con un número ya terminado selecciona uno pendiente', async () => {
    repo.store.set(CAT_ID, {
      artworkId: CAT_ID,
      artworkVersion: 2,
      completedRegions: ['collar'],
      selectedColorId: RED,
      completedCount: 1,
      totalRegions: 23,
      updatedAt: 0,
    });
    const { palette } = await opened();
    expect(palette.selectedColorId()).not.toBe(RED);
  });

  it('ignora progreso guardado con datos inválidos', async () => {
    repo.store.set(CAT_ID, {
      artworkId: CAT_ID,
      artworkVersion: 1,
      completedRegions: ['dragon', 'nose'],
      selectedColorId: 'no-existe',
      completedCount: 2,
      totalRegions: 23,
      updatedAt: 0,
    });
    const { session, palette } = await opened();
    expect(session.completedRegions()).toBe(1);
    expect(palette.selectedColor()?.number).toBe(1);
  });

  it('guarda también deshacer y restablecer', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    session.fillRegion('head');
    session.undo();
    await session.flush();
    expect(repo.store.get(CAT_ID)!.completedRegions).toEqual([]);
  });

  it('agrupa ráfagas de cambios en una sola escritura', async () => {
    const { session } = await opened();
    session.selectColor(FUR);
    for (const id of ['head', 'body', 'tail', 'ear-left', 'ear-right']) {
      session.fillRegion(id);
    }
    await TestBed.inject(ColoringPersistenceService).flush();
    expect(repo.saveCount).toBe(1);
    expect(repo.store.get(CAT_ID)!.completedRegions).toHaveLength(5);
  });

  it('guardar ahora escribe el estado actual aunque no haya cambios pendientes', async () => {
    const { session } = await opened();
    expect(repo.saveCount).toBe(0);
    await session.saveNow();
    expect(repo.saveCount).toBe(1);
    expect(repo.store.get(CAT_ID)).toMatchObject({ completedCount: 0, totalRegions: 23 });
  });

  it('guardar ahora informa si la escritura falla', async () => {
    const { session } = await opened();
    repo.save = () => Promise.reject(new Error('disco lleno'));
    await expect(session.saveNow()).rejects.toThrow('disco lleno');
  });

  it('el resaltado empieza según la preferencia del usuario', async () => {
    await TestBed.inject(PreferencesService).set('highlightPending', false);
    const { session } = await opened();
    expect(session.highlightEnabled()).toBe(false);
    expect(session.highlightedRegions().size).toBe(0);
  });

  it('informa del error si la ilustración no existe', async () => {
    const { session } = newSession();
    await session.open('no-existe');
    expect(session.status()).toBe('error');
    expect(session.error()).toContain('no-existe');
  });
});
