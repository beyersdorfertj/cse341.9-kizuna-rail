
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
    const { page = "1", limit = "10", sort = "name", order = "asc" } =
      req.query;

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

    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }

    const { data, totalItems } = await findAllTrains({
      page: parsedPage,
      limit: parsedLimit,
      sort,
      order,
    });

    const totalPages = Math.ceil(totalItems / parsedLimit);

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
    });
  } catch (error) {
    console.error("Error fetching trains:", error);

    return res.status(500).json({
      error: "Failed to fetch trains",
    });
  }
}
