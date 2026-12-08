
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('GET /api/schedules', () => {
    test('returns a successful JSON response', async () => {
        const response = await request(app).get('/api/schedules');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
    });

    test('returns all 14 schedules from the starter data', async () => {
        const response = await request(app).get('/api/schedules');

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(14);

        expect(response.body).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 1,
                    tripId: 'alpine-panorama',
                    departureTime: '08:30',
                    arrivalTime: '13:00',
                    status: true,
                }),
                expect.objectContaining({
                    id: 3,
                    tripId: 'coastal-breeze',
                    departureTime: '09:00',
                    arrivalTime: '14:00',
                    status: true,
                }),
            ])
        );
    });
});

describe('GET /api/schedules/:id', () => {
    test('returns a schedule by its ID', async () => {
        const response = await request(app).get('/api/schedules/1');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 1,
            tripId: 'alpine-panorama',
            departureTime: '08:30',
            arrivalTime: '13:00',
            daysOfWeek: [
                'monday',
                'tuesday',
                'wednesday',
                'thursday',
                'friday',
            ],
            status: true,
        });
    });

    test('returns 404 when the schedule does not exist', async () => {
        const response = await request(app).get('/api/schedules/99999');

        expect(response.status).toBe(404);
        expect(response.body).toHaveProperty('message', 'Schedule not found');
    });
});

describe('Trip and schedule relationships', () => {
    test('a known schedule references the correct trip', async () => {
        const response = await request(app).get('/api/schedules/1');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: 1,
            tripId: 'alpine-panorama',
        });
    });

    test('returns only schedules connected to the selected trip', async () => {
        const response = await request(app)
            .get('/api/trips/alpine-panorama/schedules');

        expect(response.status).toBe(200);
        expect(response.body).toBeInstanceOf(Array);
        expect(response.body.length).toBeGreaterThan(0);

        expect(response.body.every(
            (schedule) => schedule.tripId === 'alpine-panorama'
        )).toBe(true);

        expect(response.body.map((schedule) => schedule.id)).toEqual([1, 2]);
    });
});
