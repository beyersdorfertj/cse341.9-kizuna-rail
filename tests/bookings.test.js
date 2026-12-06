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

describe('POST /trips/book', () => {
    test('creates a booking with valid seeded schedule and ticket data', async () => {
        const response = await request(app)
            .post('/trips/book')
            .type('form')
            .send({
                scheduleId: '1',
                tripId: 'alpine-panorama',
                ticketClass: 'premium',
                selectedDay: 'monday',
                'passengers[0][firstName]': 'New',
                'passengers[0][lastName]': 'Passenger',
                'passengers[0][email]': 'new-passenger@example.com',
                'passengers[0][phone]': '555-0302',
            })
            .redirects(0);

        expect(response.status).toBe(302);
        expect(response.headers.location).toMatch(/^\/trips\/bookings\//);

        const bookingId = response.headers.location.split('/').pop();
        const savedBooking = await Booking.findOne({ id: bookingId }).lean();

        expect(savedBooking).toMatchObject({
            id: bookingId,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'premium',
            selectedDay: 'monday',
            passengers: [{
                firstName: 'New',
                lastName: 'Passenger',
                email: 'new-passenger@example.com',
                phone: '555-0302',
            }],
        });
    });
});

describe('PUT /api/bookings/:id', () => {
    test('allows a passenger to update a booking and persists the changes', async () => {
        await registerTestUser({
            displayName: 'Booking Owner',
            username: 'booking-update-owner',
            email: 'booking-update-owner@example.com',
        });

        const bookingId = 'booking-to-update';
        await Booking.create({
            id: bookingId,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [{
                firstName: 'Booking',
                lastName: 'Owner',
                email: 'booking-update-owner@example.com',
                phone: '555-0300',
            }],
        });

        const agent = request.agent(app);
        const loginResponse = await agent
            .post('/login')
            .type('form')
            .send({ username: 'booking-update-owner', password: TEST_PASSWORD })
            .redirects(0);

        expect(loginResponse.status).toBe(302);

        const response = await agent
            .put(`/api/bookings/${bookingId}`)
            .send({ ticketClass: 'premium', selectedDay: 'tuesday' });

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            id: bookingId,
            ticketClass: 'premium',
            selectedDay: 'tuesday',
        });

        const savedBooking = await Booking.findOne({ id: bookingId }).lean();
        expect(savedBooking).toMatchObject({
            ticketClass: 'premium',
            selectedDay: 'tuesday',
        });
    });

    test('rejects unauthenticated and non-passenger users but allows admins to update bookings', async () => {
        await registerTestUser({
            displayName: 'Test Admin',
            username: 'booking-update-admin',
            email: 'booking-update-admin@example.com',
            role: 'admin',
        });
        await registerTestUser({
            displayName: 'Other User',
            username: 'booking-update-other',
            email: 'booking-update-other@example.com',
        });

        const bookingId = 'booking-update-access';
        await Booking.create({
            id: bookingId,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [{
                firstName: 'Booking',
                lastName: 'Owner',
                email: 'actual-owner@example.com',
                phone: '555-0303',
            }],
        });

        const unauthenticatedResponse = await request(app)
            .put(`/api/bookings/${bookingId}`)
            .send({ ticketClass: 'premium' });
        expect(unauthenticatedResponse.status).toBe(401);

        const otherUserAgent = request.agent(app);
        await otherUserAgent
            .post('/login')
            .type('form')
            .send({ username: 'booking-update-other', password: TEST_PASSWORD })
            .redirects(0);

        const forbiddenResponse = await otherUserAgent
            .put(`/api/bookings/${bookingId}`)
            .send({ ticketClass: 'premium' });
        expect(forbiddenResponse.status).toBe(403);

        const unchangedBooking = await Booking.findOne({ id: bookingId }).lean();
        expect(unchangedBooking.ticketClass).toBe('standard');

        const adminAgent = request.agent(app);
        await adminAgent
            .post('/login')
            .type('form')
            .send({ username: 'booking-update-admin', password: TEST_PASSWORD })
            .redirects(0);

        const adminResponse = await adminAgent
            .put(`/api/bookings/${bookingId}`)
            .send({ ticketClass: 'premium' });
        expect(adminResponse.status).toBe(200);

        const updatedBooking = await Booking.findOne({ id: bookingId }).lean();
        expect(updatedBooking.ticketClass).toBe('premium');
    });
});

describe('DELETE /api/bookings/:id', () => {
    test('allows a passenger to delete their booking and removes it from the database', async () => {
        await registerTestUser({
            displayName: 'Booking Owner',
            username: 'booking-delete-owner',
            email: 'booking-delete-owner@example.com',
        });

        const bookingId = 'booking-to-delete';
        await Booking.create({
            id: bookingId,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [{
                firstName: 'Booking',
                lastName: 'Owner',
                email: 'booking-delete-owner@example.com',
                phone: '555-0301',
            }],
        });

        const agent = request.agent(app);
        const loginResponse = await agent
            .post('/login')
            .type('form')
            .send({ username: 'booking-delete-owner', password: TEST_PASSWORD })
            .redirects(0);

        expect(loginResponse.status).toBe(302);

        const response = await agent.delete(`/api/bookings/${bookingId}`);

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ message: 'Booking has been deleted' });

        const deletedBooking = await Booking.findOne({ id: bookingId });
        expect(deletedBooking).toBeNull();
    });

    test('rejects unauthenticated and non-passenger users but allows admins to delete bookings', async () => {
        await registerTestUser({
            displayName: 'Test Admin',
            username: 'booking-delete-admin',
            email: 'booking-delete-admin@example.com',
            role: 'admin',
        });
        await registerTestUser({
            displayName: 'Other User',
            username: 'booking-delete-other',
            email: 'booking-delete-other@example.com',
        });

        const bookingId = 'booking-delete-access';
        await Booking.create({
            id: bookingId,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [{
                firstName: 'Booking',
                lastName: 'Owner',
                email: 'actual-delete-owner@example.com',
                phone: '555-0304',
            }],
        });

        const unauthenticatedResponse = await request(app)
            .delete(`/api/bookings/${bookingId}`);
        expect(unauthenticatedResponse.status).toBe(401);

        const otherUserAgent = request.agent(app);
        await otherUserAgent
            .post('/login')
            .type('form')
            .send({ username: 'booking-delete-other', password: TEST_PASSWORD })
            .redirects(0);

        const forbiddenResponse = await otherUserAgent
            .delete(`/api/bookings/${bookingId}`);
        expect(forbiddenResponse.status).toBe(403);
        expect(await Booking.findOne({ id: bookingId })).not.toBeNull();

        const adminAgent = request.agent(app);
        await adminAgent
            .post('/login')
            .type('form')
            .send({ username: 'booking-delete-admin', password: TEST_PASSWORD })
            .redirects(0);

        const adminResponse = await adminAgent
            .delete(`/api/bookings/${bookingId}`);
        expect(adminResponse.status).toBe(200);
        expect(await Booking.findOne({ id: bookingId })).toBeNull();
    });
});
