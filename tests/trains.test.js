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
});
