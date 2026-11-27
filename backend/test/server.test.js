import assert from "node:assert/strict";
import { after, test } from "node:test";
import {
  mkdtempSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../server.js";

const clientDirectory = mkdtempSync(path.join(tmpdir(), "pharmacy-client-"));
const indexPath = path.join(clientDirectory, "index.html");
const scriptPath = path.join(clientDirectory, "app.js");
const stylesheetPath = path.join(clientDirectory, "app.css");
writeFileSync(indexPath, "<!doctype html><title>desktop-shell-test</title>");
writeFileSync(scriptPath, "console.log('desktop-shell-test');");
writeFileSync(stylesheetPath, "body { color: black; }");

const server = createApp({ clientDistDir: clientDirectory }).listen(
  0,
  "127.0.0.1",
);
const baseUrl = await new Promise((resolve) => {
  server.once("listening", () => {
    resolve(`http://127.0.0.1:${server.address().port}`);
  });
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  unlinkSync(indexPath);
  unlinkSync(scriptPath);
  unlinkSync(stylesheetPath);
  rmdirSync(clientDirectory);
});

test("desktop backend serves SPA routes and reports database readiness", async () => {
  const pageResponse = await fetch(`${baseUrl}/settings`);
  assert.equal(pageResponse.status, 200);
  assert.match(await pageResponse.text(), /desktop-shell-test/);

  const healthResponse = await fetch(`${baseUrl}/healthz`);
  assert.equal(healthResponse.status, 503);
  assert.deepEqual(await healthResponse.json(), {
    status: "database-unavailable",
  });
});

test("desktop backend allows the local Vite origin", async () => {
  const origin = "http://127.0.0.1:5173";
  const response = await fetch(`${baseUrl}/healthz`, {
    headers: { Origin: origin },
  });
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
});

test("desktop backend serves packaged assets to the desktop origin", async () => {
  for (const [asset, contentType] of [
    ["/app.js", "text/javascript"],
    ["/app.css", "text/css"],
  ]) {
    const response = await fetch(`${baseUrl}${asset}`, {
      headers: { Origin: "http://127.0.0.1:5001" },
    });

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), new RegExp(contentType));
  }
});
