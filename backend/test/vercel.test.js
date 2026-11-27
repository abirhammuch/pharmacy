import assert from "node:assert/strict";
import { after, test } from "node:test";
import vercelApp from "../server.js";

const originalMongoUri = process.env.MONGO_URI;
const server = vercelApp.listen(0, "127.0.0.1");
const baseUrl = await new Promise((resolve) => {
  server.once("listening", () => {
    resolve(`http://127.0.0.1:${server.address().port}`);
  });
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  if (originalMongoUri === undefined) {
    delete process.env.MONGO_URI;
  } else {
    process.env.MONGO_URI = originalMongoUri;
  }
});

test("Vercel API app reports missing database configuration", async () => {
  process.env.MONGO_URI = "";
  const response = await fetch(`${baseUrl}/api/users/login`);

  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    message: "Database unavailable",
  });
});

test("Vercel API app allows deployed frontend login and sale preflight headers", async () => {
  const response = await fetch(`${baseUrl}/api/users/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://pharmacymgt-nine.vercel.app",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers":
        "content-type,authorization,idempotency-key",
    },
  });

  assert.equal(response.status, 204);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "https://pharmacymgt-nine.vercel.app",
  );
  assert.deepEqual(
    response.headers
      .get("access-control-allow-methods")
      .split(",")
      .map((method) => method.trim()),
    ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  );
  assert.deepEqual(
    response.headers
      .get("access-control-allow-headers")
      .split(",")
      .map((header) => header.trim().toLowerCase()),
    ["content-type", "authorization", "idempotency-key"],
  );
});

test("Vercel API app returns JSON for invalid request bodies", async () => {
  const response = await fetch(`${baseUrl}/api/sales`, {
    method: "POST",
    headers: {
      Origin: "https://pharmacymgt-nine.vercel.app",
      "Content-Type": "application/json",
    },
    body: "{invalid",
  });

  assert.equal(response.status, 400);
  assert.match(response.headers.get("content-type"), /application\/json/);
  assert.deepEqual(await response.json(), {
    message: "Request body must contain valid JSON",
  });
});

test("Vercel API app applies CORS to login responses", async () => {
  const response = await fetch(`${baseUrl}/api/users/login`, {
    method: "POST",
    headers: {
      Origin: "https://pharmacymgt-nine.vercel.app",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: "test@example.com", password: "test" }),
  });

  assert.equal(response.status, 503);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "https://pharmacymgt-nine.vercel.app",
  );
});

test("Vercel API app ignores browser favicon requests", async () => {
  const response = await fetch(`${baseUrl}/favicon.ico`);

  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
});
