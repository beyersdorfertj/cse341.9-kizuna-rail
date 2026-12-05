
// tests/trains.test.js

import { describe, expect, test } from "vitest";
import request from "supertest";
import app from "../app.js";
import { getDb } from "../src/db/connect.js";

describe("GET /api/trains", () => {
  test("returns a successful JSON response with pagination", async () => {
    const response = await request(app).get("/api/trains");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");

    expect(response.body).toHaveProperty("data");
    expect(response.body.data).toBeInstanceOf(Array);

    expect(response.body).toHaveProperty("pagination");
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 10,
      totalItems: expect.any(Number),
      totalPages: expect.any(Number),
      hasNextPage: expect.any(Boolean),
      hasPreviousPage: false,
    });

    expect(response.body).toHaveProperty("query");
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

  test("supports pagination", async () => {
    const response = await request(app).get("/api/trains?page=1&limit=2");

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 2,
      totalItems: 4,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });
  });

  test("supports sorting in descending order", async () => {
    const response = await request(app).get(
      "/api/trains?sort=name&order=desc"
    );

    expect(response.status).toBe(200);

    const names = response.body.data.map((item) => item.name);
    expect(names).toEqual([...names].sort().reverse());
  });

  test("supports searching by train name", async () => {
    const response = await request(app).get(
      "/api/trains?q=Series%20E353"
    );

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "series-e353",
        }),
      ])
    );
    expect(response.body.query.q).toBe("Series E353");
  });

  test("supports filtering by power source", async () => {
    const response = await request(app).get(
      "/api/trains?powerSource=Electric"
    );

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThan(0);

    expect(
      response.body.data.every((item) => item.powerSource === "Electric")
    ).toBe(true);

    expect(response.body.query.powerSource).toBe("Electric");
  });

  test("returns an empty array when no trains match", async () => {
    const response = await request(app).get(
      "/api/trains?q=NoSuchTrain123"
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  test("rejects an invalid page", async () => {
    const response = await request(app).get("/api/trains?page=0");

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  test("rejects a limit greater than 50", async () => {
    const response = await request(app).get("/api/trains?limit=51");

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  test("rejects an invalid sort field", async () => {
    const response = await request(app).get("/api/trains?sort=invalid");

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  test("rejects an invalid sort order", async () => {
    const response = await request(app).get("/api/trains?order=random");

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });

  test("rejects an invalid power source", async () => {
    const response = await request(app).get(
      "/api/trains?powerSource=Solar"
    );

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty("error");
  });
});
