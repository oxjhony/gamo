import { CommandHistory, HistoryEntry } from './command-history';

const entry = (id: string): HistoryEntry => ({
  kind: 'fill',
  diffs: [{ regionId: id, before: '#ffffff', after: '#000000' }],
});

describe('CommandHistory', () => {
  it('deshace y rehace en orden LIFO', () => {
    const h = new CommandHistory();
    h.push(entry('a'));
    h.push(entry('b'));
    expect(h.undo()?.diffs[0].regionId).toBe('b');
    expect(h.undo()?.diffs[0].regionId).toBe('a');
    expect(h.undo()).toBeUndefined();
    expect(h.redo()?.diffs[0].regionId).toBe('a');
    expect(h.redo()?.diffs[0].regionId).toBe('b');
    expect(h.redo()).toBeUndefined();
  });

  it('una acción nueva invalida rehacer', () => {
    const h = new CommandHistory();
    h.push(entry('a'));
    h.undo();
    expect(h.canRedo).toBe(true);
    h.push(entry('b'));
    expect(h.canRedo).toBe(false);
  });

  it('ignora acciones vacías', () => {
    const h = new CommandHistory();
    h.push({ kind: 'reset', diffs: [] });
    expect(h.canUndo).toBe(false);
  });

  it('respeta el límite descartando lo más antiguo', () => {
    const h = new CommandHistory(2);
    h.push(entry('a'));
    h.push(entry('b'));
    h.push(entry('c'));
    expect(h.undoSize).toBe(2);
    expect(h.undo()?.diffs[0].regionId).toBe('c');
    expect(h.undo()?.diffs[0].regionId).toBe('b');
    expect(h.undo()).toBeUndefined();
  });
});
