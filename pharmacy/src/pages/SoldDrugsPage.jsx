import { useContext, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  PackageSearch,
  Search,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { AppContext } from "../context/AppContext";
import { apiUrl } from "../lib/api";

function matchesSaleDate(dateValue, period, startDate, endDate) {
  const saleDate = new Date(dateValue);
  if (Number.isNaN(saleDate.getTime())) return false;
  if (period === "All time") return true;

  if (period === "Custom range") {
    const start = startDate ? new Date(`${startDate}T00:00:00`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
    return (!start || saleDate >= start) && (!end || saleDate <= end);
  }

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === "Today") {
    return saleDate >= start && saleDate <= now;
  }
  if (period === "This week") {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  } else if (period === "This month") {
    start.setDate(1);
  } else if (period === "This year") {
    start.setMonth(0, 1);
  }

  return saleDate >= start && saleDate <= now;
}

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

function SoldDrugsPage() {
  const { auth } = useContext(AppContext);
  const [sales, setSales] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [search, setSearch] = useState("");
  const [sellerFilter, setSellerFilter] = useState("all");
  const [datePeriod, setDatePeriod] = useState("All time");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    const loadSales = async () => {
      setLoading(true);
      setError("");

      try {
        const tokenKey =
          auth.user?.role === "admin" ? "admintokn" : "sellertokn";
        const token = localStorage.getItem(tokenKey);
        const headers = { Authorization: `Bearer ${token}` };
        const [salesResponse, medicinesResponse] = await Promise.all([
          fetch(apiUrl("/sales?all=true"), { headers }),
          fetch(apiUrl("/medicines"), { headers }),
        ]);
        const [salesData, medicinesData] = await Promise.all([
          salesResponse.json(),
          medicinesResponse.json(),
        ]);

        if (!salesResponse.ok) {
          throw new Error(salesData.message || "Unable to load sold drugs.");
        }
        if (!medicinesResponse.ok) {
          throw new Error(
            medicinesData.message || "Unable to load medicine names.",
          );
        }

        setSales(Array.isArray(salesData) ? salesData : []);
        setMedicines(Array.isArray(medicinesData) ? medicinesData : []);
      } catch (requestError) {
        setError(requestError.message);
      } finally {
        setLoading(false);
      }
    };

    loadSales();
  }, [auth.user?.role]);

  const soldItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return sales
      .flatMap((sale) =>
        (sale.items || []).map((item) => ({
          ...item,
          name: getMedicineName(item, medicines),
          saleId: sale.saleId,
          date: sale.date,
          paymentMethod: sale.paymentMethod,
          balanceDue: Number(sale.balanceDue || 0),
          soldBy: sale.soldBy?.name || "Unknown seller",
          soldById: sale.soldBy?._id || "unknown",
        })),
      )
      .filter((item) => {
        const matchesSearch =
          !query ||
          [item.name, item.saleId, item.soldBy].some((value) =>
            String(value || "")
              .toLowerCase()
              .includes(query),
          );
        const matchesSeller =
          sellerFilter === "all" || item.soldById === sellerFilter;
        const matchesDate = matchesSaleDate(
          item.date,
          datePeriod,
          startDate,
          endDate,
        );
        return (
          matchesSearch &&
          matchesSeller &&
          matchesDate
        );
      });
  }, [
    sales,
    medicines,
    search,
    sellerFilter,
    datePeriod,
    startDate,
    endDate,
  ]);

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

  useEffect(() => {
    setCurrentPage(1);
  }, [search, sellerFilter, datePeriod, startDate, endDate, sales]);

  const totalPages = Math.max(1, Math.ceil(soldItems.length / pageSize));
  const pageStart = (currentPage - 1) * pageSize;
  const paginatedItems = soldItems.slice(pageStart, pageStart + pageSize);

  const totalSold = soldItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0,
  );
  const totalRevenue = soldItems.reduce(
    (sum, item) => sum + Number(item.subtotal || 0),
    0,
  );
  const filteredSaleCount = new Set(soldItems.map((item) => item.saleId)).size;
  const matchingSaleIds = new Set(soldItems.map((item) => item.saleId));
  const outstandingCredit = sales.reduce(
    (sum, sale) =>
      matchingSaleIds.has(sale.saleId)
        ? sum + Number(sale.balanceDue || 0)
        : sum,
    0,
  );

  const exportCsv = () => {
    const headers = [
      "Medicine",
      "Sale ID",
      "Quantity",
      "Unit price",
      "Subtotal",
      "Payment method",
      "Sold by",
      "Date",
    ];
    const rows = soldItems.map((item) => [
      item.name,
      item.saleId,
      item.quantity,
      item.price,
      item.subtotal,
      item.paymentMethod,
      item.soldBy,
      item.date,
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
    const now = new Date();
    const timestamp = `${now.toISOString().slice(0, 10)}_${now
      .toTimeString()
      .slice(0, 8)
      .replaceAll(":", "-")}`;
    link.href = url;
    link.download = `sold-drugs_${timestamp}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px]">
      <div className="mb-6">
        <p className="text-sm font-medium text-green-600">Sales records</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
          Sold Drugs
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View medicines sold and their sale details.
        </p>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={PackageSearch}
          label="Sold items"
          value={totalSold.toLocaleString()}
        />
        <SummaryCard
          icon={ShoppingBag}
          label="Recorded sales"
          value={filteredSaleCount.toLocaleString()}
        />
        <SummaryCard
          icon={CheckCircle2}
          label="Revenue"
          value={`ETB ${totalRevenue.toLocaleString()}`}
        />
        <SummaryCard
          icon={Wallet}
          label="Outstanding credit"
          value={`ETB ${outstandingCredit.toLocaleString()}`}
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Sold medicines</h2>
              <p className="mt-1 text-xs text-slate-500">
                Individual medicines recorded in completed sales
              </p>
            </div>
            <button
              type="button"
              onClick={exportCsv}
              disabled={loading || Boolean(error) || soldItems.length === 0}
              aria-label="Export all filtered sold drugs as CSV"
              className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
            >
              <Download size={15} />
              Export CSV
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <div className="relative sm:col-span-2 xl:col-span-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={17}
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search sold drugs..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              />
            </div>
            <label className="sr-only" htmlFor="sold-drugs-seller">
              Filter by seller
            </label>
            <select
              id="sold-drugs-seller"
              value={sellerFilter}
              onChange={(event) => setSellerFilter(event.target.value)}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option value="all">All sellers</option>
              {sellers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <label className="sr-only" htmlFor="sold-drugs-period">
              Filter by date period
            </label>
            <select
              id="sold-drugs-period"
              value={datePeriod}
              onChange={(event) => {
                setDatePeriod(event.target.value);
                if (event.target.value !== "Custom range") {
                  setStartDate("");
                  setEndDate("");
                }
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            >
              <option>All time</option>
              <option>Today</option>
              <option>This week</option>
              <option>This month</option>
              <option>This year</option>
              <option>Custom range</option>
            </select>
            {datePeriod === "Custom range" && (
              <>
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-500 focus-within:border-green-500">
                  From
                  <input
                    type="date"
                    aria-label="Start date"
                    value={startDate}
                    max={endDate || undefined}
                    onChange={(event) => setStartDate(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-700 outline-none"
                  />
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-500 focus-within:border-green-500">
                  To
                  <input
                    type="date"
                    aria-label="End date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(event) => setEndDate(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-700 outline-none"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="px-5 py-14 text-center text-sm text-slate-500">
            Loading sold drugs...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="px-5 py-14 text-center text-sm text-red-600"
          >
            {error}
          </div>
        ) : soldItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3">Medicine</th>
                  <th className="px-5 py-3">Quantity</th>
                  <th className="px-5 py-3">Unit price</th>
                  <th className="px-5 py-3">Subtotal</th>
                  <th className="px-5 py-3">Payment type</th>
                  <th className="px-5 py-3">Sold by</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedItems.map((item, index) => (
                  <tr
                    key={`${item.saleId}-${item.medicineId}-${index}`}
                    className="text-sm text-slate-700"
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.saleId}
                      </p>
                    </td>
                    <td className="px-5 py-4 font-medium">{item.quantity}</td>
                    <td className="px-5 py-4">
                      ETB {Number(item.price).toLocaleString()}
                    </td>
                    <td className="px-5 py-4 font-semibold text-slate-900">
                      ETB {Number(item.subtotal).toLocaleString()}
                    </td>
                    <td className="px-5 py-4">{item.paymentMethod}</td>
                    <td className="px-5 py-4">
                      <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">
                        {item.soldBy}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {item.date ? new Date(item.date).toLocaleString() : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-14 text-center text-sm text-slate-500">
            {search || sellerFilter !== "all" || startDate || endDate
              ? "No sold drugs match the selected filters."
              : "No sold drugs recorded yet."}
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-slate-500">
            {soldItems.length === 0
              ? "Showing 0 sold items"
              : `Showing ${pageStart + 1}-${Math.min(pageStart + pageSize, soldItems.length)} of ${soldItems.length} sold items`}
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
      </section>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-green-50 text-green-600">
        <Icon size={20} />
      </div>
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
      </div>
    </div>
  );
}

export default SoldDrugsPage;
