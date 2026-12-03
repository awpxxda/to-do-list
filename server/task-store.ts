import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Task } from '../shared/tasks.js';

export class TaskStore {
  private queue = Promise.resolve();

  constructor(private readonly file: string) {}

  async list(): Promise<Task[]> {
    try {
      return JSON.parse(await readFile(this.file, 'utf8')) as Task[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  change<T>(update: (tasks: Task[]) => T): Promise<T> {
    const change = this.queue.then(async () => {
      const tasks = await this.list();
      const result = update(tasks);
      const temporaryFile = `${this.file}.tmp`;

      await mkdir(dirname(this.file), { recursive: true });
      try {
        await writeFile(temporaryFile, JSON.stringify(tasks, null, 2) + '\n');
        await rename(temporaryFile, this.file);
      } finally {
        await rm(temporaryFile, { force: true });
      }

      return result;
    });

    this.queue = change.then(() => undefined, () => undefined);
    return change;
  }
}
