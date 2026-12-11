
// src/controllers/trains.js

import {
  getTrainById as findTrainById,
  getAllTrains as findAllTrains,
} from "../models/trains.js";

const allowedSortFields = [
  "name",
  "maxSpeedKmh",
  "capacity",
  "operator",
];

const allowedPowerSources = ["Electric", "Diesel", "Steam"];

const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const parseNumber = (value) => {
  if (value === undefined) return undefined;
  if (value.trim() === "") return NaN;
  return Number(value);
};

export function trainsPage(req, res) {
  res.render("trains", { title: "Trains" });
}

export async function getTrainById(req, res) {
  try {
    const { id } = req.params;
    const train = await findTrainById(id);

    if (!train) {
      return res.status(404).json({ error: "Train not found" });
    }

    return res.status(200).json(train);
  } catch (error) {
    console.error("Error fetching train:", error);
    return res.status(500).json({ error: "Failed to fetch train" });
  }
}

export async function getAllTrains(req, res) {
  try {
    const {
      page = "1",
      limit = "10",
      sort = "name",
      order = "asc",
      q,
      operator,
      type,
      powerSource,
      minSpeed,
      maxSpeed,
      minCapacity,
      maxCapacity,
    } = req.query;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      return res.status(400).json({ error: "Page must be a positive integer" });
    }

    if (
      !Number.isInteger(limitNumber) ||
      limitNumber < 1 ||
      limitNumber > 50
    ) {
      return res.status(400).json({
        error: "Limit must be an integer between 1 and 50",
      });
    }

    if (!allowedSortFields.includes(sort)) {
      return res.status(400).json({ error: "Invalid sort field" });
    }

    if (!["asc", "desc"].includes(order)) {
      return res.status(400).json({ error: "Order must be asc or desc" });
    }

    const search = q?.trim();

    if (q !== undefined && (!search || search.length > 100)) {
      return res.status(400).json({
        error: "Search query must contain between 1 and 100 characters",
      });
    }

    if (operator !== undefined && !operator.trim()) {
      return res.status(400).json({ error: "Invalid operator filter" });
    }

    if (type !== undefined && !type.trim()) {
      return res.status(400).json({ error: "Invalid type filter" });
    }

    if (
      powerSource !== undefined &&
      !allowedPowerSources.includes(powerSource)
    ) {
      return res.status(400).json({ error: "Invalid power source" });
    }

    const numericFilters = {
      minSpeed: parseNumber(minSpeed),
      maxSpeed: parseNumber(maxSpeed),
      minCapacity: parseNumber(minCapacity),
      maxCapacity: parseNumber(maxCapacity),
    };

    for (const [key, value] of Object.entries(numericFilters)) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
        return res.status(400).json({
          error: `${key} must be a valid non-negative number`,
        });
      }
    }

    if (
      numericFilters.minSpeed !== undefined &&
      numericFilters.maxSpeed !== undefined &&
      numericFilters.minSpeed > numericFilters.maxSpeed
    ) {
      return res.status(400).json({
        error: "minSpeed cannot be greater than maxSpeed",
      });
    }

    if (
      numericFilters.minCapacity !== undefined &&
      numericFilters.maxCapacity !== undefined &&
      numericFilters.minCapacity > numericFilters.maxCapacity
    ) {
      return res.status(400).json({
        error: "minCapacity cannot be greater than maxCapacity",
      });
    }

    const filter = {};

    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { bestFor: searchRegex },
      ];
    }

    if (operator) filter.operator = operator.trim();
    if (type) filter.type = type.trim();
    if (powerSource) filter.powerSource = powerSource;

    if (
      numericFilters.minSpeed !== undefined ||
      numericFilters.maxSpeed !== undefined
    ) {
      filter.maxSpeedKmh = {};

      if (numericFilters.minSpeed !== undefined) {
        filter.maxSpeedKmh.$gte = numericFilters.minSpeed;
      }

      if (numericFilters.maxSpeed !== undefined) {
        filter.maxSpeedKmh.$lte = numericFilters.maxSpeed;
      }
    }

    if (
      numericFilters.minCapacity !== undefined ||
      numericFilters.maxCapacity !== undefined
    ) {
      filter.capacity = {};

      if (numericFilters.minCapacity !== undefined) {
        filter.capacity.$gte = numericFilters.minCapacity;
      }

      if (numericFilters.maxCapacity !== undefined) {
        filter.capacity.$lte = numericFilters.maxCapacity;
      }
    }

    const result = await findAllTrains({
      filter,
      page: pageNumber,
      limit: limitNumber,
      sort,
      order,
    });

    const query = {};

    if (search) query.q = search;
    if (operator) query.operator = operator.trim();
    if (type) query.type = type.trim();
    if (powerSource) query.powerSource = powerSource;

    for (const [key, value] of Object.entries(numericFilters)) {
      if (value !== undefined) query[key] = value;
    }

    return res.status(200).json({
      ...result,
      query,
    });
  } catch (error) {
    console.error("Error fetching trains:", error);
    return res.status(500).json({ error: "Failed to fetch trains" });
  }
}
