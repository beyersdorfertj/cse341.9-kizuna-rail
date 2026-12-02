import { describe, expect, test } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import { createUser } from '../src/models/users.js';
import Trip from '../src/models/schemas/trips.js';
import { getDb } from '../src/db/connect.js';

const validTrip = (overrides = {}) => ({
  id: 'test-trip',
  name: 'Test Rail Journey',
  description: 'A test journey',
  region: 'central',
  startStation: 'nagoya',
  endStation: 'toyama',
  duration: '3 hours',
  distance: 180,
  highlights: ['Mountain views'],
  bestSeason: 'autumn',
  operatingMonths: [9, 10, 11],
  imageUrl: 'https://example.com/trip.jpg',
  ...overrides
});

async function authenticatedAgent(role = 'admin') {
  const password = 'TestPassword123!';
  const username = `${role}-test-user`;
  const passwordHash = await bcrypt.hash(password, 12);

  await createUser({
    displayName: 'Test User',
    username,
    email: `${username}@example.com`,
    passwordHash,
    role
  });

  const agent = request.agent(app);
  const login = await agent
    .post('/login')
    .type('form')
    .send({ username, password });

  expect(login.status).toBe(302);
  return agent;
}

describe('Trips API write authorization', () => {
  test('rejects unauthenticated POST, PUT, and DELETE requests', async () => {
    const unauthenticated = request(app);

    expect((await unauthenticated.post('/api/trips').send(validTrip())).status).toBe(401);
    expect((await unauthenticated.put('/api/trips/alpine-panorama').send({ name: 'Updated' })).status).toBe(401);
    expect((await unauthenticated.delete('/api/trips/alpine-panorama')).status).toBe(401);
  });

  test('rejects regular users from POST, PUT, and DELETE requests', async () => {
    const user = await authenticatedAgent('user');

    expect((await user.post('/api/trips').send(validTrip())).status).toBe(403);
    expect((await user.put('/api/trips/alpine-panorama').send({ name: 'Updated' })).status).toBe(403);
    expect((await user.delete('/api/trips/alpine-panorama')).status).toBe(403);
  });
});

describe('POST /api/trips', () => {
  test('allows an admin to create a trip and persists it', async () => {
    const admin = await authenticatedAgent();
    const response = await admin.post('/api/trips').send(validTrip());

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject(validTrip());
    expect(await Trip.findOne({ id: 'test-trip' }).lean()).toMatchObject(validTrip());
  });

  test('returns 400 when required trip fields are missing', async () => {
    const admin = await authenticatedAgent();
    const response = await admin.post('/api/trips').send({
      id: 'incomplete-trip',
      name: 'Incomplete'
    });

    expect(response.status).toBe(400);
  });

  test('returns 409 when the trip ID already exists', async () => {
    const admin = await authenticatedAgent();
    const response = await admin.post('/api/trips').send(
      validTrip({ id: 'alpine-panorama' })
    );

    expect(response.status).toBe(409);
    expect(response.body).toHaveProperty('message');
  });
});

describe('PUT /api/trips/:id', () => {
  test('allows an admin to update a trip and persists the changes', async () => {
    const admin = await authenticatedAgent();
    const response = await admin
      .put('/api/trips/alpine-panorama')
      .send({ name: 'Updated Alpine Journey' });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Updated Alpine Journey');
    expect(await Trip.findOne({ id: 'alpine-panorama' }).lean())
      .toMatchObject({ name: 'Updated Alpine Journey' });
  });

  test('returns 400 when no editable fields are provided', async () => {
    const admin = await authenticatedAgent();
    const response = await admin
      .put('/api/trips/alpine-panorama')
      .send({ unknownField: 'ignored' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'No editable fields provided' });
  });

  test('returns 404 when the trip to update does not exist', async () => {
    const admin = await authenticatedAgent();
    const response = await admin
      .put('/api/trips/missing-trip')
      .send({ name: 'Updated' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
  });
});

describe('DELETE /api/trips/:id', () => {
  test('allows an admin to delete a trip and removes it from the database', async () => {
    const admin = await authenticatedAgent();
    await Trip.create(validTrip({ id: 'trip-to-delete' }));

    const response = await admin.delete('/api/trips/trip-to-delete');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: 'Trip deleted successfully' });
    expect(await Trip.findOne({ id: 'trip-to-delete' }).lean()).toBeNull();
  });

  test('returns 404 when the trip to delete does not exist', async () => {
    const admin = await authenticatedAgent();
    const response = await admin.delete('/api/trips/missing-trip');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
  });

  test('returns 409 and preserves a trip that has bookings', async () => {
    const admin = await authenticatedAgent();
    await Trip.create(validTrip({ id: 'booked-trip' }));
    await getDb().collection('bookings').insertOne({ tripId: 'booked-trip' });

    const response = await admin.delete('/api/trips/booked-trip');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      message: 'This trip cannot be deleted because it has existing bookings.'
    });
    expect(await Trip.findOne({ id: 'booked-trip' }).lean()).not.toBeNull();
  });
});
