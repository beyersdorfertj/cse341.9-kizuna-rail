
import {
  getAllSchedules as findAllSchedules,
  getScheduleById as findScheduleById,
  getSchedulesByTripId,
} from "../models/schedules.js";

// GET /api/schedules
export async function getAllSchedules(req, res) {
  try {
    const schedules = await findAllSchedules();

    return res.status(200).json(schedules);
  } catch (error) {
    console.error("Failed to retrieve schedules:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
}

// GET /api/schedules/:id
export async function getScheduleById(req, res) {
  try {
    const schedule = await findScheduleById(req.params.id);

    if (!schedule) {
      return res.status(404).json({
        message: "Schedule not found",
      });
    }

    return res.status(200).json(schedule);
  } catch (error) {
    console.error("Failed to retrieve schedule:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
}

// GET /api/trips/:id/schedules
export async function getSchedulesForTrip(req, res) {
  try {
    const { id } = req.params;
    const { month } = req.query;

    const schedules = await getSchedulesByTripId(id, month);

    return res.status(200).json(schedules);
  } catch (error) {
    if (error instanceof RangeError) {
      return res.status(400).json({
        error: "month must be an integer between 1 and 12",
      });
    }

    console.error("Error fetching schedules:", error);

    return res.status(500).json({
      error: "Failed to fetch schedules",
    });
  }
}
