// Integration test: public signup must never create an admin account.
// Needs a MongoDB replica set, by default the one from `npm run db:up` in the
// repo root. Override with TEST_MONGODB_URI. Uses a throwaway database that is
// dropped at the end.
//   npm --prefix be test
import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";

// env.ts reads these at import time, so set them before importing the app.
// dotenv does not override variables that are already set.
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017/?directConnection=true";
process.env.MONGODB_DB = `splitly_test_${process.pid}_${Date.now()}`;
process.env.JWT_SECRET = "test-only-jwt-secret";
process.env.VNPAY_TMN_CODE = "test";
process.env.VNPAY_HASH_SECRET = "test";
process.env.EMAIL_PROVIDER = "console";

const { createApp } = await import("../src/app.js");
const { closeMongoConnection, connectToMongo } = await import("../src/db/mongo.js");

let server: Server;
let baseUrl = "";

async function request(method: string, path: string, body?: unknown, token?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return { status: response.status, json: (await response.json()) as Record<string, any> };
}

async function storedRole(email: string) {
  const db = await connectToMongo();
  const user = await db.collection("users").findOne({ email });
  return user?.role;
}

before(async () => {
  await connectToMongo();
  server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server?.closeAllConnections();
  server?.close();
  const db = await connectToMongo();
  await db.dropDatabase();
  await closeMongoConnection();
});

describe("POST /api/auth/register", () => {
  it("creates a regular user when no role is sent", async () => {
    const email = "signup-plain@example.com";
    const { status, json } = await request("POST", "/api/auth/register", {
      firstName: "Plain",
      lastName: "User",
      email,
      password: "secret123",
    });

    assert.equal(status, 201);
    assert.equal(json.user.role, "user");
    assert.equal(await storedRole(email), "user");
  });

  for (const [index, role] of ["admin", "ADMIN", " Admin "].entries()) {
    it(`ignores role ${JSON.stringify(role)} and creates a regular user`, async () => {
      const email = `signup-role-${index}@example.com`;
      const { status, json } = await request("POST", "/api/auth/register", {
        firstName: "Eve",
        lastName: "Attacker",
        email,
        password: "secret123",
        role,
      });

      assert.equal(status, 201);
      assert.equal(json.user.role, "user");
      assert.equal(await storedRole(email), "user");
    });
  }

  it("gives the new account no access to admin routes", async () => {
    const email = "signup-escalation@example.com";
    const password = "secret123";
    await request("POST", "/api/auth/register", {
      firstName: "Eve",
      lastName: "Attacker",
      email,
      password,
      role: "admin",
    });

    const login = await request("POST", "/api/auth/login", { email, password });
    assert.equal(login.status, 200);
    assert.equal(login.json.user.role, "user");

    const dashboard = await request("GET", "/api/admin/dashboard", undefined, login.json.token);
    assert.equal(dashboard.status, 403);
  });
});
