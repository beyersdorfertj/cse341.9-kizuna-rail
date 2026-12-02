import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { ObjectId } from 'mongodb';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import User from '../src/models/schemas/users.js';

const PASSWORD = 'Password123!';
let passwordHash;

// Fixed ids and dates so tests can assert exact records and sort order.
const ADMIN = {
  _id: new ObjectId(),
  displayName: 'Aiko Tanaka',
  username: 'aiko',
  email: 'aiko@example.com',
  role: 'admin',
  createdAt: new Date('2026-01-15T09:00:00Z')
};
const HANA = {
  _id: new ObjectId(),
  displayName: 'Hana Suzuki',
  username: 'hana',
  email: 'hana@example.com',
  role: 'user',
  createdAt: new Date('2026-03-10T09:00:00Z')
};
// Created late on the last day of the date-range tests to check createdBefore includes the whole day.
const KENJI = {
  _id: new ObjectId(),
  displayName: 'Kenji Sato',
  username: 'kenji',
  email: 'kenji@example.com',
  role: 'user',
  createdAt: new Date('2026-06-30T15:00:00Z')
};

const users = () => getDb().collection('users');

const insertUsers = (list) =>
  users().insertMany(list.map((user) => ({ ...user, passwordHash, updatedAt: user.createdAt })));

const loginAs = async (username) => {
  const agent = request.agent(app);
  const response = await agent.post('/login').type('form').send({ username, password: PASSWORD });
  expect(response.status).toBe(302);
  return agent;
};

// No password hash (or anything that looks like a bcrypt hash) may leave the API.
const expectNoPrivateData = (body) => {
  const json = JSON.stringify(body);
  expect(json).not.toContain('passwordHash');
  expect(json).not.toContain('password');
  expect(json).not.toContain(passwordHash);
  expect(json).not.toMatch(/\$2[aby]\$/);
};

beforeAll(async () => {
  // Low cost factor keeps tests fast; bcrypt.compare works with any cost.
  passwordHash = await bcrypt.hash(PASSWORD, 4);
});

beforeEach(async () => {
  await insertUsers([ADMIN, HANA, KENJI]);
});

describe('GET /api/users', () => {
  test('requires a signed-in user', async () => {
    const response = await request(app).get('/api/users');

    expect(response.status).toBe(401);
  });

  test('returns every user with pagination metadata for an admin', async () => {
    const agent = await loginAs('aiko');
    const response = await agent.get('/api/users');

    expect(response.status).toBe(200);
    expect(response.body.data.map((user) => user.username)).toEqual(['aiko', 'hana', 'kenji']);
    expect(response.body.query).toEqual({});
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 3,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false
    });
  });

  test('returns only their own account for a standard user', async () => {
    const agent = await loginAs('hana');
    const response = await agent.get('/api/users');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      _id: HANA._id.toString(),
      username: 'hana',
      email: 'hana@example.com',
      role: 'user'
    });
  });

  test('never exposes password hashes', async () => {
    for (const username of ['aiko', 'hana']) {
      const agent = await loginAs(username);
      const response = await agent.get('/api/users');

      expect(response.status).toBe(200);
      expectNoPrivateData(response.body);
    }
  });
});

