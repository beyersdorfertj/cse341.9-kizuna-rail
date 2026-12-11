
// src/models/trains.js
import { getDb } from "../db/connect.js";

const getTrainsCollection = () => {
  return getDb().collection("trains");
};

export async function getTrainById(id) {
  return getTrainsCollection().findOne({ id });
}

export async function getAllTrains({
  filter = {},
  page = 1,
  limit = 10,
  sort = "name",
  order = "asc",
} = {}) {
  const collection = getTrainsCollection();

  const sortOrder = order === "desc" ? -1 : 1;

  const sortFields = {
    name: "name",
    maxSpeedKmh: "maxSpeedKmh",
    capacity: "capacity",
    operator: "operator",
  };

  const sortField = sortFields[sort] || "name";

  const skip = (page - 1) * limit;

  const [data, totalItems] = await Promise.all([
    collection
      .find(filter)
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .toArray(),

    collection.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(totalItems / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}
