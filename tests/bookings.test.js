import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import Booking from '../src/models/schemas/bookings.js';
import User from '../src/models/schemas/users.js';

const TEST_PASSWORD = 'test-password';

async function registerTestUser({ displayName, username, email, role = 'user' }) {
    const response = await request(app)
        .post('/register')
        .type('form')
        .send({ displayName, username, email, password: TEST_PASSWORD })
        .redirects(0);

    expect(response.status).toBe(302);

    if (role === 'admin') {
        await User.updateOne({ username }, { $set: { role: 'admin' } });
    }
}

describe('GET /api/bookings', () => {
    beforeEach(async () => {
        await registerTestUser({
            displayName: 'Test Admin',
            username: 'test-admin',
            email: 'admin@example.com',
            role: 'admin',
        });
        await registerTestUser({
            displayName: 'Test User',
            username: 'test-user',
            email: 'passenger@example.com',
        });

        await Booking.create([
            {
                id: 'booking-for-user',
                scheduleId: 1,
                tripId: 'alpine-panorama',
                ticketClass: 'standard',
                selectedDay: 'monday',
                passengers: [{
                    firstName: 'Test',
                    lastName: 'Passenger',
                    email: 'passenger@example.com',
                    phone: '555-0100',
                }],
            },
            {
                id: 'booking-for-other-passenger',
                scheduleId: 1,
                tripId: 'alpine-panorama',
                ticketClass: 'standard',
                selectedDay: 'monday',
                passengers: [{
                    firstName: 'Other',
                    lastName: 'Passenger',
                    email: 'other@example.com',
                    phone: '555-0101',
                }],
            },
        ]);
    });

    test('returns all bookings to admins and only passenger bookings to standard users', async () => {
        const adminAgent = request.agent(app);
        const adminLogin = await adminAgent
            .post('/login')
            .type('form')
            .send({ username: 'test-admin', password: TEST_PASSWORD })
            .redirects(0);

        expect(adminLogin.status).toBe(302);

        const adminResponse = await adminAgent.get('/api/bookings');

        expect(adminResponse.status).toBe(200);
        expect(adminResponse.body.map((booking) => booking.id).sort()).toEqual([
            'booking-for-other-passenger',
            'booking-for-user',
        ]);

        const userAgent = request.agent(app);
        const userLogin = await userAgent
            .post('/login')
            .type('form')
            .send({ username: 'test-user', password: TEST_PASSWORD })
            .redirects(0);

        expect(userLogin.status).toBe(302);

        const userResponse = await userAgent.get('/api/bookings');

        expect(userResponse.status).toBe(200);
        expect(userResponse.body.map((booking) => booking.id)).toEqual([
            'booking-for-user',
        ]);
    });
});

describe('GET /api/bookings/:id', () => {
    test('allows admins and passengers to view a booking and rejects other requests', async () => {
        await registerTestUser({
            displayName: 'Test Admin',
            username: 'booking-read-admin',
            email: 'booking-read-admin@example.com',
            role: 'admin',
        });
        await registerTestUser({
            displayName: 'Test User',
            username: 'booking-read-user',
            email: 'booking-read-user@example.com',
        });

        await Booking.create([
            {
                id: 'booking-owned-by-user',
                scheduleId: 1,
                tripId: 'alpine-panorama',
                ticketClass: 'standard',
                selectedDay: 'monday',
                passengers: [{
                    firstName: 'Test',
                    lastName: 'User',
                    email: 'booking-read-user@example.com',
                    phone: '555-0200',
                }],
            },
            {
                id: 'booking-owned-by-someone-else',
                scheduleId: 1,
                tripId: 'alpine-panorama',
                ticketClass: 'standard',
                selectedDay: 'monday',
                passengers: [{
                    firstName: 'Other',
                    lastName: 'Passenger',
                    email: 'other-passenger@example.com',
                    phone: '555-0201',
                }],
            },
        ]);

        const unauthenticatedResponse = await request(app)
            .get('/api/bookings/booking-owned-by-user');
        expect(unauthenticatedResponse.status).toBe(401);

        const adminAgent = request.agent(app);
        await adminAgent
            .post('/login')
            .type('form')
            .send({ username: 'booking-read-admin', password: TEST_PASSWORD })
            .redirects(0);

        const adminResponse = await adminAgent
            .get('/api/bookings/booking-owned-by-someone-else');
        expect(adminResponse.status).toBe(200);
        expect(adminResponse.body.id).toBe('booking-owned-by-someone-else');

        const userAgent = request.agent(app);
        await userAgent
            .post('/login')
            .type('form')
            .send({ username: 'booking-read-user', password: TEST_PASSWORD })
            .redirects(0);

        const passengerResponse = await userAgent
            .get('/api/bookings/booking-owned-by-user');
        expect(passengerResponse.status).toBe(200);
        expect(passengerResponse.body.id).toBe('booking-owned-by-user');

        const nonPassengerResponse = await userAgent
            .get('/api/bookings/booking-owned-by-someone-else');
        expect(nonPassengerResponse.status).toBe(403);

        const missingBookingResponse = await adminAgent
            .get('/api/bookings/booking-does-not-exist');
        expect(missingBookingResponse.status).toBe(404);
    });
});
