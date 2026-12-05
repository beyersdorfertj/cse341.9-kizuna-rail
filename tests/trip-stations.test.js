import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

// GET /api/stations returns a plain array; normalize defensively.
const toList = (body) =>
    Array.isArray(body) ? body : (body.data ?? body.trips ?? body.stations ?? []);

// Seeded trips in src/db/seeds/trips.json.
const SEEDED_TRIP_COUNT = 6;

describe('Trip–station relationship', () => {
    test('GET /api/trips/alpine-panorama exposes its station references', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 'alpine-panorama',
            startStation: 'nagoya',
            endStation: 'toyama'
        });
    });

    test('each referenced station id resolves to the correct station record', async () => {
        const trip = await request(app).get('/api/trips/alpine-panorama');

        const start = await request(app).get(`/api/stations/${trip.body.startStation}`);
        const end = await request(app).get(`/api/stations/${trip.body.endStation}`);

        expect(start.status).toBe(200);
        expect(start.body).toMatchObject({
            id: 'nagoya',
            name: 'Nagoya Station',
            region: 'central'
        });

        expect(end.status).toBe(200);
        expect(end.body).toMatchObject({
            id: 'toyama',
            name: 'Toyama Station',
            region: 'central'
        });
    });

    test('every trip references stations that exist in the station set', async () => {
        const tripsResponse = await request(app).get('/api/trips');
        const stationsResponse = await request(app).get('/api/stations');

        expect(tripsResponse.status).toBe(200);
        expect(stationsResponse.status).toBe(200);

        const trips = tripsResponse.body.data;
        const { totalItems } = tripsResponse.body.pagination;
        const stationIds = new Set(toList(stationsResponse.body).map((s) => s.id));

        // Guarantee the integrity check covers every trip, not just the first page.
        expect(totalItems).toBe(SEEDED_TRIP_COUNT);
        expect(trips).toHaveLength(totalItems);

        for (const trip of trips) {
            expect(stationIds).toContain(trip.startStation);
            expect(stationIds).toContain(trip.endStation);
        }
    });

    test('GET /api/trips/unknown-trip returns 404', async () => {
        const response = await request(app).get('/api/trips/unknown-trip');

        expect(response.status).toBe(404);
        expect(response.body).toHaveProperty('message', 'Trip not found');
    });
});
