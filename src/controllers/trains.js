
// src/controllers/trains.js
import {
  getTrainById as findTrainById,
  getAllTrains as findAllTrains,
} from "../models/trains.js";

const ALLOWED_SORT_FIELDS = [
  "name",
  "maxSpeedKmh",
  "capacity",
  "operator",
];

const ALLOWED_ORDERS = ["asc", "desc"];
const ALLOWED_POWER_SOURCES = ["Electric", "Diesel", "Steam"];

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseNumber = (value) => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.trim() === "") return NaN;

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
      return res.status(404).json({
        error: "Train not found",
      });
    }

    return res.status(200).json(train);
  } catch (error) {
    console.error("Error fetching train:", error);

    return res.status(500).json({
      error: "Failed to fetch train",
    });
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

    const errors = [];

    const parsedPage = Number(page);
    const parsedLimit = Number(limit);

    if (
      typeof page !== "string" ||
      !Number.isInteger(parsedPage) ||
      parsedPage < 1
    ) {
      errors.push({
        field: "page",
        message: "Page must be an integer greater than or equal to 1.",
      });
    }

    if (
      typeof limit !== "string" ||
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 50
    ) {
      errors.push({
        field: "limit",
        message: "Limit must be an integer between 1 and 50.",
      });
    }

    if (
      typeof sort !== "string" ||
      !ALLOWED_SORT_FIELDS.includes(sort)
    ) {
      errors.push({
        field: "sort",
        message: `Sort must be one of: ${ALLOWED_SORT_FIELDS.join(", ")}.`,
      });
    }

    if (
      typeof order !== "string" ||
      !ALLOWED_ORDERS.includes(order)
    ) {
      errors.push({
        field: "order",
        message: "Order must be either asc or desc.",
      });
    }

    let search;

    if (q !== undefined) {
      if (typeof q !== "string") {
        errors.push({
          field: "q",
          message: "Search query must be a string.",
        });
      } else {
        search = q.trim();

        if (!search || search.length > 100) {
          errors.push({
            field: "q",
            message: "Search query must contain between 1 and 100 characters.",
          });
        }
      }
    }

    const exactFilters = { operator, type };

    for (const [field, value] of Object.entries(exactFilters)) {
      if (
        value !== undefined &&
        (typeof value !== "string" || !value.trim())
      ) {
        errors.push({
          field,
          message: `${field} filter must be a non-empty string.`,
        });
      }
    }

    if (
      powerSource !== undefined &&
      (typeof powerSource !== "string" ||
        !ALLOWED_POWER_SOURCES.includes(powerSource))
    ) {
      errors.push({
        field: "powerSource",
        message: `Power source must be one of: ${ALLOWED_POWER_SOURCES.join(", ")}.`,
      });
    }

    const numericFilters = {
      minSpeed: parseNumber(minSpeed),
      maxSpeed: parseNumber(maxSpeed),
      minCapacity: parseNumber(minCapacity),
      maxCapacity: parseNumber(maxCapacity),
    };

    for (const [field, value] of Object.entries(numericFilters)) {
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
        errors.push({
          field,
          message: `${field} must be a valid non-negative number.`,
        });
      }
    }

    if (
      numericFilters.minSpeed !== undefined &&
      numericFilters.maxSpeed !== undefined &&
      numericFilters.minSpeed > numericFilters.maxSpeed
    ) {
      errors.push({
        field: "minSpeed",
        message: "minSpeed cannot be greater than maxSpeed.",
      });
    }

    if (
      numericFilters.minCapacity !== undefined &&
      numericFilters.maxCapacity !== undefined &&
      numericFilters.minCapacity > numericFilters.maxCapacity
    ) {
      errors.push({
        field: "minCapacity",
        message: "minCapacity cannot be greater than maxCapacity.",
      });
    }

    if (errors.length > 0) {
      return res.status(400).json({ errors });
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

    const { data, totalItems } = await findAllTrains({
      filter,
      page: parsedPage,
      limit: parsedLimit,
      sort,
      order,
    });

    const totalPages = Math.ceil(totalItems / parsedLimit);

    const query = {};

    if (search) query.q = search;
    if (operator) query.operator = operator.trim();
    if (type) query.type = type.trim();
    if (powerSource) query.powerSource = powerSource;

    for (const [field, value] of Object.entries(numericFilters)) {
      if (value !== undefined) {
        query[field] = value;
      }
    }

    return res.status(200).json({
      data,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        totalItems,
        totalPages,
        hasNextPage: parsedPage < totalPages,
        hasPreviousPage: parsedPage > 1,
      },
      query,
    });
  } catch (error) {
    console.error("Error fetching trains:", error);

    return res.status(500).json({
      error: "Failed to fetch trains",
    });
  }
}
