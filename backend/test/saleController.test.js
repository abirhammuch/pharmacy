import assert from "node:assert/strict";
import { test } from "node:test";
import { createSale } from "../controllers/saleController.js";

test("sale creation requires a UUID idempotency key before accessing storage", async () => {
  let statusCode;
  let responseBody;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };
  const request = {
    body: {
      paymentMethod: "Cash",
      items: [{ medicineId: "507f1f77bcf86cd799439011", quantity: 1 }],
    },
    get: () => undefined,
  };

  await createSale(request, response, (error) => {
    throw error;
  });

  assert.equal(statusCode, 400);
  assert.deepEqual(responseBody, {
    message: "A valid idempotency key is required",
  });
});
