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

test("Vercel API app ignores browser favicon requests", async () => {
  const response = await fetch(`${baseUrl}/favicon.ico`);

  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
});
