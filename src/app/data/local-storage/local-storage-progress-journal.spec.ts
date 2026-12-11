import { SavedProgress } from '../../domain/ports/progress.repository';
import { LocalStorageProgressJournal } from './local-storage-progress-journal';

const entry = (artworkId: string, updatedAt: number): SavedProgress => ({
  artworkId,
  artworkVersion: 1,
  completedRegions: ['a'],
  selectedColorId: null,
  completedCount: 1,
  totalRegions: 3,
  updatedAt,
});

describe('LocalStorageProgressJournal', () => {
  beforeEach(() => localStorage.clear());

  it('escribe, lee y borra por ilustración', () => {
    const journal = new LocalStorageProgressJournal();
    journal.write(entry('cat-01', 10));
    journal.write(entry('escudo-01', 20));
    expect(new LocalStorageProgressJournal().readAll().map((p) => p.artworkId).sort()).toEqual(['cat-01', 'escudo-01']);
    journal.clear('cat-01', 10);
    expect(journal.readAll().map((p) => p.artworkId)).toEqual(['escudo-01']);
  });

  it('no borra una entrada más nueva que la confirmada', () => {
    const journal = new LocalStorageProgressJournal();
    journal.write(entry('cat-01', 30));
    journal.clear('cat-01', 20);
    expect(journal.readAll()).toHaveLength(1);
  });

  it('ignora un diario dañado o con entradas no válidas', () => {
    localStorage.setItem('gamicolor.progress-journal.v1', '{no es json');
    expect(new LocalStorageProgressJournal().readAll()).toEqual([]);
    localStorage.setItem('gamicolor.progress-journal.v1', JSON.stringify({ 'cat-01': { artworkId: 'cat-01' } }));
    expect(new LocalStorageProgressJournal().readAll()).toEqual([]);
  });
});
