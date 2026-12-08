
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/stations', () => {
    test('returns a successful JSON response', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
    });

    test('returns all 12 stations from the starter data', async () => {
        const response = await request(app).get('/api/stations');

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(12);
        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'nagoya',
                    name: 'Nagoya Station',
                    prefecture: 'Aichi',
                    region: 'central'
                })
            ])
        );
    });
});

describe('GET /api/stations/:id', () => {
    test('returns a station by its ID', async () => {
        const response = await request(app).get('/api/stations/nagoya');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'nagoya',
            name: 'Nagoya Station',
            prefecture: 'Aichi',
            region: 'central'
        });
    });

    test('looks up the correct station by id (not just the first one)', async () => {
        const response = await request(app).get('/api/stations/osaka');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'osaka',
            name: 'Osaka Station',
            prefecture: 'Osaka',
            region: 'kansai'
        });
    });

    test('returns the facilities as an array', async () => {
        const response = await request(app).get('/api/stations/nagoya');

        expect(response.status).toBe(200);
        expect(response.body.facilities).toBeInstanceOf(Array);
        expect(response.body.facilities).toContain('restaurant');
    });

    test('returns all expected response fields', async () => {
        const response = await request(app).get('/api/stations/nagoya');

        expect(response.status).toBe(200);
        for (const field of ['id', 'name', 'prefecture', 'region', 'facilities', 'description']) {
            expect(response.body).toHaveProperty(field);
        }
    });

    test('returns 404 when the station does not exist', async () => {
        const response = await request(app).get('/api/stations/unknown-station');

        expect(response.status).toBe(404);
        expect(response.body).toHaveProperty('message', 'Station not found');
    });
});
