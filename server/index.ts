import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import { matchesStatus, MAX_TITLE_LENGTH, type Task } from '../shared/tasks.js';
import { TaskStore } from './task-store.js';

const app = express();
const api = express.Router();
const store = new TaskStore(resolve(process.env.TASKS_FILE || 'data/tasks.json'));

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function readBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Ожидается JSON-объект.');
  }
  return value as Record<string, unknown>;
}

function readTitle(value: unknown): string {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > MAX_TITLE_LENGTH) {
    throw new HttpError(400, `Введите название длиной от 1 до ${MAX_TITLE_LENGTH} символов.`);
  }
  return title;
}

function findTaskIndex(tasks: Task[], id: string): number {
  const index = tasks.findIndex((task) => task.id === id);
  if (index === -1) throw new HttpError(404, 'Задача не найдена.');
  return index;
}

api.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});
api.use(express.json({ limit: '8kb' }));

api.get('/tasks', async (request, response) => {
  const status = request.query.status ?? 'all';
  if (status !== 'all' && status !== 'active' && status !== 'completed') {
    throw new HttpError(400, 'Неизвестный статус задачи.');
  }
  const tasks = await store.list();
  response.json(tasks.filter((task) => matchesStatus(task, status)));
});

api.post('/tasks', async (request, response) => {
  const title = readTitle(readBody(request.body).title);
  const task: Task = { id: randomUUID(), title, completed: false };
  await store.change((tasks) => tasks.unshift(task));
  response.status(201).location(`/api/tasks/${task.id}`).json(task);
});

api.patch('/tasks/:id', async (request, response) => {
  const { title, completed } = readBody(request.body);
  if (title === undefined && completed === undefined) {
    throw new HttpError(400, 'Укажите новое название или статус задачи.');
  }
  const fields: Partial<Pick<Task, 'title' | 'completed'>> = {};
  if (title !== undefined) fields.title = readTitle(title);
  if (completed !== undefined) {
    if (typeof completed !== 'boolean') throw new HttpError(400, 'Поле completed должно быть логическим.');
    fields.completed = completed;
  }

  const task = await store.change((tasks) => {
    const index = findTaskIndex(tasks, request.params.id);
    tasks[index] = { ...tasks[index], ...fields };
    return tasks[index];
  });
  response.json(task);
});

api.delete('/tasks/:id', async (request, response) => {
  await store.change((tasks) => tasks.splice(findTaskIndex(tasks, request.params.id), 1));
  response.status(204).end();
});

api.use((_request, _response, next) => {
  next(new HttpError(404, 'Маршрут API не найден.'));
});

const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ message: error.message });
  } else if (error.type === 'entity.parse.failed') {
    response.status(400).json({ message: 'Некорректный JSON.' });
  } else if (error.type === 'entity.too.large') {
    response.status(413).json({ message: 'Запрос слишком большой.' });
  } else {
    console.error(error);
    response.status(500).json({ message: 'Ошибка сервера. Попробуйте ещё раз.' });
  }
};

app.disable('x-powered-by');
app.use('/api', api, handleError);
app.use(express.static(resolve('dist')));

const port = Number(process.env.PORT ?? 3001);
app.listen(port, process.env.HOST || '127.0.0.1', () => {
  console.log(`To Do List: http://${process.env.HOST || '127.0.0.1'}:${port}`);
});