describe('GET /api/users/:id', () => {
  test('requires a signed-in user', async () => {
    const response = await request(app).get(`/api/users/${HANA._id}`);

    expect(response.status).toBe(401);
  });

  test('lets an admin read any user', async () => {
    const agent = await loginAs('aiko');
    const response = await agent.get(`/api/users/${HANA._id}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      _id: HANA._id.toString(),
      displayName: 'Hana Suzuki',
      username: 'hana',
      email: 'hana@example.com',
      role: 'user'
    });
    expectNoPrivateData(response.body);
  });

  test('lets a standard user read their own account', async () => {
    const agent = await loginAs('hana');
    const response = await agent.get(`/api/users/${HANA._id}`);

    expect(response.status).toBe(200);
    expect(response.body.username).toBe('hana');
    expectNoPrivateData(response.body);
  });

  test('forbids a standard user from reading another user', async () => {
    const agent = await loginAs('hana');
    const response = await agent.get(`/api/users/${KENJI._id}`);

    expect(response.status).toBe(403);
    expect(response.body).not.toHaveProperty('email');
  });

  test('returns 400 for an invalid id and 404 for a missing user', async () => {
    const agent = await loginAs('aiko');

    const invalid = await agent.get('/api/users/not-an-id');
    expect(invalid.status).toBe(400);

    const missing = await agent.get(`/api/users/${new ObjectId()}`);
    expect(missing.status).toBe(404);
  });
});

describe('POST /register', () => {
  const newUser = {
    displayName: 'Yuki Mori',
    username: 'yuki',
    email: 'yuki@example.com',
    password: 'SecretPass1!'
  };

  test('creates a standard user with a hashed password', async () => {
    const response = await request(app).post('/register').type('form').send(newUser);

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');

    const record = await users().findOne({ username: 'yuki' });
    expect(record).toMatchObject({ displayName: 'Yuki Mori', email: 'yuki@example.com', role: 'user' });
    expect(record.passwordHash).not.toBe(newUser.password);
    expect(await bcrypt.compare(newUser.password, record.passwordHash)).toBe(true);
  });

  test('ignores a role sent by the client', async () => {
    await request(app).post('/register').type('form').send({ ...newUser, role: 'admin' });

    const record = await users().findOne({ username: 'yuki' });
    expect(record.role).toBe('user');
  });

  test('rejects missing fields without creating a record', async () => {
    const response = await request(app).post('/register').type('form').send({ ...newUser, password: '' });

    expect(response.status).toBe(400);
    expect(await users().findOne({ username: 'yuki' })).toBeNull();
  });

  test('rejects a duplicate username or email', async () => {
    // dropDatabase between tests also drops indexes, so rebuild the unique ones.
    await User.createIndexes();

    const response = await request(app)
      .post('/register')
      .type('form')
      .send({ ...newUser, username: 'hana' });

    expect(response.status).toBe(409);
    expect(await users().countDocuments({ username: 'hana' })).toBe(1);
  });
});

describe('PUT /api/users/:id', () => {
  test('requires a signed-in user', async () => {
    const response = await request(app).put(`/api/users/${HANA._id}`).send({ displayName: 'Nope' });

    expect(response.status).toBe(401);
    expect((await users().findOne({ _id: HANA._id })).displayName).toBe('Hana Suzuki');
  });

  test('lets a standard user update their own account', async () => {
    const agent = await loginAs('hana');
    const response = await agent.put(`/api/users/${HANA._id}`).send({ displayName: 'Hana S.' });

    expect(response.status).toBe(200);
    expect(response.body.displayName).toBe('Hana S.');
    expectNoPrivateData(response.body);
    expect((await users().findOne({ _id: HANA._id })).displayName).toBe('Hana S.');
  });

  test('forbids a standard user from updating another user', async () => {
    const agent = await loginAs('hana');
    const response = await agent.put(`/api/users/${KENJI._id}`).send({ displayName: 'Hacked' });

    expect(response.status).toBe(403);
    expect((await users().findOne({ _id: KENJI._id })).displayName).toBe('Kenji Sato');
  });

  test('forbids a standard user from changing their own role', async () => {
    const agent = await loginAs('hana');
    const response = await agent.put(`/api/users/${HANA._id}`).send({ role: 'admin' });

    expect(response.status).toBe(403);
    expect((await users().findOne({ _id: HANA._id })).role).toBe('user');
  });

  test('lets an admin update another user, including their role', async () => {
    const agent = await loginAs('aiko');
    const response = await agent
      .put(`/api/users/${KENJI._id}`)
      .send({ email: 'kenji.sato@example.com', role: 'admin' });

    expect(response.status).toBe(200);
    const record = await users().findOne({ _id: KENJI._id });
    expect(record).toMatchObject({ email: 'kenji.sato@example.com', role: 'admin' });
  });

  test('rejects an unknown role and invalid field values', async () => {
    const agent = await loginAs('aiko');

    const badRole = await agent.put(`/api/users/${KENJI._id}`).send({ role: 'superuser' });
    expect(badRole.status).toBe(400);

    const blankName = await agent.put(`/api/users/${KENJI._id}`).send({ displayName: '   ' });
    expect(blankName.status).toBe(400);

    expect(await users().findOne({ _id: KENJI._id })).toMatchObject({ role: 'user', displayName: 'Kenji Sato' });
  });

  test('cannot be used to change a password hash', async () => {
    const agent = await loginAs('hana');
    const response = await agent.put(`/api/users/${HANA._id}`).send({ passwordHash: 'replaced' });

    expect(response.status).toBe(400);
    expect((await users().findOne({ _id: HANA._id })).passwordHash).toBe(passwordHash);
  });
});

describe('DELETE /api/users/:id', () => {
  test('requires a signed-in user', async () => {
    const response = await request(app).delete(`/api/users/${HANA._id}`);

    expect(response.status).toBe(401);
    expect(await users().findOne({ _id: HANA._id })).not.toBeNull();
  });

  test('lets an admin delete another user', async () => {
    const agent = await loginAs('aiko');
    const response = await agent.delete(`/api/users/${KENJI._id}`);

    expect(response.status).toBe(204);
    expect(await users().findOne({ _id: KENJI._id })).toBeNull();
  });

  test('forbids a standard user from deleting another user', async () => {
    const agent = await loginAs('hana');
    const response = await agent.delete(`/api/users/${KENJI._id}`);

    expect(response.status).toBe(403);
    expect(await users().findOne({ _id: KENJI._id })).not.toBeNull();
  });

  test('lets a standard user delete their own account and ends their session', async () => {
    const agent = await loginAs('hana');
    const response = await agent.delete(`/api/users/${HANA._id}`);

    expect(response.status).toBe(204);
    expect(await users().findOne({ _id: HANA._id })).toBeNull();
    expect((await agent.get('/api/users')).status).toBe(401);
  });

  test('returns 404 for a user that does not exist', async () => {
    const agent = await loginAs('aiko');
    const response = await agent.delete(`/api/users/${new ObjectId()}`);

    expect(response.status).toBe(404);
  });
});

describe('GET /api/users pagination, filtering and search', () => {
  // 10 extra users created in 2025, so 13 users in total (1 admin, 12 standard).
  const passengers = Array.from({ length: 10 }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    return {
      _id: new ObjectId(),
      displayName: `Passenger ${number}`,
      username: `passenger${number}`,
      email: `passenger${number}@example.com`,
      role: 'user',
      createdAt: new Date(`2025-${number}-01T09:00:00Z`)
    };
  });

  let admin;

  beforeEach(async () => {
    await insertUsers(passengers);
    admin = await loginAs('aiko');
  });

  const names = (response) => response.body.data.map((user) => user.displayName);

  test('returns the first 10 users sorted by displayName by default', async () => {
    const response = await admin.get('/api/users');

    expect(response.status).toBe(200);
    expect(names(response)).toEqual([
      'Aiko Tanaka',
      'Hana Suzuki',
      'Kenji Sato',
      ...passengers.slice(0, 7).map((user) => user.displayName)
    ]);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 13,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false
    });
    expectNoPrivateData(response.body);
  });

  test('reports correct metadata on the first, middle and last pages', async () => {
    const first = await admin.get('/api/users?limit=5&page=1');
    const middle = await admin.get('/api/users?limit=5&page=2');
    const last = await admin.get('/api/users?limit=5&page=3');

    expect(first.body.pagination).toMatchObject({ totalPages: 3, hasNextPage: true, hasPreviousPage: false });
    expect(middle.body.pagination).toMatchObject({ totalPages: 3, hasNextPage: true, hasPreviousPage: true });
    expect(last.body.pagination).toMatchObject({ totalPages: 3, hasNextPage: false, hasPreviousPage: true });
    expect(last.body.data).toHaveLength(3);
  });

  test('returns different users on different pages', async () => {
    const page1 = await admin.get('/api/users?page=1&limit=2');
    const page2 = await admin.get('/api/users?page=2&limit=2');

    expect(page1.body.data).toHaveLength(2);
    expect(page2.body.data).toHaveLength(2);
    expect(page1.body.pagination).toMatchObject({ totalItems: 13, totalPages: 7 });
    const page1Ids = page1.body.data.map((user) => user._id);
    expect(page2.body.data.every((user) => !page1Ids.includes(user._id))).toBe(true);
  });

  test('sorts by createdAt descending, newest first', async () => {
    const response = await admin.get('/api/users?sort=createdAt&order=desc&limit=4');

    expect(names(response)).toEqual(['Kenji Sato', 'Hana Suzuki', 'Aiko Tanaka', 'Passenger 10']);
  });

  test('filters by role', async () => {
    const admins = await admin.get('/api/users?role=admin');
    expect(names(admins)).toEqual(['Aiko Tanaka']);
    expect(admins.body.query).toEqual({ role: 'admin' });
    expect(admins.body.pagination.totalItems).toBe(1);

    const standard = await admin.get('/api/users?role=user');
    expect(standard.body.pagination.totalItems).toBe(12);
    expect(standard.body.data.every((user) => user.role === 'user')).toBe(true);
  });

  test('searches display names case-insensitively', async () => {
    const response = await admin.get('/api/users?q=SUZUKI');

    expect(names(response)).toEqual(['Hana Suzuki']);
    expect(response.body.query).toEqual({ q: 'SUZUKI' });
  });

  test('searches email addresses', async () => {
    const response = await admin.get('/api/users?q=kenji@');

    expect(names(response)).toEqual(['Kenji Sato']);
  });

  test('treats search text literally, not as a regex', async () => {
    const response = await admin.get(`/api/users?q=${encodeURIComponent('.*')}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  test('combines search, role filter and pagination with matching totals', async () => {
    const response = await admin.get('/api/users?q=example.com&role=user&limit=5&page=3');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.query).toEqual({ q: 'example.com', role: 'user' });
    expect(response.body.pagination).toEqual({
      page: 3,
      limit: 5,
      totalItems: 12,
      totalPages: 3,
      hasNextPage: false,
      hasPreviousPage: true
    });
  });

  test('filters by creation date range, including the whole end day', async () => {
    const after = await admin.get('/api/users?createdAfter=2026-01-01');
    expect(names(after)).toEqual(['Aiko Tanaka', 'Hana Suzuki', 'Kenji Sato']);

    const range = await admin.get('/api/users?createdAfter=2026-02-01&createdBefore=2026-06-30');
    expect(names(range)).toEqual(['Hana Suzuki', 'Kenji Sato']);
    expect(range.body.query).toEqual({ createdAfter: '2026-02-01', createdBefore: '2026-06-30' });
  });

  test('returns 200 with an empty list when nothing matches', async () => {
    const response = await admin.get('/api/users?q=nobody-here');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false
    });
  });

  test.each([
    ['page=0', 'page'],
    ['limit=100', 'limit'],
    ['sort=password', 'sort'],
    ['order=up', 'order'],
    ['role=superuser', 'role'],
    ['createdAfter=notadate', 'createdAfter'],
    [`q=${'a'.repeat(101)}`, 'q']
  ])('returns 400 for %s', async (queryString, field) => {
    const response = await admin.get(`/api/users?${queryString}`);

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual([expect.objectContaining({ field })]);
  });
});
