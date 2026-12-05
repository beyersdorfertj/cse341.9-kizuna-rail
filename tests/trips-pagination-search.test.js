import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/trips pagination', () => {
  test('returns the requested page and correct pagination metadata', async () => {
    const response = await request(app).get('/api/trips?page=2&limit=2');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.pagination).toMatchObject({
      page: 2,
      limit: 2,
      totalItems: 6,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true
    });
  });

  test('returns a partial final page when fewer trips remain than the limit', async () => {
    const response = await request(app).get('/api/trips?page=2&limit=4');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.pagination).toMatchObject({
      page: 2,
      limit: 4,
      totalItems: 6,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true
    });
  });
});

describe('GET /api/trips filters', () => {
  test('filters trips by region', async () => {
    const response = await request(app).get('/api/trips?region=central');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.data.every((trip) => trip.region === 'central')).toBe(true);
    expect(response.body.pagination.totalItems).toBe(2);
  });

  test('filters trips by best season', async () => {
    const response = await request(app).get('/api/trips?season=autumn');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(3);
    expect(response.body.data.every((trip) => trip.bestSeason === 'autumn')).toBe(true);
    expect(response.body.pagination.totalItems).toBe(3);
  });

  test('combines region and season filters', async () => {
    const response = await request(app).get('/api/trips?region=central&season=autumn');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.data.every(
      (trip) => trip.region === 'central' && trip.bestSeason === 'autumn'
    )).toBe(true);
    expect(response.body.pagination.totalItems).toBe(2);
  });
});

describe('GET /api/trips keyword search', () => {
  test('finds trips by name without case sensitivity', async () => {
    const response = await request(app).get('/api/trips?q=PANORAMA');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe('alpine-panorama');
    expect(response.body.pagination.totalItems).toBe(1);
  });

  test('finds trips by description or highlights', async () => {
    const descriptionResponse = await request(app).get('/api/trips?q=Japanese+Alps');
    const highlightResponse = await request(app).get('/api/trips?q=Kurobe+Gorge');

    expect(descriptionResponse.status).toBe(200);
    expect(descriptionResponse.body.data.map((trip) => trip.id)).toContain('alpine-panorama');

    expect(highlightResponse.status).toBe(200);
    expect(highlightResponse.body.data.map((trip) => trip.id)).toContain('gorge-explorer');
  });

  test('combines keyword search with region and season filters', async () => {
    const response = await request(app).get(
      '/api/trips?q=Panorama&region=central&season=autumn'
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe('alpine-panorama');
    expect(response.body.pagination.totalItems).toBe(1);
  });

  test('returns an empty result and correct metadata when no trips match', async () => {
    const response = await request(app).get('/api/trips?q=no-such-scenic-trip');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false
    });
  });
});
