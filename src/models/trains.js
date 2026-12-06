
// src/models/trains.js
import train from "./schemas/trains.js";

export async function getTrainById(id) {
  return train.findOne({ id }).lean();
}

export async function getAllTrains({
  page = 1,
  limit = 10,
  sort = "name",
  order = "asc",
} = {}) {
  const skip = (page - 1) * limit;
  const sortOrder = order === "desc" ? -1 : 1;

  const [trains, totalItems] = await Promise.all([
    train
      .find({})
      .sort({ [sort]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),

    train.countDocuments({}),
  ]);

  return {
    data: trains,
    totalItems,
  };
}
