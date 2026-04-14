// Integration tests for the /tasks routes using Supertest.
// These cover happy paths + key edge cases for each endpoint, and the
// new PATCH /tasks/:id/assign feature.

const request = require('supertest');
const app = require('../src/app');
const taskService = require('../src/services/taskService');

beforeEach(() => {
  taskService._reset();
});

const createTask = (overrides = {}) =>
  request(app)
    .post('/tasks')
    .send({ title: 'Sample', ...overrides });

describe('POST /tasks', () => {
  test('creates a task with 201', async () => {
    const res = await createTask({ title: 'Buy milk', priority: 'high' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'Buy milk',
      priority: 'high',
      status: 'todo',
    });
    expect(res.body.id).toEqual(expect.any(String));
  });

  test('rejects missing title with 400', async () => {
    const res = await request(app).post('/tasks').send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/title/);
  });

  test('rejects invalid status with 400', async () => {
    const res = await createTask({ status: 'bogus' });
    expect(res.status).toBe(400);
  });

  test('rejects invalid dueDate with 400', async () => {
    const res = await createTask({ dueDate: 'not-a-date' });
    expect(res.status).toBe(400);
  });
});

describe('GET /tasks', () => {
  test('returns empty array initially', async () => {
    const res = await request(app).get('/tasks');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('returns all created tasks', async () => {
    await createTask({ title: 'A' });
    await createTask({ title: 'B' });
    const res = await request(app).get('/tasks');
    expect(res.body).toHaveLength(2);
  });

  test('filters by status', async () => {
    await createTask({ title: 'A', status: 'todo' });
    await createTask({ title: 'B', status: 'done' });
    const res = await request(app).get('/tasks?status=done');
    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('B');
  });

  test('paginates results (page 1)', async () => {
    for (let i = 1; i <= 15; i++) await createTask({ title: `T${i}` });
    const res = await request(app).get('/tasks?page=1&limit=10');
    expect(res.body).toHaveLength(10);
    expect(res.body[0].title).toBe('T1');
  });

  test('paginates results (page 2)', async () => {
    for (let i = 1; i <= 15; i++) await createTask({ title: `T${i}` });
    const res = await request(app).get('/tasks?page=2&limit=10');
    expect(res.body).toHaveLength(5);
    expect(res.body[0].title).toBe('T11');
  });
});

describe('PUT /tasks/:id', () => {
  test('updates a task', async () => {
    const { body: created } = await createTask({ title: 'Old' });
    const res = await request(app)
      .put(`/tasks/${created.id}`)
      .send({ title: 'New' });
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('New');
  });

  test('returns 404 when not found', async () => {
    const res = await request(app).put('/tasks/missing').send({ title: 'x' });
    expect(res.status).toBe(404);
  });

  test('rejects empty title with 400', async () => {
    const { body: created } = await createTask();
    const res = await request(app)
      .put(`/tasks/${created.id}`)
      .send({ title: '   ' });
    expect(res.status).toBe(400);
  });
});

describe('DELETE /tasks/:id', () => {
  test('deletes a task and returns 204', async () => {
    const { body: created } = await createTask();
    const res = await request(app).delete(`/tasks/${created.id}`);
    expect(res.status).toBe(204);

    const list = await request(app).get('/tasks');
    expect(list.body).toHaveLength(0);
  });

  test('returns 404 when not found', async () => {
    const res = await request(app).delete('/tasks/missing');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /tasks/:id/complete', () => {
  test('marks a task as done', async () => {
    const { body: created } = await createTask({ status: 'todo' });
    const res = await request(app).patch(`/tasks/${created.id}/complete`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('done');
    expect(res.body.completedAt).toEqual(expect.any(String));
  });

  test('returns 404 when not found', async () => {
    const res = await request(app).patch('/tasks/missing/complete');
    expect(res.status).toBe(404);
  });
});

describe('GET /tasks/stats', () => {
  test('returns counts and overdue', async () => {
    await createTask({ title: 'a', status: 'todo' });
    await createTask({ title: 'b', status: 'in_progress' });
    await createTask({ title: 'c', status: 'done' });

    const res = await request(app).get('/tasks/stats');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      todo: 1,
      in_progress: 1,
      done: 1,
      overdue: 0,
    });
  });
});

describe('PATCH /tasks/:id/assign (new feature)', () => {
  test('assigns a name to a task', async () => {
    const { body: created } = await createTask();
    const res = await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: 'Alice' });
    expect(res.status).toBe(200);
    expect(res.body.assignee).toBe('Alice');
    expect(res.body.id).toBe(created.id);
  });

  test('trims whitespace', async () => {
    const { body: created } = await createTask();
    const res = await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: '  Bob  ' });
    expect(res.body.assignee).toBe('Bob');
  });

  test('allows reassignment (overwrites existing assignee)', async () => {
    const { body: created } = await createTask();
    await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: 'Alice' });
    const res = await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: 'Bob' });
    expect(res.status).toBe(200);
    expect(res.body.assignee).toBe('Bob');
  });

  test('rejects empty string with 400', async () => {
    const { body: created } = await createTask();
    const res = await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: '' });
    expect(res.status).toBe(400);
  });

  test('rejects whitespace-only with 400', async () => {
    const { body: created } = await createTask();
    const res = await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: '   ' });
    expect(res.status).toBe(400);
  });

  test('rejects non-string assignee with 400', async () => {
    const { body: created } = await createTask();
    const res = await request(app)
      .patch(`/tasks/${created.id}/assign`)
      .send({ assignee: 42 });
    expect(res.status).toBe(400);
  });

  test('returns 404 when task does not exist', async () => {
    const res = await request(app)
      .patch('/tasks/does-not-exist/assign')
      .send({ assignee: 'Alice' });
    expect(res.status).toBe(404);
  });
});
