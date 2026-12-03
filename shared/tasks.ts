export type Task = {
  id: string;
  title: string;
  completed: boolean;
};

export type TaskStatus = 'all' | 'active' | 'completed';

export const MAX_TITLE_LENGTH = 120;

export function matchesStatus(task: Task, status: TaskStatus): boolean {
  return status === 'all' || task.completed === (status === 'completed');
}
