import Expense from "../models/Expense.js";
import Sale from "../models/Sale.js";
import StockMovement from "../models/StockMovement.js";

function parseDateFilter(query) {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  if (query.period === "Today") {
    return { start: todayStart, end: new Date(now) };
  }
  if (query.period === "Yesterday") {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - 1);
    const end = new Date(todayStart);
    end.setMilliseconds(-1);
    return { start, end };
  }
  if (query.period === "This week") {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return { start, end: new Date(now) };
  }
  if (query.period === "This month") {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1),
      end: new Date(now),
    };
  }
  if (query.period === "This year") {
    return {
      start: new Date(now.getFullYear(), 0, 1),
      end: new Date(now),
    };
  }
  if (query.period === "Custom range") {
    const start = query.startDate ? new Date(`${query.startDate}T00:00:00`) : null;
    const end = query.endDate ? new Date(`${query.endDate}T23:59:59.999`) : null;
    return {
      start: start && !Number.isNaN(start.getTime()) ? start : null,
      end: end && !Number.isNaN(end.getTime()) ? end : null,
    };
  }
  return { start: null, end: null };
}

function dateFilter(field, start, end) {
  if (!start && !end) return {};
  const filter = {};
  if (start) filter.$gte = start;
  if (end) filter.$lte = end;
  return { [field]: filter };
}

export function calculateSalesTotals(sales) {
  let itemsSold = 0;
  let revenue = 0;
  let profit = 0;
  for (const sale of sales) {
    for (const item of sale.items || []) {
      const quantity = Number(item.quantity || 0);
      const sellingPrice = Number(item.price || 0);
      const purchaseCost =
        typeof item.purchaseCostAtSale === "number"
          ? item.purchaseCostAtSale
          : null;
      itemsSold += quantity;
      revenue += sellingPrice * quantity;
      if (purchaseCost !== null) {
        profit += (sellingPrice - purchaseCost) * quantity;
      }
    }
  }
  return { itemsSold, revenue, profit };
}

export async function getReportSummary(req, res, next) {
  try {
    const { start, end } = parseDateFilter(req.query);
    const saleFilter = {
      ...dateFilter("date", start, end),
      status: { $nin: ["cancelled", "reversed"] },
    };
    if (req.auth?.role === "seller") {
      saleFilter.soldBy = req.auth.sub;
    } else if (
      typeof req.query.sellerId === "string" &&
      /^[0-9a-fA-F]{24}$/.test(req.query.sellerId)
    ) {
      saleFilter.soldBy = req.query.sellerId;
    }

    const sales = await Sale.find(saleFilter).lean();

    const { itemsSold, revenue, profit } = calculateSalesTotals(sales);

    let expenses = 0;
    let purchases = 0;
    if (req.auth?.role === "admin") {
      const expenseFilter = {
        deletedAt: null,
        ...dateFilter("date", start, end),
      };
      const expenseRecords = await Expense.find(expenseFilter).select("amount").lean();
      expenses = expenseRecords.reduce(
        (sum, expense) => sum + Number(expense.amount || 0),
        0,
      );

      const purchaseFilter = {
        movementType: { $in: ["purchase", "adjustment"] },
        quantityChange: { $gt: 0 },
        ...dateFilter("createdAt", start, end),
      };
      const purchaseRecords = await StockMovement.find(purchaseFilter)
        .select("quantityChange unitCost")
        .lean();
      purchases = purchaseRecords.reduce(
        (sum, movement) =>
          sum +
          Number(movement.quantityChange || 0) *
            Number(movement.unitCost || 0),
        0,
      );
    }

    return res.json({
      itemsSold,
      revenue,
      profit,
      expenses,
      purchases,
    });
  } catch (error) {
    return next(error);
  }
}
