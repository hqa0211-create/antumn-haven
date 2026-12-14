import {
  localStorageBackend,
  memoryBackend,
  openIndexedDbBackend,
  type SaveBackend,
} from './backends';
import { type LoadResult, migrateSave, type SaveData } from './schema';

const SLOT = 'slot-1';
const BACKUP = 'slot-1.backup';

/**
 * Loads and stores the game. Writes are serialised (never two at once) and the previous save is
 * kept as a backup, which is used if the main save is ever unreadable. If the stored save comes
 * from a newer version of the game, saving is disabled so it is never overwritten.
 */
export class SaveManager {
  private writing: Promise<void> = Promise.resolve();
  private readOnly = false;
  lastError: string | null = null;

  constructor(readonly backend: SaveBackend) {}

  /** IndexedDB if possible, else localStorage, else memory (progress lasts for the session). */
  static async open(): Promise<SaveManager> {
    try {
      return new SaveManager(await openIndexedDbBackend());
    } catch {
      try {
        const ls = localStorageBackend();
        await ls.set('probe', 1);
        await ls.delete('probe');
        return new SaveManager(ls);
      } catch {
        return new SaveManager(memoryBackend());
      }
    }
  }

  get canSave(): boolean {
    return !this.readOnly;
  }

  async load(): Promise<LoadResult> {
    let main: LoadResult;
    try {
      main = migrateSave(await this.backend.get(SLOT));
    } catch {
      main = { kind: 'invalid' };
    }
    if (main.kind === 'newer') this.readOnly = true;
    if (main.kind !== 'invalid') return main;
    try {
      const backup = migrateSave(await this.backend.get(BACKUP));
      if (backup.kind === 'ok') return backup;
    } catch {
      /* fall through */
    }
    return main;
  }

  save(data: SaveData): Promise<void> {
    if (this.readOnly) return Promise.resolve();
    this.writing = this.writing.then(async () => {
      try {
        const prev = await this.backend.get(SLOT);
        if (prev) await this.backend.set(BACKUP, prev);
        await this.backend.set(SLOT, data);
        this.lastError = null;
      } catch (e) {
        this.lastError = e instanceof Error ? e.message : String(e);
      }
    });
    return this.writing;
  }

  /** Deletes the save and its backup (start a new game). */
  async clear(): Promise<void> {
    await this.writing;
    this.readOnly = false;
    await this.backend.delete(SLOT);
    await this.backend.delete(BACKUP);
  }
}
