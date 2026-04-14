// Unit tests for the taskService module.
// These exercise the service layer directly (no HTTP) so we can catch
// logic bugs independently of the route / validation layer.

const taskService = require('../src/services/taskService');

beforeEach(() => {
  taskService._reset();
});

const sampleTask = (overrides = {}) => ({
  title: 'Write tests',
  description: 'cover the service layer',
  status: 'todo',
  priority: 'medium',
  dueDate: null,
  ...overrides,
});

describe('taskService.create', () => {
  test('creates a task with defaults and generated id / createdAt', () => {
    const task = taskService.create({ title: 'Hello' });

    expect(task.id).toEqual(expect.any(String));
    expect(task.title).toBe('Hello');
    expect(task.description).toBe('');
    expect(task.status).toBe('todo');
    expect(task.priority).toBe('medium');
    expect(task.dueDate).toBeNull();
    expect(task.completedAt).toBeNull();
    expect(task.createdAt).toEqual(expect.any(String));
  });

  test('respects provided fields', () => {
    const task = taskService.create(
      sampleTask({ status: 'in_progress', priority: 'high' }),
    );
    expect(task.status).toBe('in_progress');
    expect(task.priority).toBe('high');
  });
});

describe('taskService.getAll / findById', () => {
  test('returns empty list initially', () => {
    expect(taskService.getAll()).toEqual([]);
  });

  test('returns all created tasks and finds by id', () => {
    const a = taskService.create(sampleTask({ title: 'A' }));
    const b = taskService.create(sampleTask({ title: 'B' }));
    expect(taskService.getAll()).toHaveLength(2);
    expect(taskService.findById(a.id).title).toBe('A');
    expect(taskService.findById(b.id).title).toBe('B');
    expect(taskService.findById('nope')).toBeUndefined();
  });
});

describe('taskService.getByStatus', () => {
  beforeEach(() => {
    taskService.create(sampleTask({ title: 'A', status: 'todo' }));
    taskService.create(sampleTask({ title: 'B', status: 'done' }));
    taskService.create(sampleTask({ title: 'C', status: 'in_progress' }));
  });

  test('filters by exact status', () => {
    const done = taskService.getByStatus('done');
    expect(done).toHaveLength(1);
    expect(done[0].title).toBe('B');
  });

  // Edge case — this FAILS against the buggy `.includes()` filter which
  // treats the query as a substring. Tracked in BUGS.md (#1).
  test.failing('does not substring-match status values', () => {
    // "do" is a substring of both "todo" and "done"
    const result = taskService.getByStatus('do');
    expect(result).toEqual([]);
  });
});

describe('taskService.getPaginated', () => {
  beforeEach(() => {
    for (let i = 1; i <= 25; i++) {
      taskService.create(sampleTask({ title: `Task ${i}` }));
    }
  });

  test('returns the first page (pages are 1-indexed)', () => {
    const page1 = taskService.getPaginated(1, 10);
    expect(page1).toHaveLength(10);
    expect(page1[0].title).toBe('Task 1');
    expect(page1[9].title).toBe('Task 10');
  });

  test('returns the correct slice for page 2', () => {
    const page2 = taskService.getPaginated(2, 10);
    expect(page2).toHaveLength(10);
    expect(page2[0].title).toBe('Task 11');
  });

  test('last page returns remaining items only', () => {
    const page3 = taskService.getPaginated(3, 10);
    expect(page3).toHaveLength(5);
    expect(page3[0].title).toBe('Task 21');
  });
});

describe('taskService.update / remove', () => {
  test('update merges fields and returns the updated task', () => {
    const t = taskService.create(sampleTask());
    const updated = taskService.update(t.id, { title: 'Renamed' });
    expect(updated.title).toBe('Renamed');
    expect(updated.id).toBe(t.id);
    // unchanged fields preserved
    expect(updated.description).toBe(t.description);
  });

  test('update returns null for unknown id', () => {
    expect(taskService.update('missing', { title: 'x' })).toBeNull();
  });

  test('remove deletes and returns true, false if missing', () => {
    const t = taskService.create(sampleTask());
    expect(taskService.remove(t.id)).toBe(true);
    expect(taskService.getAll()).toHaveLength(0);
    expect(taskService.remove(t.id)).toBe(false);
  });
});

describe('taskService.completeTask', () => {
  test('marks a task done and sets completedAt', () => {
    const t = taskService.create(sampleTask({ status: 'todo' }));
    const done = taskService.completeTask(t.id);
    expect(done.status).toBe('done');
    expect(done.completedAt).toEqual(expect.any(String));
  });

  // Edge case — buggy implementation resets priority to 'medium'.
  // Tracked in BUGS.md (#3).
  test.failing('preserves priority when completing', () => {
    const t = taskService.create(sampleTask({ priority: 'high' }));
    const done = taskService.completeTask(t.id);
    expect(done.priority).toBe('high');
  });

  test('returns null for unknown id', () => {
    expect(taskService.completeTask('missing')).toBeNull();
  });
});

describe('taskService.getStats', () => {
  test('counts by status and overdue', () => {
    const past = new Date(Date.now() - 86400000).toISOString();
    const future = new Date(Date.now() + 86400000).toISOString();

    taskService.create(sampleTask({ status: 'todo', dueDate: past }));
    taskService.create(sampleTask({ status: 'in_progress', dueDate: future }));
    taskService.create(sampleTask({ status: 'done', dueDate: past }));

    const stats = taskService.getStats();
    expect(stats.todo).toBe(1);
    expect(stats.in_progress).toBe(1);
    expect(stats.done).toBe(1);
    // only the non-done past-due task should count as overdue
    expect(stats.overdue).toBe(1);
  });
});

describe('taskService.assignTask', () => {
  test('sets an assignee on an existing task', () => {
    const t = taskService.create(sampleTask());
    const updated = taskService.assignTask(t.id, 'Alice');
    expect(updated.assignee).toBe('Alice');
  });

  test('returns null for unknown id', () => {
    expect(taskService.assignTask('missing', 'Alice')).toBeNull();
  });
});
