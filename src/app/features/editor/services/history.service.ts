import { Injectable, signal } from '@angular/core';
import { CommandHistory, HistoryEntry } from '../../../domain/history/command-history';

/**
 * Servicio de historial (deshacer/rehacer) de una sesión de coloreado.
 * Envuelve CommandHistory (dominio) y expone su estado como signals para la UI.
 * Lo provee la página del editor: cada sesión tiene su propio historial.
 */
@Injectable()
export class HistoryService {
  private readonly history = new CommandHistory();

  readonly canUndo = signal(false);
  readonly canRedo = signal(false);

  record(entry: HistoryEntry): void {
    this.history.push(entry);
    this.sync();
  }

  takeUndo(): HistoryEntry | undefined {
    const entry = this.history.undo();
    this.sync();
    return entry;
  }

  takeRedo(): HistoryEntry | undefined {
    const entry = this.history.redo();
    this.sync();
    return entry;
  }

  clear(): void {
    this.history.clear();
    this.sync();
  }

  private sync(): void {
    this.canUndo.set(this.history.canUndo);
    this.canRedo.set(this.history.canRedo);
  }
}
