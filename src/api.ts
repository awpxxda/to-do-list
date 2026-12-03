import type { Task } from '../shared/tasks';

async function request<T>(path: string, method: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/tasks${path}`, {
      method,
      signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Не удалось связаться с сервером. Проверьте подключение и повторите попытку.');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(typeof data?.message === 'string' ? data.message : 'Сервер не ответил на запрос. Попробуйте ещё раз.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export const tasksApi = {
  list: (signal: AbortSignal) => request<Task[]>('', 'GET', undefined, signal),
  add: (title: string) => request<Task>('', 'POST', { title }),
  update: (id: string, fields: Partial<Pick<Task, 'title' | 'completed'>>) =>
    request<Task>(`/${encodeURIComponent(id)}`, 'PATCH', fields),
  remove: (id: string) => request<void>(`/${encodeURIComponent(id)}`, 'DELETE'),
};
