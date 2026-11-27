import assert from "node:assert/strict";
import { test } from "node:test";
import User from "../models/User.js";
import { createSeller } from "../controllers/userController.js";

test("admin can create an administrator account", async (t) => {
  const createdAccount = {
    _id: "507f1f77bcf86cd799439011",
    name: "New Admin",
    email: "new-admin@pharmacy.com",
    role: "admin",
    active: true,
    createdAt: new Date("2026-11-27T00:00:00.000Z"),
  };
  t.mock.method(User, "create", async (account) => ({
    ...account,
    _id: createdAccount._id,
    active: createdAccount.active,
    createdAt: createdAccount.createdAt,
  }));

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

  await createSeller(
    {
      auth: { role: "admin" },
      app: { locals: { syncMode: "cloud" } },
      body: {
        name: createdAccount.name,
        email: createdAccount.email,
        password: "secure-password",
        role: "admin",
      },
    },
    response,
    (error) => {
      throw error;
    },
  );

  assert.equal(statusCode, 201);
  assert.deepEqual(responseBody, {
    id: createdAccount._id,
    name: createdAccount.name,
    email: createdAccount.email,
    role: "admin",
    active: true,
    createdAt: createdAccount.createdAt,
  });
});
