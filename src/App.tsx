import { useEffect, useRef, useState, type FormEvent } from 'react';
import { matchesStatus, MAX_TITLE_LENGTH, type Task, type TaskStatus } from '../shared/tasks';
import { tasksApi } from './api';

const filters: { value: TaskStatus; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'completed', label: 'Выполненные' },
];

const emptyMessages: Record<TaskStatus, string> = {
  all: 'Добавьте первую задачу выше.',
  active: 'Активных задач нет.',
  completed: 'Выполненных задач пока нет.',
};

function Icon({ name }: { name: 'check' | 'plus' | 'edit' | 'delete' | 'list' }) {
  const paths = {
    check: 'm5 12 4 4L19 6',
    plus: 'M12 5v14M5 12h14',
    edit: 'm14 5 5 5M4 20l5-.8L20 8l-4-4L5 15z',
    delete: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
    list: 'M10 6h9m-9 6h9m-9 6h9M5 6h.01M5 12h.01M5 18h.01',
  };
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Не удалось выполнить запрос.';
}

export function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<TaskStatus>('all');
  const [newTitle, setNewTitle] = useState('');
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pending, setPending] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    tasksApi.list(controller.signal)
      .then(setTasks)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  const completed = tasks.filter((task) => task.completed).length;
  const visibleTasks = tasks.filter((task) => matchesStatus(task, filter));
  const ready = !loading && !loadError;

  async function mutate(action: string, operation: () => Promise<void>) {
    if (pending) return;
    setPending(action);
    setActionError('');
    try {
      await operation();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setPending('');
    }
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    await mutate('add', async () => {
      const task = await tasksApi.add(title);
      setTasks((current) => [task, ...current]);
      setNewTitle('');
      setFilter((current) => current === 'completed' ? 'active' : current);
    });
    inputRef.current?.focus();
  }

  function updateTask(id: string, fields: Partial<Pick<Task, 'title' | 'completed'>>, onSuccess?: () => void) {
    return mutate(id, async () => {
      const updated = await tasksApi.update(id, fields);
      setTasks((current) => current.map((task) => task.id === id ? updated : task));
      onSuccess?.();
    });
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing?.title.trim()) return;
    void updateTask(editing.id, { title: editing.title.trim() }, () => setEditing(null));
  }

  function deleteTask(id: string) {
    return mutate(id, async () => {
      await tasksApi.remove(id);
      setTasks((current) => current.filter((task) => task.id !== id));
    });
  }

  function reload() {
    setLoading(true);
    setLoadError('');
    setRetry((current) => current + 1);
  }

  return (
    <div className="shell">
      <header className="brand">
        <span className="brand-icon"><Icon name="check" /></span>
        <span>To Do List</span>
      </header>

      <main>
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">Мои задачи<span>.</span></h1>
          </div>
          <div className="progress">
            <span className="progress-label">Выполнено</span>
            <p className="progress-count">{ready ? completed : '—'} <span>/ {ready ? tasks.length : '—'}</span></p>
            <progress aria-label="Доля выполненных задач" value={completed} max={tasks.length || 1} />
          </div>
        </section>

        <section className="workspace" aria-label="Управление задачами">
          <form className="add-form" onSubmit={addTask}>
            <input ref={inputRef} aria-label="Название новой задачи" placeholder="Что нужно сделать?"
              value={newTitle} onChange={(event) => setNewTitle(event.target.value)} maxLength={MAX_TITLE_LENGTH}
              required readOnly={!ready || pending === 'add'} />
            <button type="submit" className="primary" disabled={!ready || !!pending || !newTitle.trim()}>
              <Icon name="plus" />{pending === 'add' ? 'Добавляем…' : 'Добавить'}
            </button>
          </form>

          <div className="filters" role="group" aria-label="Фильтр по статусу">
            {filters.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {label}
              </button>
            ))}
          </div>

          {actionError && <p className="notice error" role="alert">{actionError}</p>}

          {loading && <p className="notice loading" role="status">Загружаем задачи…</p>}
          {loadError && (
            <div className="notice load-error">
              <p role="alert">{loadError}</p>
              <button type="button" className="secondary" onClick={reload}>Повторить</button>
            </div>
          )}
          {ready && (visibleTasks.length ? (
            <ul className="tasks" aria-label="Список задач">
              {visibleTasks.map((task) => (
                <li key={task.id} className={`task${task.completed ? ' completed' : ''}`} aria-busy={pending === task.id}>
                  <input type="checkbox" className="task-check" checked={task.completed} disabled={!!pending}
                    aria-label={`Статус задачи «${task.title}»`}
                    onChange={(event) => void updateTask(task.id, { completed: event.target.checked })} />
                  {editing?.id === task.id ? (
                    <form className="edit-form" onSubmit={saveEdit} onKeyDown={(event) => {
                      if (event.key === 'Escape' && !pending) setEditing(null);
                    }}>
                      <input autoFocus aria-label="Новое название задачи" value={editing.title} maxLength={MAX_TITLE_LENGTH}
                        onChange={(event) => setEditing({ id: task.id, title: event.target.value })} required readOnly={!!pending} />
                      <div className="edit-actions">
                        <button type="submit" className="primary" disabled={!!pending || !editing.title.trim()}>Сохранить</button>
                        <button type="button" className="secondary" disabled={!!pending} onClick={() => setEditing(null)}>Отмена</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <span className="task-title">{task.title}</span>
                      <div className="task-actions">
                        <button type="button" className="icon-button" disabled={!!pending}
                          aria-label={`Редактировать «${task.title}»`} title="Редактировать"
                          onClick={() => { setActionError(''); setEditing({ id: task.id, title: task.title }); }}>
                          <Icon name="edit" />
                        </button>
                        <button type="button" className="icon-button delete" disabled={!!pending}
                          aria-label={`Удалить «${task.title}»`} title="Удалить" onClick={() => void deleteTask(task.id)}>
                          <Icon name="delete" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty" role="status">
              <span className="empty-icon"><Icon name="list" /></span>
              <p>{emptyMessages[filter]}</p>
            </div>
          ))}
          {pending && pending !== 'add' && <p className="sr-only" role="status">Сохраняем изменения…</p>}
        </section>
      </main>
    </div>
  );
}
