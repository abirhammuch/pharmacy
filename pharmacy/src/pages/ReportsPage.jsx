import { useContext, useEffect, useMemo, useState } from "react";
import {
  Download,
  Printer,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  Package,
  Banknote,
  Receipt,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

const exportTimestamp = () => {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const time = now.toTimeString().slice(0, 8).replaceAll(":", "-");
  return `${date}_${time}`;
};

const statusStyles = {
  "In Stock": "bg-emerald-50 text-emerald-700",
  "Low Stock": "bg-amber-50 text-amber-700",
  "Out of Stock": "bg-rose-50 text-rose-700",
};
const reportDate = new Date();

function getMedicineName(item, medicines) {
  const itemIds = [
    item.medicineId,
    item.cloudMedicineId,
    typeof item.medicine === "string" ? item.medicine : item.medicine?._id,
  ].filter(Boolean).map(String);
  const medicine = medicines.find(
    (drug) =>
      itemIds.includes(String(drug._id || "")) ||
      itemIds.includes(String(drug.legacyId || "")) ||
      itemIds.includes(String(drug.cloudMedicineId || "")),
  );
  return medicine?.name || item.name || "Unknown medicine";
}

function ReportsPage() {
  const { auth } = useContext(AppContext);
  const [period, setPeriod] = useState("This month");
  const [sellerFilter, setSellerFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [drugs, setDrugs] = useState([]);
  const [sales, setSales] = useState([]);
  const [summary, setSummary] = useState({
    itemsSold: 0,
    revenue: 0,
    profit: 0,
    expenses: 0,
    purchases: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const loadReportData = async () => {
      setLoading(true);
      setError("");

      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const headers = { Authorization: `Bearer ${token}` };
        const summaryParams = new URLSearchParams({ period });
        if (sellerFilter !== "all") {
          summaryParams.set("sellerId", sellerFilter);
        }
        if (period === "Custom range") {
          if (startDate) summaryParams.set("startDate", startDate);
          if (endDate) summaryParams.set("endDate", endDate);
        }
        const [medicineResponse, salesResponse, summaryResponse] = await Promise.all([
          fetch(apiUrl("/medicines"), { headers }),
          fetch(apiUrl("/sales?all=true"), { headers }),
          fetch(apiUrl(`/reports/summary?${summaryParams.toString()}`), { headers }),
        ]);
        const [medicineData, salesData, summaryData] = await Promise.all([
          medicineResponse.json(),
          salesResponse.json(),
          summaryResponse.json(),
        ]);

        if (!medicineResponse.ok) {
          throw new Error(
            medicineData.message || "Unable to load inventory report.",
          );
        }
        if (!salesResponse.ok) {
          throw new Error(salesData.message || "Unable to load sales report.");
        }
        if (!summaryResponse.ok) {
          throw new Error(summaryData.message || "Unable to load report summary.");
        }

        setDrugs(Array.isArray(medicineData) ? medicineData : []);
        setSales(Array.isArray(salesData) ? salesData : []);
        setSummary({
          itemsSold: Number(summaryData.itemsSold || 0),
          revenue: Number(summaryData.revenue || 0),
          profit: Number(summaryData.profit || 0),
          expenses: Number(summaryData.expenses || 0),
          purchases: Number(summaryData.purchases || 0),
        });
      } catch (requestError) {
        setError(
          requestError.message === "Failed to fetch"
            ? "Cannot reach the server. Make sure the backend is running."
            : requestError.message,
        );
      } finally {
        setLoading(false);
      }
    };

    loadReportData();
  }, [auth.user?.role, period, startDate, endDate, sellerFilter]);

  const sellers = useMemo(() => {
    const uniqueSellers = new Map();
    sales.forEach((sale) => {
      const id = sale.soldBy?._id || "unknown";
      uniqueSellers.set(id, sale.soldBy?.name || "Unknown seller");
    });
    return [...uniqueSellers.entries()].sort((a, b) =>
      a[1].localeCompare(b[1]),
    );
  }, [sales]);

  const filteredSales = useMemo(() => {
    const weekStart = new Date(reportDate);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const nextWeekStart = new Date(weekStart);
    nextWeekStart.setDate(nextWeekStart.getDate() + 7);

    return sales.filter((sale) => {
      const saleDate = new Date(sale.date);
      if (Number.isNaN(saleDate.getTime())) return false;
      if (["cancelled", "reversed"].includes(sale.status)) return false;
      const saleSellerId = sale.soldBy?._id || "unknown";
      if (sellerFilter !== "all" && saleSellerId !== sellerFilter) {
        return false;
      }
      if (period === "Today") {
        return saleDate.toDateString() === reportDate.toDateString();
      }
      if (period === "Yesterday") {
        const yesterday = new Date(reportDate);
        yesterday.setDate(yesterday.getDate() - 1);
        return saleDate.toDateString() === yesterday.toDateString();
      }
      if (period === "This week") {
        return saleDate >= weekStart && saleDate < nextWeekStart;
      }
      if (period === "Custom range") {
        const saleDay = `${saleDate.getFullYear()}-${String(
          saleDate.getMonth() + 1,
        ).padStart(2, "0")}-${String(saleDate.getDate()).padStart(2, "0")}`;
        return (
          (!startDate || saleDay >= startDate) &&
          (!endDate || saleDay <= endDate)
        );
      }
      if (period === "This year")
        return saleDate.getFullYear() === reportDate.getFullYear();
      if (period === "Last month") {
        const previousMonth =
          reportDate.getMonth() === 0 ? 11 : reportDate.getMonth() - 1;
        const previousMonthYear =
          reportDate.getMonth() === 0
            ? reportDate.getFullYear() - 1
            : reportDate.getFullYear();
        return (
          saleDate.getFullYear() === previousMonthYear &&
          saleDate.getMonth() === previousMonth
        );
      }
      return (
        saleDate.getFullYear() === reportDate.getFullYear() &&
        saleDate.getMonth() === reportDate.getMonth()
      );
    });
  }, [sales, period, sellerFilter, startDate, endDate]);

  useEffect(() => {
    setCurrentPage(1);
  }, [period, sellerFilter, startDate, endDate, sales]);

  const soldItems = useMemo(
    () =>
      filteredSales.flatMap((sale) =>
        (sale.items || []).map((item, index) => ({
          ...item,
          name: getMedicineName(item, drugs),
          saleId: sale.saleId,
          saleIdKey: sale._id || sale.saleId,
          date: sale.date,
          soldBy: sale.soldBy?.name || "Unknown seller",
          paymentMethod: sale.paymentMethod,
          itemIndex: index,
        })),
      ),
    [filteredSales, drugs],
  );
  const totalPages = Math.max(1, Math.ceil(soldItems.length / pageSize));
  const pageStart = (currentPage - 1) * pageSize;
  const paginatedSoldItems = soldItems.slice(pageStart, pageStart + pageSize);

  const lowStock = drugs.filter((drug) => drug.status === "Low Stock");
  const outOfStock = drugs.filter((drug) => drug.status === "Out of Stock");

  const categoryTotals = useMemo(() => {
    const totals = {};
    drugs.forEach((drug) => {
      totals[drug.category] =
        (totals[drug.category] || 0) + Number(drug.quantity || 0);
    });
    return Object.entries(totals).sort((a, b) => b[1] - a[1]);
  }, [drugs]);
  const maxCategoryUnits = Math.max(
    ...categoryTotals.map(([, units]) => units),
    1,
  );

  const exportCsv = () => {
    const headers = [
      "Medicine",
      "Category",
      "Batch",
      "Quantity",
      "Unit",
      "Purchase Price",
      "Selling Price",
      "Expiry Date",
      "Status",
    ];
    const rows = drugs.map((drug) => [
      drug.name,
      drug.category,
      drug.batchNumber,
      drug.quantity,
      drug.unit,
      drug.purchasePrice,
      drug.sellingPrice,
      drug.expiryDate,
      drug.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventory-report_${exportTimestamp()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportSalesCsv = () => {
    const headers = [
      "Sale ID",
      "Date",
      "Sold By",
      "Payment Method",
      "Medicine",
      "Quantity",
      "Unit Price",
      "Subtotal",
    ];
    const rows = filteredSales.flatMap((sale) =>
      (sale.items || []).map((item) => [
        sale.saleId,
        sale.date,
        sale.soldBy?.name || "Unknown seller",
        sale.paymentMethod,
        getMedicineName(item, drugs),
        item.quantity,
        item.price,
        item.subtotal,
      ]),
    );
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
          .join(","),
      )
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `sold-medicines-report_${exportTimestamp()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-green-600">
            Analysis and records
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            View and export your pharmacy performance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            aria-label="Filter sales by date"
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 outline-none focus:border-green-500"
          >
            <option>Today</option>
            <option>Yesterday</option>
            <option>This week</option>
            <option>This month</option>
            <option>This year</option>
            <option>Custom range</option>
          </select>
          <select
            value={sellerFilter}
            onChange={(event) => setSellerFilter(event.target.value)}
            aria-label="Filter sales by seller"
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 outline-none focus:border-green-500"
          >
            <option value="all">All sellers</option>
            {sellers.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {period === "Custom range" && (
            <>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
                From
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-green-500"
                />
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
                To
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-green-500"
                />
              </label>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Printer size={16} />
            Print
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-3 text-sm font-semibold text-white hover:bg-green-700"
          >
            <Download size={16} />
            Export
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <ReportMetric
          icon={Package}
          label="Items Sold"
          value={summary.itemsSold.toLocaleString()}
          note={`Completed sales · ${period.toLowerCase()}`}
          tone="blue"
        />
        <ReportMetric
          icon={Banknote}
          label="Total Revenue"
          value={`ETB ${summary.revenue.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          note={`Actual sale prices · ${period.toLowerCase()}`}
          tone="green"
        />
        <ReportMetric
          icon={TrendingUp}
          label="Drug Profit"
          value={`ETB ${summary.profit.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          note="Selling price minus purchase cost"
          tone="green"
        />
        <ReportMetric
          icon={Receipt}
          label="Expenses"
          value={`ETB ${summary.expenses.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          note="Recorded operating expenses"
          tone="red"
        />
        <ReportMetric
          icon={ShoppingCart}
          label="Purchases"
          value={`ETB ${summary.purchases.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          note="Medicine purchase records"
          tone="blue"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(340px,.8fr)]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Stock by category
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {period} inventory distribution
              </p>
            </div>
            <TrendingUp size={20} className="text-green-600" />
          </div>
          <div className="mt-6 space-y-4">
            {categoryTotals.map(([category, units]) => (
              <div key={category}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">{category}</span>
                  <span className="text-slate-500">{units} units</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-green-500"
                    style={{ width: `${(units / maxCategoryUnits) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-bold text-slate-900">
            Inventory health
          </h2>
          <p className="mt-1 text-xs text-slate-500">Current stock status</p>
          <div className="mt-6 space-y-3">
            {[
              [
                "In Stock",
                drugs.filter((drug) => drug.status === "In Stock").length,
              ],
              ["Low Stock", lowStock.length],
              ["Out of Stock", outOfStock.length],
            ].map(([label, count]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3"
              >
                <span className="text-sm font-medium text-slate-700">
                  {label}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[label]}`}
                >
                  {count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Sold medicines
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {period === "Custom range"
                ? `Recorded sales${startDate || endDate ? ` from ${startDate || "any date"} to ${endDate || "any date"}` : " for all dates"}`
                : `Recorded sales for ${period.toLowerCase()}`}
            </p>
          </div>
          <button
            type="button"
            onClick={exportSalesCsv}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Download size={15} />
            Export sales
          </button>
        </div>
        {loading ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            Loading sales report...
          </div>
        ) : filteredSales.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Sale</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Sold by</th>
                  <th className="px-5 py-3">Medicine sold</th>
                  <th className="px-5 py-3">Quantity</th>
                  <th className="px-5 py-3">Payment</th>
                  <th className="px-5 py-3">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedSoldItems.map((item) => (
                  <tr
                    key={`${item.saleIdKey}-${item.medicineId || item.name}-${item.itemIndex}`}
                    className="text-sm text-slate-700"
                  >
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      {item.saleId}
                    </td>
                    <td className="px-5 py-4">
                      {new Date(item.date).toLocaleString()}
                    </td>
                    <td className="px-5 py-4">{item.soldBy}</td>
                    <td className="px-5 py-4 font-medium">{item.name}</td>
                    <td className="px-5 py-4">{item.quantity}</td>
                    <td className="px-5 py-4">{item.paymentMethod}</td>
                    <td className="px-5 py-4">
                      ETB {Number(item.subtotal || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-12 text-center">
            <ShoppingCart className="mx-auto text-slate-300" size={28} />
            <p className="mt-3 text-sm font-medium text-slate-700">
              No sold medicines for this period
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Completed sales will be listed here.
            </p>
          </div>
        )}

        {soldItems.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs text-slate-500">
              Showing {pageStart + 1}-
              {Math.min(pageStart + pageSize, soldItems.length)} of{" "}
              {soldItems.length} sold items
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1 || loading}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <span className="min-w-20 text-center text-xs font-semibold text-slate-500">
                Page {Math.min(currentPage, totalPages)} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setCurrentPage((page) => Math.min(totalPages, page + 1))
                }
                disabled={currentPage >= totalPages || loading}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function ReportMetric({ icon: Icon, label, value, note, tone }) {
  const tones = {
    green: "bg-green-50 text-green-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-rose-50 text-rose-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div
          className={`grid h-10 w-10 place-items-center rounded-lg ${tones[tone]}`}
        >
          <Icon size={20} />
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">{note}</p>
    </div>
  );
}

export default ReportsPage;
