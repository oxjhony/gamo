import { CompletionDiff } from '../coloring-engine/coloring-engine';

export type HistoryEntryKind = 'fill' | 'clear' | 'reset';

/**
 * Acción reversible del historial.
 * Guarda los diffs (antes/después), así que deshacer y rehacer son deterministas
 * y respetan siempre la regla número-color: solo cambian el estado de completado.
 */
export interface HistoryEntry {
  readonly kind: HistoryEntryKind;
  readonly diffs: readonly CompletionDiff[];
}

export const DEFAULT_HISTORY_LIMIT = 200;

/** Pilas de deshacer y rehacer con límite de tamaño. */
export class CommandHistory {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  constructor(private readonly limit = DEFAULT_HISTORY_LIMIT) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error('El límite del historial debe ser un entero positivo');
    }
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get undoSize(): number {
    return this.undoStack.length;
  }

  get redoSize(): number {
    return this.redoStack.length;
  }

  /** Registra una acción nueva. Invalida la pila de rehacer. */
  push(entry: HistoryEntry): void {
    if (entry.diffs.length === 0) {
      return;
    }
    this.undoStack.push(entry);
    if (this.undoStack.length > this.limit) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  /** Saca la última acción para deshacerla. El llamador aplica sus diffs hacia atrás. */
  undo(): HistoryEntry | undefined {
    const entry = this.undoStack.pop();
    if (entry) {
      this.redoStack.push(entry);
    }
    return entry;
  }

  /** Saca la última acción deshecha para rehacerla. El llamador aplica sus diffs hacia delante. */
  redo(): HistoryEntry | undefined {
    const entry = this.redoStack.pop();
    if (entry) {
      this.undoStack.push(entry);
    }
    return entry;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}
