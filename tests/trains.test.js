
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  test,
  inject,
} from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../app.js";
import { getDb } from "../src/db/connect.js";

const connectionString = inject("MONGODB_TEST_URI");

beforeAll(async () => {
  await mongoose.connect(connectionString, {
    dbName: "kizuna-rail-test",
  });
});

afterAll(async () => {
  await mongoose.disconnect();
});

const createTrain = (overrides = {}) => ({
  id: "issue-61-test-train",
  name: "Issue 61 Test Express",
  operator: "Issue 61 Railway",
  type: "Express",
  maxSpeedKmh: 180,
  capacity: 300,
  powerSource: "Electric",
  bestFor: "Mountain sightseeing",
  description: "Comfortable scenic service",
  ...overrides,
});

const insertTrain = async (overrides = {}) => {
  await getDb()
    .collection("trains")
    .insertOne(createTrain(overrides));
};

describe("GET /api/trains", () => {
  test("returns a successful paginated JSON response", async () => {
    const response = await request(app).get("/api/trains");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body).toHaveProperty("pagination");
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 10,
    });
  });

  test("returns the trains from the starter data", async () => {
    const response = await request(app).get("/api/trains");

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(4);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "series-e353",
          name: "Series E353 Limited Express",
          powerSource: "Electric",
        }),
      ])
    );

    expect(response.body.pagination.totalItems).toBe(4);
    expect(response.body.pagination.totalPages).toBe(1);
    expect(response.body.pagination.hasNextPage).toBe(false);
    expect(response.body.pagination.hasPreviousPage).toBe(false);
  });

  test("returns two trains per page", async () => {
    const firstPage = await request(app).get("/api/trains?page=1&limit=2");
    const secondPage = await request(app).get("/api/trains?page=2&limit=2");

    expect(firstPage.status).toBe(200);
    expect(secondPage.status).toBe(200);

    expect(firstPage.body.data).toHaveLength(2);
    expect(secondPage.body.data).toHaveLength(2);

    expect(firstPage.body.pagination.totalItems).toBe(4);
    expect(firstPage.body.pagination.totalPages).toBe(2);

    expect(firstPage.body.pagination.hasNextPage).toBe(true);
    expect(firstPage.body.pagination.hasPreviousPage).toBe(false);

    expect(secondPage.body.pagination.hasNextPage).toBe(false);
    expect(secondPage.body.pagination.hasPreviousPage).toBe(true);

    const firstPageIds = firstPage.body.data.map((item) => item.id);
    const secondPageIds = secondPage.body.data.map((item) => item.id);

    expect(firstPageIds).not.toEqual(secondPageIds);
  });

  test("sorts trains by maximum speed in descending order", async () => {
    const response = await request(app).get(
      "/api/trains?sort=maxSpeedKmh&order=desc"
    );

    expect(response.status).toBe(200);

    const speeds = response.body.data.map((item) => item.maxSpeedKmh);

    expect(speeds).toEqual([...speeds].sort((a, b) => b - a));
  });

  test("returns 400 when page is invalid", async () => {
    const response = await request(app).get("/api/trains?page=0");

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "page" }),
      ])
    );
  });

  test("returns 400 when limit exceeds 50", async () => {
    const response = await request(app).get("/api/trains?limit=100");

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "limit" }),
      ])
    );
  });

  test("returns 400 when sort field is not allowed", async () => {
    const response = await request(app).get("/api/trains?sort=color");

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "sort" }),
      ])
    );
  });

  test("returns a train added to the test database", async () => {
    await getDb().collection("trains").insertOne({
      id: "test-express",
      name: "Test Express",
      operator: "Test Railway",
    });

    const response = await request(app).get("/api/trains");

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "test-express",
          name: "Test Express",
        }),
      ])
    );
  });

  // Issue #61: Search

  test("searches train names, descriptions and best-for fields", async () => {
    await getDb().collection("trains").insertMany([
      createTrain({
        id: "search-name",
        name: "Needle Express",
      }),
      createTrain({
        id: "search-description",
        name: "Coastal Train",
        description: "A comfortable needle service",
      }),
      createTrain({
        id: "search-best-for",
        name: "Mountain Train",
        bestFor: "Needle sightseeing",
      }),
    ]);

    const response = await request(app).get("/api/trains?q=needle");

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(3);
    expect(response.body.query.q).toBe("needle");
  });

  // Issue #61: Exact filters

  test("filters trains by operator, type and power source", async () => {
    await insertTrain({
      id: "exact-filter-match",
      operator: "Filter Railway",
      type: "Express",
      powerSource: "Electric",
    });

    await insertTrain({
      id: "exact-filter-other",
      operator: "Other Railway",
      type: "Local",
      powerSource: "Diesel",
    });

    const response = await request(app).get(
      "/api/trains?operator=Filter%20Railway&type=Express&powerSource=Electric"
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe("exact-filter-match");
    expect(response.body.query).toMatchObject({
      operator: "Filter Railway",
      type: "Express",
      powerSource: "Electric",
    });
  });

  // Issue #61: Numeric range filters

  test("filters trains by speed and capacity ranges", async () => {
    await insertTrain({
      id: "range-match",
      maxSpeedKmh: 180,
      capacity: 300,
    });

    await insertTrain({
      id: "range-too-fast",
      maxSpeedKmh: 250,
      capacity: 300,
    });

    await insertTrain({
      id: "range-too-small",
      maxSpeedKmh: 180,
      capacity: 50,
    });

    const response = await request(app).get(
      "/api/trains?minSpeed=150&maxSpeed=200&minCapacity=100&maxCapacity=400"
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe("range-match");
  });

  // Issue #61: Combined filters and pagination

  test("combines filters with pagination and returns filtered counts", async () => {
    await getDb().collection("trains").insertMany([
      createTrain({
        id: "combined-1",
        name: "Combined Express A",
        operator: "Combined Railway",
      }),
      createTrain({
        id: "combined-2",
        name: "Combined Express B",
        operator: "Combined Railway",
      }),
      createTrain({
        id: "combined-3",
        name: "Combined Express C",
        operator: "Combined Railway",
      }),
    ]);

    const response = await request(app).get(
      "/api/trains?operator=Combined%20Railway&page=2&limit=1"
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.pagination).toMatchObject({
      page: 2,
      limit: 1,
      totalItems: 3,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
    expect(response.body.query.operator).toBe("Combined Railway");
  });

  // Issue #61: Validation

  test("returns 400 when search query is empty or too long", async () => {
    const emptyResponse = await request(app).get("/api/trains?q=%20%20");

    const longResponse = await request(app).get(
      `/api/trains?q=${"a".repeat(101)}`
    );

    expect(emptyResponse.status).toBe(400);
    expect(longResponse.status).toBe(400);

    expect(emptyResponse.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "q" }),
      ])
    );
  });

  test("returns 400 when power source is invalid", async () => {
    const response = await request(app).get(
      "/api/trains?powerSource=Hydrogen"
    );

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "powerSource" }),
      ])
    );
  });

  test("returns 400 when minimum speed exceeds maximum speed", async () => {
    const response = await request(app).get(
      "/api/trains?minSpeed=200&maxSpeed=100"
    );

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "minSpeed" }),
      ])
    );
  });

  // Issue #61: Empty results

  test("returns an empty result when no trains match", async () => {
    const response = await request(app).get(
      "/api/trains?q=no-matching-train-12345"
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination.totalItems).toBe(0);
    expect(response.body.pagination.totalPages).toBe(0);
  });
});
