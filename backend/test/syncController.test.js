import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applySyncedSale,
  applySyncedInventory,
  getSyncChanges,
  getSyncSales,
  registerSyncDevice,
} from "../controllers/syncController.js";

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("sync registration rejects invalid device IDs before database access", async () => {
  const response = createResponse();
  await registerSyncDevice(
    {
      app: { locals: { syncMode: "cloud" } },
      auth: { role: "admin", sub: "507f1f77bcf86cd799439011" },
      body: { deviceId: "not-a-uuid" },
    },
    response,
    (error) => {
      throw error;
    },
  );
  assert.equal(response.statusCode, 400);
});

test("sale sync rejects malformed operations before database access", async () => {
  const response = createResponse();
  await applySyncedSale(
    { body: { sale: { idempotencyKey: "invalid" } } },
    response,
    (error) => {
      throw error;
    },
  );
  assert.equal(response.statusCode, 400);
});

test("inventory sync rejects a movement for a different medicine", async () => {
  const response = createResponse();
  const operationId = "123e4567-e89b-42d3-a456-426614174000";
  await applySyncedInventory(
    {
      body: {
        operation: {
          operationId,
          medicine: { _id: "507f1f77bcf86cd799439011" },
          movement: {
            movementId: "123e4567-e89b-42d3-a456-426614174001",
            operationId,
            medicineId: "507f1f77bcf86cd799439012",
            quantityBefore: 0,
            quantityChange: 1,
            quantityAfter: 1,
            movementType: "purchase",
          },
        },
      },
    },
    response,
    (error) => {
      throw error;
    },
  );
  assert.equal(response.statusCode, 400);
});

test("stock change sync rejects invalid cursors before database access", async () => {
  const response = createResponse();
  await getSyncChanges(
    { query: { since: "not-a-date" } },
    response,
    (error) => {
      throw error;
    },
  );
  assert.equal(response.statusCode, 400);
});

test("sale sync rejects invalid cursors before database access", async () => {
  const response = createResponse();
  await getSyncSales(
    { query: { since: "not-a-date" } },
    response,
    (error) => {
      throw error;
    },
  );
  assert.equal(response.statusCode, 400);
});
