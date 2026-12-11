import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/trips', () => {
  test('returns a successful JSON response with trips and pagination metadata', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body).toHaveProperty('pagination');
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 10,
      totalItems: 6,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false
    });
  });

  test('returns the seeded trips with their expected fields', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(6);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'alpine-panorama',
          name: 'Alpine Panorama Express',
          region: 'central',
          startStation: 'nagoya',
          endStation: 'toyama',
          distance: 180,
          bestSeason: 'autumn'
        })
      ])
    );
  });
});

describe('GET /api/trips/:id', () => {
  test('returns a specific trip by its ID', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toMatchObject({
      id: 'alpine-panorama',
      name: 'Alpine Panorama Express',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      distance: 180,
      bestSeason: 'autumn'
    });
  });

  test('returns 404 when the requested trip does not exist', async () => {
    const response = await request(app).get('/api/trips/nonexistent-trip');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      message: 'Trip not found'
    });
  });
});
