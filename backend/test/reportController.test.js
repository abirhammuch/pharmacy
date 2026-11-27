import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateSalesTotals } from "../controllers/reportController.js";

test("report totals use historical sale prices and purchase costs", () => {
  const totals = calculateSalesTotals([
    {
      items: [
        {
          quantity: 3,
          price: 25,
          purchaseCostAtSale: 12,
        },
        {
          quantity: 2,
          price: 40,
          purchaseCostAtSale: 30,
        },
      ],
    },
  ]);

  assert.deepEqual(totals, {
    itemsSold: 5,
    revenue: 155,
    profit: 59,
  });
});

test("report profit skips sales with no historical purchase cost", () => {
  const totals = calculateSalesTotals([
    {
      items: [{ quantity: 4, price: 20 }],
    },
  ]);

  assert.deepEqual(totals, {
    itemsSold: 4,
    revenue: 80,
    profit: 0,
  });
});
