
import { Router } from 'express';
import { getAllTrains } from '../controllers/trains.js';
import { getSchedulesForTrip } from '../controllers/schedules.js';
import { getAllBookings, getBooking, updateBooking, deleteBooking } from '../controllers/bookings.js';
import { getAllTrips, getTripById, updateTrip, deleteTrip } from '../controllers/trips.js';
import { requireApiRole, requireApiLogin } from '../middleware/auth.js';
import { deleteUser, getUsers, updateUser } from '../controllers/users.js';
import { getAllStations, getStationById } from '../controllers/stations.js';

const router = Router();

// Trains API
router.get('/trains', getAllTrains);

// Schedules API
router.get('/trips/:id/schedules', getSchedulesForTrip);

// Trips API
router.get('/trips', getAllTrips);
router.get('/trips/:id', getTripById);
router.put('/trips/:id', requireApiRole('admin'), updateTrip);
router.delete('/trips/:id', requireApiRole('admin'), deleteTrip);

// Feature Set 3: Bookings
router.get('/bookings', requireApiLogin, getAllBookings);
router.get('/bookings/:id', requireApiLogin, getBooking);
router.put('/bookings/:id', requireApiLogin, updateBooking);
router.delete('/bookings/:id', requireApiLogin, deleteBooking);

// Feature Set 3: User management
router.get('/users', requireApiLogin, getUsers);
router.put('/users/:id', requireApiLogin, updateUser);
router.delete('/users/:id', requireApiLogin, deleteUser);

// Stations API - Feature Set 5
router.get('/stations', getAllStations);
router.get('/stations/:id', getStationById);

export default router;
